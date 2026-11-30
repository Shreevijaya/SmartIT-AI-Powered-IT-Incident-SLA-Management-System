import crypto from "node:crypto";
import { and, asc, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "./index.ts";
import {
  auditLogs,
  departments,
  incidentActivity,
  incidentComments,
  incidents,
  kbArticles,
  notifications,
  slaPolicies,
  users,
  workspaceSettings,
} from "./schema.ts";
import { ensureSeeded, hashPassword, runSeedTransaction } from "./seed.ts";
import type {
  AppNotification,
  Department,
  ImpactUrgency,
  Incident,
  IncidentActivity,
  IncidentComment,
  IncidentPriority,
  IncidentStatus,
  KBArticle,
  NavPage,
  SLAPolicy,
  User,
  UserRole,
  UserStatus,
  WorkspaceSettings,
} from "../types/itsm.ts";

export interface StoredUserRecord extends User {
  passwordHash: string;
  uid?: string | null;
}

export interface AuditLogItemRecord {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  ipAddress?: string;
  createdAt: string;
}

function wrapDbError(context: string, error: unknown): Error {
  console.error(`PostgreSQL error (${context}):`, error);
  return new Error(`Database operation failed (${context}). Please try again.`, {
    cause: error,
  });
}

function mapUserRow(r: typeof users.$inferSelect): StoredUserRecord {
  return {
    id: r.id,
    uid: r.uid,
    name: r.name,
    email: r.email,
    passwordHash: r.passwordHash,
    role: r.role as UserRole,
    title: r.title,
    departmentId: r.departmentId ?? "",
    status: r.status as UserStatus,
    phone: r.phone,
    avatarUrl: r.avatarUrl ?? undefined,
    lastActiveAt: r.lastActiveAt.toISOString(),
  };
}

export function sanitizeUser(u: StoredUserRecord): User {
  const { passwordHash: _pw, uid: _uid, ...safe } = u;
  return safe;
}

function mapDeptRow(r: typeof departments.$inferSelect): Department {
  return {
    id: r.id,
    name: r.name,
    code: r.code,
    leadId: r.leadId ?? "",
    emailAlias: r.emailAlias,
    slaTier: r.slaTier as Department["slaTier"],
    costCenter: r.costCenter,
    description: r.description,
  };
}

function mapSlaRow(r: typeof slaPolicies.$inferSelect): SLAPolicy {
  return {
    id: r.id,
    name: r.name,
    priority: r.priority as IncidentPriority,
    responseTargetMins: r.responseTargetMins,
    resolutionTargetMins: r.resolutionTargetMins,
    businessHoursOnly: r.businessHoursOnly,
    escalationThresholdPct: r.escalationThresholdPct,
    escalateToRole: r.escalateToRole as UserRole,
    active: r.active,
    description: r.description,
  };
}

function mapKbRow(r: typeof kbArticles.$inferSelect): KBArticle {
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    summary: r.summary,
    content: r.content,
    authorId: r.authorId,
    status: r.status as KBArticle["status"],
    views: r.views,
    helpfulCount: r.helpfulCount,
    notHelpfulCount: r.notHelpfulCount,
    updatedAt: r.updatedAt.toISOString(),
    readTimeMins: r.readTimeMins,
  };
}

function mapNotifRow(r: typeof notifications.$inferSelect): AppNotification {
  return {
    id: r.id,
    title: r.title,
    message: r.message,
    category: r.category as AppNotification["category"],
    read: r.isRead,
    createdAt: r.createdAt.toISOString(),
    targetPage: r.targetPage as NavPage,
    targetId: r.targetId ?? undefined,
  };
}

function mapSettingsRow(r: typeof workspaceSettings.$inferSelect): WorkspaceSettings {
  return {
    orgName: r.orgName,
    supportEmail: r.supportEmail,
    timezone: r.timezone,
    defaultPriority: r.defaultPriority as IncidentPriority,
    autoAssignCritical: r.autoAssignCritical,
    slaWarningThresholdPct: r.slaWarningThresholdPct,
    digestFrequency: r.digestFrequency as WorkspaceSettings["digestFrequency"],
    theme: r.theme as WorkspaceSettings["theme"],
    compactTables: r.compactTables,
  };
}

async function hydrateIncidents(
  rows: Array<typeof incidents.$inferSelect>,
  options: { includeInternal?: boolean } = {}
): Promise<Incident[]> {
  if (rows.length === 0) return [];
  const includeInternal = options.includeInternal !== false;
  const ids = rows.map((r) => r.id);

  const [commentRows, activityRows] = await Promise.all([
    db
      .select()
      .from(incidentComments)
      .where(inArray(incidentComments.incidentId, ids))
      .orderBy(asc(incidentComments.createdAt)),
    db
      .select()
      .from(incidentActivity)
      .where(inArray(incidentActivity.incidentId, ids))
      .orderBy(desc(incidentActivity.createdAt)),
  ]);

  const commentsByInc = new Map<string, IncidentComment[]>();
  for (const c of commentRows) {
    if (!includeInternal && c.isInternal) continue;
    const arr = commentsByInc.get(c.incidentId) ?? [];
    arr.push({
      id: c.id,
      authorId: c.authorId,
      body: c.body,
      isInternal: c.isInternal,
      createdAt: c.createdAt.toISOString(),
      attachmentName: c.attachmentName ?? undefined,
    });
    commentsByInc.set(c.incidentId, arr);
  }

  const activityByInc = new Map<string, IncidentActivity[]>();
  for (const a of activityRows) {
    if (!includeInternal && a.action === "Internal Work Note") continue;
    const arr = activityByInc.get(a.incidentId) ?? [];
    arr.push({
      id: a.id,
      actorId: a.actorId,
      action: a.action,
      detail: a.detail,
      createdAt: a.createdAt.toISOString(),
    });
    activityByInc.set(a.incidentId, arr);
  }

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    status: r.status as IncidentStatus,
    priority: r.priority as IncidentPriority,
    impact: r.impact as ImpactUrgency,
    urgency: r.urgency as ImpactUrgency,
    category: r.category,
    departmentId: r.departmentId,
    requesterId: r.requesterId,
    assigneeId: r.assigneeId ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    responseDueAt: r.responseDueAt.toISOString(),
    resolutionDueAt: r.resolutionDueAt.toISOString(),
    firstRespondedAt: r.firstRespondedAt?.toISOString(),
    resolvedAt: r.resolvedAt?.toISOString(),
    slaPaused: r.slaPaused,
    slaPausedReason: r.slaPausedReason ?? undefined,
    affectedService: r.affectedService,
    comments: commentsByInc.get(r.id) ?? [],
    activityLog: activityByInc.get(r.id) ?? [],
  }));
}

export async function recordAudit(
  actor: Pick<User, "id" | "email"> | null,
  action: string,
  entityType: string,
  entityId: string,
  details: string,
  ip = "127.0.0.1"
): Promise<void> {
  try {
    await ensureSeeded();
    await db.insert(auditLogs).values({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: actor?.id ?? null,
      actorEmail: actor?.email ?? "system@smartit.corp",
      action,
      entityType,
      entityId,
      details,
      ipAddress: ip,
      createdAt: new Date(),
    });
  } catch (err) {
    console.error("Failed to persist audit log:", err);
  }
}

// --- Bootstrap & Auth ---
export async function getPublicBootstrap(includeDemoUsers: boolean): Promise<{
  departments: Department[];
  demoLoginEnabled: boolean;
  demoUsers: User[];
}> {
  try {
    await ensureSeeded();
    const deptRows = await db.select().from(departments).orderBy(asc(departments.name));
    let demoUsers: User[] = [];
    if (includeDemoUsers) {
      const uRows = await db
        .select()
        .from(users)
        .where(
          inArray(users.id, ["usr-sarah", "usr-marcus", "usr-priya", "usr-nina", "usr-owen"])
        )
        .orderBy(asc(users.name));
      demoUsers = uRows.map((u) => sanitizeUser(mapUserRow(u)));
    }
    return {
      departments: deptRows.map(mapDeptRow),
      demoLoginEnabled: includeDemoUsers,
      demoUsers,
    };
  } catch (err) {
    throw wrapDbError("getPublicBootstrap", err);
  }
}

export async function findUserByEmail(email: string): Promise<StoredUserRecord | null> {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(users)
      .where(sql`LOWER(${users.email}) = LOWER(${email.trim()})`)
      .limit(1);
    return rows[0] ? mapUserRow(rows[0]) : null;
  } catch (err) {
    throw wrapDbError("findUserByEmail", err);
  }
}

export async function findUserById(id: string): Promise<StoredUserRecord | null> {
  try {
    await ensureSeeded();
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ? mapUserRow(rows[0]) : null;
  } catch (err) {
    throw wrapDbError("findUserById", err);
  }
}

export async function touchUserActive(id: string): Promise<StoredUserRecord | null> {
  try {
    const [updated] = await db
      .update(users)
      .set({ lastActiveAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return updated ? mapUserRow(updated) : null;
  } catch (err) {
    throw wrapDbError("touchUserActive", err);
  }
}

export async function upsertFirebaseUser(params: {
  uid: string;
  email: string;
  name?: string;
  avatarUrl?: string;
}): Promise<StoredUserRecord> {
  try {
    await ensureSeeded();
    const normalizedEmail = params.email.trim().toLowerCase();

    // Check if an account already exists with this corporate email (e.g., seeded/registered)
    const existingByEmail = await findUserByEmail(normalizedEmail);
    if (existingByEmail) {
      const [linked] = await db
        .update(users)
        .set({
          uid: params.uid,
          lastActiveAt: new Date(),
          updatedAt: new Date(),
          avatarUrl: existingByEmail.avatarUrl || params.avatarUrl || null,
        })
        .where(eq(users.id, existingByEmail.id))
        .returning();
      return mapUserRow(linked);
    }

    const defaultDept = await db.select({ id: departments.id }).from(departments).limit(1);
    const [upserted] = await db
      .insert(users)
      .values({
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        uid: params.uid,
        name: (params.name || normalizedEmail.split("@")[0]).trim(),
        email: normalizedEmail,
        passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
        role: "Analyst",
        title: "Service Desk Analyst",
        departmentId: defaultDept[0]?.id ?? null,
        status: "Active",
        phone: "",
        avatarUrl: params.avatarUrl ?? null,
        lastActiveAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          lastActiveAt: new Date(),
          updatedAt: new Date(),
        },
      })
      .returning();

    return mapUserRow(upserted);
  } catch (err) {
    throw wrapDbError("upsertFirebaseUser", err);
  }
}

export async function registerUserAccount(input: {
  name: string;
  email: string;
  password: string;
  title?: string;
  departmentId?: string;
}): Promise<StoredUserRecord> {
  try {
    await ensureSeeded();
    const fallbackDept = await db.select({ id: departments.id }).from(departments).limit(1);
    let resolvedDeptId = fallbackDept[0]?.id ?? null;
    if (input.departmentId) {
      const match = await db
        .select({ id: departments.id })
        .from(departments)
        .where(eq(departments.id, input.departmentId))
        .limit(1);
      if (match[0]) resolvedDeptId = match[0].id;
    }

    const [created] = await db
      .insert(users)
      .values({
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        passwordHash: hashPassword(input.password),
        role: "Analyst",
        title: input.title?.trim() || "Service Desk Analyst",
        departmentId: resolvedDeptId,
        status: "Active",
        phone: "+1 (415) 555-0100",
        lastActiveAt: new Date(),
      })
      .returning();

    return mapUserRow(created);
  } catch (err) {
    throw wrapDbError("registerUserAccount", err);
  }
}

// --- Incidents ---
const VALID_INCIDENT_STATUSES: IncidentStatus[] = ["New", "In Progress", "Pending", "Resolved", "Closed"];
const VALID_INCIDENT_PRIORITIES: IncidentPriority[] = ["P1", "P2", "P3", "P4"];
const VALID_IMPACT_URGENCY: ImpactUrgency[] = ["High", "Medium", "Low"];
const DEFAULT_SLA_TARGETS: Record<IncidentPriority, { resp: number; res: number }> = {
  P1: { resp: 15, res: 240 },
  P2: { resp: 30, res: 480 },
  P3: { resp: 120, res: 1440 },
  P4: { resp: 240, res: 4320 },
};

export async function queryIncidents(params: {
  search?: string;
  status?: string;
  priority?: string;
  departmentId?: string;
  assigneeId?: string;
  requesterOnlyUserId?: string;
  includeInternal?: boolean;
  page?: number;
  size?: number;
  sortBy?: string;
  sortDir?: string;
}) {
  try {
    await ensureSeeded();
    const conditions = [];

    if (params.requesterOnlyUserId) {
      conditions.push(eq(incidents.requesterId, params.requesterOnlyUserId));
    }
    if (params.status && params.status !== "All") {
      conditions.push(eq(incidents.status, params.status));
    }
    if (params.priority && params.priority !== "All") {
      conditions.push(eq(incidents.priority, params.priority));
    }
    if (params.departmentId && params.departmentId !== "All") {
      conditions.push(eq(incidents.departmentId, params.departmentId));
    }
    if (params.assigneeId && params.assigneeId !== "All") {
      if (params.assigneeId === "UNASSIGNED") {
        conditions.push(sql`${incidents.assigneeId} IS NULL`);
      } else {
        conditions.push(eq(incidents.assigneeId, params.assigneeId));
      }
    }
    if (params.search && params.search.trim()) {
      const pattern = `%${params.search.trim()}%`;
      conditions.push(
        or(
          ilike(incidents.id, pattern),
          ilike(incidents.title, pattern),
          ilike(incidents.category, pattern),
          ilike(incidents.affectedService, pattern),
          ilike(incidents.description, pattern)
        )!
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const isAsc = params.sortDir === "asc";

    let orderExpr;
    if (params.sortBy === "priority") {
      const priorityCase = sql<number>`CASE ${incidents.priority} WHEN 'P1' THEN 1 WHEN 'P2' THEN 2 WHEN 'P3' THEN 3 ELSE 4 END`;
      orderExpr = isAsc ? asc(priorityCase) : desc(priorityCase);
    } else if (params.sortBy === "id") {
      orderExpr = isAsc ? asc(incidents.id) : desc(incidents.id);
    } else if (params.sortBy === "resolutionDueAt") {
      orderExpr = isAsc ? asc(incidents.resolutionDueAt) : desc(incidents.resolutionDueAt);
    } else {
      orderExpr = isAsc ? asc(incidents.updatedAt) : desc(incidents.updatedAt);
    }

    const pageNum = Math.max(0, Number(params.page) || 0);
    const pageSize = Math.min(200, Math.max(1, Number(params.size) || 100));

    const [{ total }] = await db
      .select({ total: count() })
      .from(incidents)
      .where(whereClause);

    const rows = await db
      .select()
      .from(incidents)
      .where(whereClause)
      .orderBy(orderExpr)
      .limit(pageSize)
      .offset(pageNum * pageSize);

    const content = await hydrateIncidents(rows, {
      includeInternal: params.includeInternal !== false && !params.requesterOnlyUserId,
    });
    const totalElements = Number(total);

    return {
      content,
      page: pageNum,
      size: pageSize,
      totalElements,
      totalPages: Math.max(1, Math.ceil(totalElements / pageSize)),
    };
  } catch (err) {
    throw wrapDbError("queryIncidents", err);
  }
}

export async function getIncidentById(
  id: string,
  options: { includeInternal?: boolean } = {}
): Promise<Incident | null> {
  try {
    await ensureSeeded();
    const rows = await db.select().from(incidents).where(eq(incidents.id, id)).limit(1);
    if (!rows[0]) return null;
    const hydrated = await hydrateIncidents(rows, options);
    return hydrated[0] ?? null;
  } catch (err) {
    throw wrapDbError("getIncidentById", err);
  }
}

export async function createIncidentRecord(input: {
  title: string;
  description: string;
  priority?: IncidentPriority;
  impact?: ImpactUrgency;
  urgency?: ImpactUrgency;
  category?: string;
  departmentId: string;
  assigneeId?: string | null;
  affectedService?: string;
  requesterId: string;
}): Promise<Incident> {
  try {
    await ensureSeeded();
    const [dept] = await db
      .select()
      .from(departments)
      .where(eq(departments.id, input.departmentId))
      .limit(1);
    if (!dept) {
      throw new Error("NOT_FOUND:Department not found.");
    }

    const settings = await getSettingsRecord();
    const priority = input.priority ?? settings.defaultPriority;
    const [policy] = await db
      .select()
      .from(slaPolicies)
      .where(and(eq(slaPolicies.priority, priority), eq(slaPolicies.active, true)))
      .limit(1);

    const fallbackTargets = DEFAULT_SLA_TARGETS[priority] ?? DEFAULT_SLA_TARGETS.P3;
    const respMins = policy?.responseTargetMins ?? fallbackTargets.resp;
    const resMins = policy?.resolutionTargetMins ?? fallbackTargets.res;

    let assigneeId = input.assigneeId || null;
    if (assigneeId) {
      const [explicitAssignee] = await db
        .select({ id: users.id, status: users.status })
        .from(users)
        .where(eq(users.id, assigneeId))
        .limit(1);
      if (!explicitAssignee) {
        throw new Error("VALIDATION:Selected assignee does not exist.");
      }
      if (explicitAssignee.status === "Deactivated") {
        throw new Error("VALIDATION:Cannot assign an incident to a deactivated user.");
      }
    } else if (settings.autoAssignCritical && priority === "P1") {
      if (dept.leadId) {
        const [lead] = await db
          .select({ id: users.id, status: users.status })
          .from(users)
          .where(eq(users.id, dept.leadId))
          .limit(1);
        if (lead && lead.status !== "Deactivated") {
          assigneeId = lead.id;
        }
      }
      if (!assigneeId) {
        const [eng] = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.role, "Engineer"), eq(users.status, "Active")))
          .limit(1);
        assigneeId = eng?.id ?? null;
      }
    }

    const now = new Date();
    const respDue = new Date(now.getTime() + respMins * 60_000);
    const resDue = new Date(now.getTime() + resMins * 60_000);

    const newId = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(782145)`);
      const allIds = await tx.select({ id: incidents.id }).from(incidents);
      const maxId = Math.max(
        1048,
        ...allIds.map((row) => Number(row.id.replace(/\D/g, "")) || 1000)
      );
      const generatedId = `INC-${maxId + 1}`;

      await tx.insert(incidents).values({
        id: generatedId,
        title: input.title.trim(),
        description: input.description.trim(),
        status: "New",
        priority,
        impact: input.impact ?? "Medium",
        urgency: input.urgency ?? "Medium",
        category: input.category || "Network & VPN",
        departmentId: dept.id,
        requesterId: input.requesterId,
        assigneeId,
        affectedService: input.affectedService?.trim() || input.category || "Enterprise Service",
        responseDueAt: respDue,
        resolutionDueAt: resDue,
        slaPaused: false,
        createdAt: now,
        updatedAt: now,
      });

      await tx.insert(incidentActivity).values({
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        incidentId: generatedId,
        actorId: input.requesterId,
        action: "Incident Created",
        detail: `Logged as ${priority} under ${input.category || "General"}`,
        createdAt: now,
      });

      await tx.insert(notifications).values({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        recipientId: null,
        title: `New ${priority} Incident: ${generatedId}`,
        message: input.title.trim(),
        category: priority === "P1" ? "sla" : "incident",
        isRead: false,
        targetPage: "incident-details",
        targetId: generatedId,
        createdAt: now,
      });

      return generatedId;
    });

    const created = await getIncidentById(newId);
    if (!created) throw new Error("Failed to reload created incident.");
    return created;
  } catch (err) {
    if (err instanceof Error && (err.message.startsWith("NOT_FOUND:") || err.message.startsWith("VALIDATION:"))) {
      throw err;
    }
    throw wrapDbError("createIncidentRecord", err);
  }
}

export async function updateIncidentRecord(
  id: string,
  actorId: string,
  patch: Partial<Incident> & { auditSummary?: string; clearAssignee?: boolean }
): Promise<Incident | null> {
  try {
    await ensureSeeded();
    if (patch.status !== undefined && !VALID_INCIDENT_STATUSES.includes(patch.status)) {
      throw new Error("VALIDATION:Invalid incident status.");
    }
    if (patch.priority !== undefined && !VALID_INCIDENT_PRIORITIES.includes(patch.priority)) {
      throw new Error("VALIDATION:Invalid incident priority.");
    }
    if (patch.impact !== undefined && !VALID_IMPACT_URGENCY.includes(patch.impact)) {
      throw new Error("VALIDATION:Invalid incident impact.");
    }
    if (patch.urgency !== undefined && !VALID_IMPACT_URGENCY.includes(patch.urgency)) {
      throw new Error("VALIDATION:Invalid incident urgency.");
    }

    const [existing] = await db.select().from(incidents).where(eq(incidents.id, id)).limit(1);
    if (!existing) return null;

    if (patch.departmentId !== undefined) {
      const [dept] = await db
        .select({ id: departments.id })
        .from(departments)
        .where(eq(departments.id, patch.departmentId))
        .limit(1);
      if (!dept) throw new Error("NOT_FOUND:Department not found.");
    }
    if (!patch.clearAssignee && patch.assigneeId !== undefined && patch.assigneeId !== null) {
      const [assignee] = await db
        .select({ id: users.id, status: users.status })
        .from(users)
        .where(eq(users.id, patch.assigneeId))
        .limit(1);
      if (!assignee) throw new Error("NOT_FOUND:Assignee user not found.");
      if (assignee.status === "Deactivated") {
        throw new Error("VALIDATION:Cannot assign an incident to a deactivated user.");
      }
    }

    const now = new Date();
    const nextStatus = patch.status ?? (existing.status as IncidentStatus);
    const wasResolved = existing.status === "Resolved" || existing.status === "Closed";
    const willBeResolved = nextStatus === "Resolved" || nextStatus === "Closed";
    const becomingResolved = willBeResolved && !wasResolved;
    const reopening = !willBeResolved && wasResolved;

    const updateValues: Partial<typeof incidents.$inferInsert> = {
      updatedAt: now,
      version: existing.version + 1,
    };
    if (patch.title !== undefined) updateValues.title = patch.title.trim();
    if (patch.description !== undefined) updateValues.description = patch.description.trim();
    if (patch.status !== undefined) updateValues.status = patch.status;
    if (patch.priority !== undefined) updateValues.priority = patch.priority;
    if (patch.impact !== undefined) updateValues.impact = patch.impact;
    if (patch.urgency !== undefined) updateValues.urgency = patch.urgency;
    if (patch.category !== undefined) updateValues.category = patch.category;
    if (patch.departmentId !== undefined) updateValues.departmentId = patch.departmentId;
    if (patch.clearAssignee) updateValues.assigneeId = null;
    else if (patch.assigneeId !== undefined) updateValues.assigneeId = patch.assigneeId;
    if (patch.slaPaused !== undefined) updateValues.slaPaused = patch.slaPaused;
    if (patch.slaPausedReason !== undefined) {
      updateValues.slaPausedReason = patch.slaPausedReason ?? null;
    } else if (patch.slaPaused === false) {
      updateValues.slaPausedReason = null;
    }
    if (becomingResolved) updateValues.resolvedAt = now;
    if (reopening) updateValues.resolvedAt = null;
    if (!existing.firstRespondedAt && nextStatus !== "New") {
      updateValues.firstRespondedAt = now;
    }

    let nextRespDue = existing.responseDueAt;
    let nextResDue = existing.resolutionDueAt;
    let dueChanged = false;

    // Recalculate SLA targets when priority changes on an active/reopened incident
    if (patch.priority !== undefined && patch.priority !== existing.priority && !willBeResolved) {
      const [policy] = await db
        .select()
        .from(slaPolicies)
        .where(and(eq(slaPolicies.priority, patch.priority), eq(slaPolicies.active, true)))
        .limit(1);
      const fallbackTargets = DEFAULT_SLA_TARGETS[patch.priority] ?? DEFAULT_SLA_TARGETS.P3;
      const respMins = policy?.responseTargetMins ?? fallbackTargets.resp;
      const resMins = policy?.resolutionTargetMins ?? fallbackTargets.res;
      nextRespDue = new Date(existing.createdAt.getTime() + respMins * 60_000);
      nextResDue = new Date(existing.createdAt.getTime() + resMins * 60_000);
      dueChanged = true;
    }

    // Shift SLA deadlines forward by paused duration when resuming clock
    if (patch.slaPaused === false && existing.slaPaused && !willBeResolved) {
      const pausedDurationMs = Math.max(0, now.getTime() - existing.updatedAt.getTime());
      if (pausedDurationMs > 0) {
        if (!existing.firstRespondedAt) {
          nextRespDue = new Date(nextRespDue.getTime() + pausedDurationMs);
        }
        nextResDue = new Date(nextResDue.getTime() + pausedDurationMs);
        if (nextResDue.getTime() < nextRespDue.getTime()) {
          nextResDue = new Date(nextRespDue.getTime());
        }
        dueChanged = true;
      }
    }

    if (dueChanged) {
      updateValues.responseDueAt = nextRespDue;
      updateValues.resolutionDueAt = nextResDue;
    }

    await db.transaction(async (tx) => {
      await tx.update(incidents).set(updateValues).where(eq(incidents.id, id));
      if (patch.auditSummary) {
        await tx.insert(incidentActivity).values({
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          incidentId: id,
          actorId,
          action: "Updated",
          detail: patch.auditSummary,
          createdAt: now,
        });
      }
    });

    return await getIncidentById(id);
  } catch (err) {
    if (err instanceof Error && (err.message.startsWith("NOT_FOUND:") || err.message.startsWith("VALIDATION:"))) {
      throw err;
    }
    throw wrapDbError("updateIncidentRecord", err);
  }
}

export async function bulkUpdateIncidentsRecord(
  ids: string[],
  actorId: string,
  patch: { status?: IncidentStatus; assigneeId?: string; auditSummary?: string }
): Promise<Incident[]> {
  try {
    await ensureSeeded();
    if (patch.status !== undefined && !VALID_INCIDENT_STATUSES.includes(patch.status)) {
      throw new Error("VALIDATION:Invalid incident status.");
    }
    if (patch.assigneeId !== undefined) {
      const [assignee] = await db
        .select({ id: users.id, status: users.status })
        .from(users)
        .where(eq(users.id, patch.assigneeId))
        .limit(1);
      if (!assignee) throw new Error("NOT_FOUND:Assignee user not found.");
      if (assignee.status === "Deactivated") {
        throw new Error("VALIDATION:Cannot assign incidents to a deactivated user.");
      }
    }

    const existingRows = await db.select().from(incidents).where(inArray(incidents.id, ids));
    if (existingRows.length === 0) return [];

    const now = new Date();
    await db.transaction(async (tx) => {
      for (const existing of existingRows) {
        const nextStatus = patch.status ?? (existing.status as IncidentStatus);
        const wasResolved = existing.status === "Resolved" || existing.status === "Closed";
        const willBeResolved = nextStatus === "Resolved" || nextStatus === "Closed";
        const becomingResolved = willBeResolved && !wasResolved;
        const reopening = !willBeResolved && wasResolved;

        await tx
          .update(incidents)
          .set({
            status: nextStatus,
            assigneeId: patch.assigneeId !== undefined ? patch.assigneeId : existing.assigneeId,
            updatedAt: now,
            resolvedAt: becomingResolved ? now : reopening ? null : existing.resolvedAt,
            firstRespondedAt:
              !existing.firstRespondedAt && nextStatus !== "New" ? now : existing.firstRespondedAt,
            version: existing.version + 1,
          })
          .where(eq(incidents.id, existing.id));

        await tx.insert(incidentActivity).values({
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          incidentId: existing.id,
          actorId,
          action: "Bulk Update",
          detail: patch.auditSummary || "Bulk updated",
          createdAt: now,
        });
      }
    });

    const refreshed = await db.select().from(incidents).where(inArray(incidents.id, ids));
    return await hydrateIncidents(refreshed);
  } catch (err) {
    if (err instanceof Error && (err.message.startsWith("NOT_FOUND:") || err.message.startsWith("VALIDATION:"))) {
      throw err;
    }
    throw wrapDbError("bulkUpdateIncidentsRecord", err);
  }
}

export async function addIncidentCommentRecord(input: {
  incidentId: string;
  authorId: string;
  body: string;
  isInternal: boolean;
  attachmentName?: string;
  includeInternal?: boolean;
}): Promise<Incident | null> {
  try {
    await ensureSeeded();
    const [existing] = await db
      .select()
      .from(incidents)
      .where(eq(incidents.id, input.incidentId))
      .limit(1);
    if (!existing) return null;

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(incidents)
        .set({
          updatedAt: now,
          firstRespondedAt: existing.firstRespondedAt ?? now,
        })
        .where(eq(incidents.id, input.incidentId));

      await tx.insert(incidentComments).values({
        id: `cmt-${crypto.randomUUID().slice(0, 8)}`,
        incidentId: input.incidentId,
        authorId: input.authorId,
        body: input.body.trim(),
        isInternal: input.isInternal,
        attachmentName: input.attachmentName?.trim() || null,
        createdAt: now,
      });

      await tx.insert(incidentActivity).values({
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        incidentId: input.incidentId,
        actorId: input.authorId,
        action: input.isInternal ? "Internal Work Note" : "Public Reply",
        detail: input.body.trim().slice(0, 80),
        createdAt: now,
      });
    });

    return await getIncidentById(input.incidentId, {
      includeInternal: input.includeInternal !== false,
    });
  } catch (err) {
    throw wrapDbError("addIncidentCommentRecord", err);
  }
}

// --- SLA Policies ---
export async function listSlaPoliciesRecord(): Promise<SLAPolicy[]> {
  try {
    await ensureSeeded();
    const rows = await db.select().from(slaPolicies).orderBy(asc(slaPolicies.priority));
    return rows.map(mapSlaRow);
  } catch (err) {
    throw wrapDbError("listSlaPoliciesRecord", err);
  }
}

export async function createSlaPolicyRecord(input: Omit<SLAPolicy, "id">): Promise<SLAPolicy> {
  try {
    await ensureSeeded();
    const [created] = await db
      .insert(slaPolicies)
      .values({
        id: `sla-${crypto.randomUUID().slice(0, 8)}`,
        name: input.name.trim(),
        priority: input.priority,
        responseTargetMins: input.responseTargetMins,
        resolutionTargetMins: input.resolutionTargetMins,
        businessHoursOnly: Boolean(input.businessHoursOnly),
        escalationThresholdPct: input.escalationThresholdPct,
        escalateToRole: input.escalateToRole,
        active: input.active ?? true,
        description: input.description ?? "",
      })
      .returning();
    return mapSlaRow(created);
  } catch (err) {
    throw wrapDbError("createSlaPolicyRecord", err);
  }
}

export async function updateSlaPolicyRecord(
  id: string,
  input: Partial<Omit<SLAPolicy, "id">>
): Promise<SLAPolicy | null> {
  try {
    await ensureSeeded();
    const [existing] = await db.select().from(slaPolicies).where(eq(slaPolicies.id, id)).limit(1);
    if (!existing) return null;
    const nextResponse = input.responseTargetMins ?? existing.responseTargetMins;
    const nextResolution = input.resolutionTargetMins ?? existing.resolutionTargetMins;
    if (nextResolution <= nextResponse) {
      throw new Error("VALIDATION:Resolution target must exceed response target.");
    }
    const [updated] = await db
      .update(slaPolicies)
      .set({
        name: input.name !== undefined ? input.name.trim() : existing.name,
        priority: input.priority ?? existing.priority,
        responseTargetMins: nextResponse,
        resolutionTargetMins: nextResolution,
        businessHoursOnly:
          input.businessHoursOnly !== undefined
            ? Boolean(input.businessHoursOnly)
            : existing.businessHoursOnly,
        escalationThresholdPct: input.escalationThresholdPct ?? existing.escalationThresholdPct,
        escalateToRole: input.escalateToRole ?? existing.escalateToRole,
        active: input.active !== undefined ? Boolean(input.active) : existing.active,
        description: input.description !== undefined ? input.description : existing.description,
        updatedAt: new Date(),
      })
      .where(eq(slaPolicies.id, id))
      .returning();
    return updated ? mapSlaRow(updated) : null;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("VALIDATION:")) throw err;
    throw wrapDbError("updateSlaPolicyRecord", err);
  }
}

export async function toggleSlaPolicyRecord(id: string): Promise<SLAPolicy | null> {
  try {
    await ensureSeeded();
    const [existing] = await db.select().from(slaPolicies).where(eq(slaPolicies.id, id)).limit(1);
    if (!existing) return null;
    const [updated] = await db
      .update(slaPolicies)
      .set({ active: !existing.active, updatedAt: new Date() })
      .where(eq(slaPolicies.id, id))
      .returning();
    return mapSlaRow(updated);
  } catch (err) {
    throw wrapDbError("toggleSlaPolicyRecord", err);
  }
}

export async function deleteSlaPolicyRecord(id: string): Promise<boolean> {
  try {
    await ensureSeeded();
    const deleted = await db.delete(slaPolicies).where(eq(slaPolicies.id, id)).returning();
    return deleted.length > 0;
  } catch (err) {
    throw wrapDbError("deleteSlaPolicyRecord", err);
  }
}

// --- Knowledge Base ---
export async function listKbArticlesRecord(publishedOnly = false): Promise<KBArticle[]> {
  try {
    await ensureSeeded();
    const rows = publishedOnly
      ? await db
          .select()
          .from(kbArticles)
          .where(eq(kbArticles.status, "Published"))
          .orderBy(desc(kbArticles.updatedAt))
      : await db.select().from(kbArticles).orderBy(desc(kbArticles.updatedAt));
    return rows.map(mapKbRow);
  } catch (err) {
    throw wrapDbError("listKbArticlesRecord", err);
  }
}

export async function getKbArticleByIdRecord(id: string): Promise<KBArticle | null> {
  try {
    await ensureSeeded();
    const [row] = await db.select().from(kbArticles).where(eq(kbArticles.id, id)).limit(1);
    return row ? mapKbRow(row) : null;
  } catch (err) {
    throw wrapDbError("getKbArticleByIdRecord", err);
  }
}

export async function createKbArticleRecord(
  input: Partial<KBArticle>,
  authorId: string
): Promise<KBArticle> {
  try {
    await ensureSeeded();
    if (input.status !== undefined && !["Published", "Draft"].includes(input.status)) {
      throw new Error("VALIDATION:KB article status must be Published or Draft.");
    }
    const created = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(782146)`);
      const allIds = await tx.select({ id: kbArticles.id }).from(kbArticles);
      const maxNum = Math.max(
        200,
        ...allIds.map((row) => Number(row.id.replace(/\D/g, "")) || 200)
      );
      const [row] = await tx
        .insert(kbArticles)
        .values({
          id: `KB-${maxNum + 1}`,
          title: (input.title ?? "").trim(),
          category: input.category || "Network & VPN",
          summary: input.summary?.trim() || "",
          content: input.content?.trim() || "",
          authorId,
          status: input.status ?? "Published",
          views: 1,
          helpfulCount: 0,
          notHelpfulCount: 0,
          readTimeMins: Math.max(1, input.readTimeMins ?? 3),
          updatedAt: new Date(),
        })
        .returning();
      return row;
    });
    return mapKbRow(created);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("VALIDATION:")) throw err;
    throw wrapDbError("createKbArticleRecord", err);
  }
}

export async function updateKbArticleRecord(
  id: string,
  input: Partial<KBArticle>
): Promise<KBArticle | null> {
  try {
    await ensureSeeded();
    if (input.status !== undefined && !["Published", "Draft"].includes(input.status)) {
      throw new Error("VALIDATION:KB article status must be Published or Draft.");
    }
    const [existing] = await db.select().from(kbArticles).where(eq(kbArticles.id, id)).limit(1);
    if (!existing) return null;
    const [updated] = await db
      .update(kbArticles)
      .set({
        title: input.title?.trim() ?? existing.title,
        category: input.category ?? existing.category,
        summary: input.summary?.trim() ?? existing.summary,
        content: input.content?.trim() ?? existing.content,
        status: input.status ?? existing.status,
        readTimeMins: input.readTimeMins ? Math.max(1, input.readTimeMins) : existing.readTimeMins,
        updatedAt: new Date(),
      })
      .where(eq(kbArticles.id, id))
      .returning();
    return mapKbRow(updated);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("VALIDATION:")) throw err;
    throw wrapDbError("updateKbArticleRecord", err);
  }
}

export async function incrementKbViewRecord(
  id: string,
  publishedOnly = false
): Promise<KBArticle | null> {
  try {
    await ensureSeeded();
    const whereExpr = publishedOnly
      ? and(eq(kbArticles.id, id), eq(kbArticles.status, "Published"))
      : eq(kbArticles.id, id);
    const [updated] = await db
      .update(kbArticles)
      .set({ views: sql`${kbArticles.views} + 1` })
      .where(whereExpr)
      .returning();
    return updated ? mapKbRow(updated) : null;
  } catch (err) {
    throw wrapDbError("incrementKbViewRecord", err);
  }
}

export async function voteKbArticleRecord(
  id: string,
  helpful: boolean,
  publishedOnly = false
): Promise<KBArticle | null> {
  try {
    await ensureSeeded();
    const whereExpr = publishedOnly
      ? and(eq(kbArticles.id, id), eq(kbArticles.status, "Published"))
      : eq(kbArticles.id, id);
    const [updated] = await db
      .update(kbArticles)
      .set(
        helpful
          ? { helpfulCount: sql`${kbArticles.helpfulCount} + 1` }
          : { notHelpfulCount: sql`${kbArticles.notHelpfulCount} + 1` }
      )
      .where(whereExpr)
      .returning();
    return updated ? mapKbRow(updated) : null;
  } catch (err) {
    throw wrapDbError("voteKbArticleRecord", err);
  }
}

export async function deleteKbArticleRecord(id: string): Promise<boolean> {
  try {
    await ensureSeeded();
    const deleted = await db.delete(kbArticles).where(eq(kbArticles.id, id)).returning();
    return deleted.length > 0;
  } catch (err) {
    throw wrapDbError("deleteKbArticleRecord", err);
  }
}

// --- Users ---
export async function listUsersRecord(params: {
  search?: string;
  role?: string;
  status?: string;
  page?: number;
  size?: number;
}) {
  try {
    await ensureSeeded();
    const conditions = [];
    if (params.role && params.role !== "All") {
      conditions.push(eq(users.role, params.role));
    }
    if (params.status && params.status !== "All") {
      conditions.push(eq(users.status, params.status));
    }
    if (params.search && params.search.trim()) {
      const pattern = `%${params.search.trim()}%`;
      conditions.push(
        or(
          ilike(users.name, pattern),
          ilike(users.email, pattern),
          ilike(users.title, pattern),
          ilike(users.role, pattern)
        )!
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const pageNum = Math.max(0, Number(params.page) || 0);
    const pageSize = Math.min(200, Math.max(1, Number(params.size) || 200));

    const [{ total }] = await db.select({ total: count() }).from(users).where(whereClause);
    const rows = await db
      .select()
      .from(users)
      .where(whereClause)
      .orderBy(desc(users.lastActiveAt))
      .limit(pageSize)
      .offset(pageNum * pageSize);

    const content = rows.map((r) => sanitizeUser(mapUserRow(r)));
    const totalElements = Number(total);

    return {
      content,
      page: pageNum,
      size: pageSize,
      totalElements,
      totalPages: Math.max(1, Math.ceil(totalElements / pageSize)),
    };
  } catch (err) {
    throw wrapDbError("listUsersRecord", err);
  }
}

const VALID_USER_ROLES: UserRole[] = ["Admin", "Manager", "Engineer", "Analyst", "Requester"];
const VALID_USER_STATUSES: UserStatus[] = ["Active", "Away", "Deactivated"];

export async function createUserRecord(
  input: Partial<User> & { newPassword?: string }
): Promise<User> {
  try {
    await ensureSeeded();
    if (input.role && !VALID_USER_ROLES.includes(input.role)) {
      throw new Error("VALIDATION:Invalid user role.");
    }
    if (input.status && !VALID_USER_STATUSES.includes(input.status)) {
      throw new Error("VALIDATION:Invalid user status.");
    }
    if (input.newPassword !== undefined && input.newPassword.trim().length > 0 && input.newPassword.trim().length < 8) {
      throw new Error("VALIDATION:Password must be at least 8 characters.");
    }
    const fallbackDept = await db.select({ id: departments.id }).from(departments).limit(1);
    const [created] = await db
      .insert(users)
      .values({
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        name: (input.name ?? "").trim(),
        email: (input.email ?? "").trim().toLowerCase(),
        passwordHash: hashPassword(input.newPassword?.trim() || crypto.randomBytes(16).toString("hex")),
        role: input.role ?? "Analyst",
        title: input.title?.trim() || "Analyst",
        departmentId: input.departmentId || fallbackDept[0]?.id || null,
        status: input.status ?? "Active",
        phone: input.phone?.trim() || "",
        avatarUrl: input.avatarUrl ?? null,
        lastActiveAt: new Date(),
      })
      .returning();
    return sanitizeUser(mapUserRow(created));
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("VALIDATION:")) throw err;
    throw wrapDbError("createUserRecord", err);
  }
}

export async function updateUserRecord(
  id: string,
  input: Partial<User> & { newPassword?: string },
  allowPrivilegedFields: boolean,
  actorRole?: UserRole
): Promise<User | null> {
  try {
    await ensureSeeded();
    if (input.role && !VALID_USER_ROLES.includes(input.role)) {
      throw new Error("VALIDATION:Invalid user role.");
    }
    if (input.status && !VALID_USER_STATUSES.includes(input.status)) {
      throw new Error("VALIDATION:Invalid user status.");
    }
    if (input.newPassword !== undefined && input.newPassword.trim().length > 0 && input.newPassword.trim().length < 8) {
      throw new Error("VALIDATION:Password must be at least 8 characters.");
    }

    const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing) return null;

    if (existing.role === "Admin" && actorRole && actorRole !== "Admin") {
      throw new Error("FORBIDDEN:Only Admins may modify Admin accounts.");
    }

    const values: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.email) values.email = input.email.trim().toLowerCase();
    if (input.name) values.name = input.name.trim();
    if (input.title) values.title = input.title.trim();
    if (input.phone !== undefined) values.phone = input.phone.trim();
    if (allowPrivilegedFields) {
      if (input.role) values.role = input.role;
      if (input.departmentId !== undefined) values.departmentId = input.departmentId || null;
      if (input.status) values.status = input.status;
    }
    if (input.newPassword && input.newPassword.trim().length >= 8) {
      values.passwordHash = hashPassword(input.newPassword.trim());
    }

    const [updated] = await db.update(users).set(values).where(eq(users.id, id)).returning();
    return sanitizeUser(mapUserRow(updated));
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.startsWith("VALIDATION:") || err.message.startsWith("FORBIDDEN:"))
    ) {
      throw err;
    }
    throw wrapDbError("updateUserRecord", err);
  }
}

export async function toggleUserStatusRecord(
  id: string,
  actorRole?: UserRole
): Promise<User | null> {
  try {
    await ensureSeeded();
    const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing) return null;
    if (existing.role === "Admin" && actorRole && actorRole !== "Admin") {
      throw new Error("FORBIDDEN:Only Admins may deactivate or reactivate Admin accounts.");
    }
    const nextStatus = existing.status === "Deactivated" ? "Active" : "Deactivated";
    const [updated] = await db
      .update(users)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return sanitizeUser(mapUserRow(updated));
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("FORBIDDEN:")) throw err;
    throw wrapDbError("toggleUserStatusRecord", err);
  }
}

// --- Departments ---
export async function listDepartmentsRecord(): Promise<Department[]> {
  try {
    await ensureSeeded();
    const rows = await db.select().from(departments).orderBy(asc(departments.name));
    return rows.map(mapDeptRow);
  } catch (err) {
    throw wrapDbError("listDepartmentsRecord", err);
  }
}

export async function createDepartmentRecord(input: Omit<Department, "id">): Promise<Department> {
  try {
    await ensureSeeded();
    const [created] = await db
      .insert(departments)
      .values({
        id: `dept-${crypto.randomUUID().slice(0, 8)}`,
        name: input.name.trim(),
        code: input.code.trim().toUpperCase(),
        leadId: input.leadId || null,
        emailAlias: input.emailAlias.trim(),
        slaTier: input.slaTier || "Gold",
        costCenter: input.costCenter?.trim() || "CC-4000",
        description: input.description?.trim() || "",
      })
      .returning();
    return mapDeptRow(created);
  } catch (err) {
    throw wrapDbError("createDepartmentRecord", err);
  }
}

export async function updateDepartmentRecord(
  id: string,
  input: Partial<Omit<Department, "id">>
): Promise<Department | null> {
  try {
    await ensureSeeded();
    const [existing] = await db.select().from(departments).where(eq(departments.id, id)).limit(1);
    if (!existing) return null;
    const [updated] = await db
      .update(departments)
      .set({
        name: input.name?.trim() ?? existing.name,
        code: input.code ? input.code.trim().toUpperCase() : existing.code,
        leadId: input.leadId !== undefined ? input.leadId || null : existing.leadId,
        emailAlias: input.emailAlias?.trim() ?? existing.emailAlias,
        slaTier: input.slaTier ?? existing.slaTier,
        costCenter: input.costCenter?.trim() ?? existing.costCenter,
        description: input.description?.trim() ?? existing.description,
        updatedAt: new Date(),
      })
      .where(eq(departments.id, id))
      .returning();
    return mapDeptRow(updated);
  } catch (err) {
    throw wrapDbError("updateDepartmentRecord", err);
  }
}

export async function deleteDepartmentRecord(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await ensureSeeded();
    const [{ total }] = await db.select({ total: count() }).from(departments);
    if (Number(total) <= 1) {
      return { ok: false, error: "At least one department must remain active." };
    }
    const [{ linkedIncidents }] = await db
      .select({ linkedIncidents: count() })
      .from(incidents)
      .where(eq(incidents.departmentId, id));
    if (Number(linkedIncidents) > 0) {
      return {
        ok: false,
        error: `Cannot delete department with ${linkedIncidents} assigned incident(s). Reassign incidents first.`,
      };
    }
    const deleted = await db.delete(departments).where(eq(departments.id, id)).returning();
    if (deleted.length === 0) return { ok: false, error: "Department not found." };
    return { ok: true };
  } catch (err) {
    throw wrapDbError("deleteDepartmentRecord", err);
  }
}

// --- Notifications ---
function buildRequesterNotificationScope(userId: string) {
  return or(
    eq(notifications.recipientId, userId),
    and(sql`${notifications.recipientId} IS NULL`, eq(notifications.category, "system"))
  )!;
}

export async function listNotificationsRecord(scope?: {
  userId: string;
  role: UserRole;
}): Promise<AppNotification[]> {
  try {
    await ensureSeeded();
    const whereExpr =
      scope?.role === "Requester"
        ? buildRequesterNotificationScope(scope.userId)
        : scope?.userId
          ? or(eq(notifications.recipientId, scope.userId), sql`${notifications.recipientId} IS NULL`)!
          : undefined;
    const rows = await db
      .select()
      .from(notifications)
      .where(whereExpr)
      .orderBy(desc(notifications.createdAt))
      .limit(100);
    return rows.map(mapNotifRow);
  } catch (err) {
    throw wrapDbError("listNotificationsRecord", err);
  }
}

export async function setNotificationReadRecord(
  id: string,
  read: boolean,
  scope?: { userId: string; role: UserRole }
): Promise<AppNotification | null> {
  try {
    await ensureSeeded();
    const whereExpr =
      scope?.role === "Requester"
        ? and(eq(notifications.id, id), buildRequesterNotificationScope(scope.userId))
        : eq(notifications.id, id);
    const [updated] = await db
      .update(notifications)
      .set({ isRead: read })
      .where(whereExpr)
      .returning();
    return updated ? mapNotifRow(updated) : null;
  } catch (err) {
    throw wrapDbError("setNotificationReadRecord", err);
  }
}

export async function markAllNotificationsReadRecord(scope?: {
  userId: string;
  role: UserRole;
}): Promise<void> {
  try {
    await ensureSeeded();
    if (scope?.role === "Requester") {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(buildRequesterNotificationScope(scope.userId));
    } else {
      await db.update(notifications).set({ isRead: true });
    }
  } catch (err) {
    throw wrapDbError("markAllNotificationsReadRecord", err);
  }
}

export async function deleteNotificationRecord(
  id: string,
  scope?: { userId: string; role: UserRole }
): Promise<"deleted" | "not_found" | "forbidden"> {
  try {
    await ensureSeeded();
    const [existing] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, id))
      .limit(1);
    if (!existing) return "not_found";
    if (scope?.role === "Requester" && existing.recipientId !== scope.userId) {
      return "forbidden";
    }
    if (existing.recipientId && scope && existing.recipientId !== scope.userId && scope.role !== "Admin") {
      return "forbidden";
    }
    const deleted = await db.delete(notifications).where(eq(notifications.id, id)).returning();
    return deleted.length > 0 ? "deleted" : "not_found";
  } catch (err) {
    throw wrapDbError("deleteNotificationRecord", err);
  }
}

// --- Settings & Audit Logs & Reset ---
export async function getSettingsRecord(): Promise<WorkspaceSettings> {
  try {
    await ensureSeeded();
    const [row] = await db
      .select()
      .from(workspaceSettings)
      .where(eq(workspaceSettings.id, "default"))
      .limit(1);
    if (!row) {
      throw new Error("Workspace settings record missing.");
    }
    return mapSettingsRow(row);
  } catch (err) {
    throw wrapDbError("getSettingsRecord", err);
  }
}

export async function updateSettingsRecord(
  patch: Partial<WorkspaceSettings>
): Promise<WorkspaceSettings> {
  try {
    await ensureSeeded();
    if (patch.defaultPriority !== undefined && !VALID_INCIDENT_PRIORITIES.includes(patch.defaultPriority)) {
      throw new Error("VALIDATION:Default priority must be P1, P2, P3, or P4.");
    }
    if (
      patch.slaWarningThresholdPct !== undefined &&
      (!Number.isInteger(patch.slaWarningThresholdPct) ||
        patch.slaWarningThresholdPct < 50 ||
        patch.slaWarningThresholdPct > 99)
    ) {
      throw new Error("VALIDATION:SLA warning threshold must be an integer between 50 and 99.");
    }
    if (
      patch.digestFrequency !== undefined &&
      !["Realtime", "Hourly", "Daily"].includes(patch.digestFrequency)
    ) {
      throw new Error("VALIDATION:Digest frequency must be Realtime, Hourly, or Daily.");
    }
    if (patch.theme !== undefined && !["light", "dark"].includes(patch.theme)) {
      throw new Error("VALIDATION:Theme must be light or dark.");
    }
    if (patch.orgName !== undefined && patch.orgName.trim().length < 2) {
      throw new Error("VALIDATION:Organization name must be at least 2 characters.");
    }
    if (patch.supportEmail !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.supportEmail.trim())) {
      throw new Error("VALIDATION:Support email must be a valid email address.");
    }

    const current = await getSettingsRecord();
    const [updated] = await db
      .update(workspaceSettings)
      .set({
        orgName: patch.orgName?.trim() ?? current.orgName,
        supportEmail: patch.supportEmail?.trim() ?? current.supportEmail,
        timezone: patch.timezone?.trim() ?? current.timezone,
        defaultPriority: patch.defaultPriority ?? current.defaultPriority,
        autoAssignCritical: patch.autoAssignCritical ?? current.autoAssignCritical,
        slaWarningThresholdPct: patch.slaWarningThresholdPct ?? current.slaWarningThresholdPct,
        digestFrequency: patch.digestFrequency ?? current.digestFrequency,
        theme: patch.theme ?? current.theme,
        compactTables: patch.compactTables ?? current.compactTables,
        updatedAt: new Date(),
      })
      .where(eq(workspaceSettings.id, "default"))
      .returning();
    return mapSettingsRow(updated);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("VALIDATION:")) throw err;
    throw wrapDbError("updateSettingsRecord", err);
  }
}

export async function listAuditLogsRecord(page = 0, size = 25) {
  try {
    await ensureSeeded();
    const pageNum = Math.max(0, page);
    const pageSize = Math.min(100, Math.max(1, size));
    const [{ total }] = await db.select({ total: count() }).from(auditLogs);
    const rows = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(pageSize)
      .offset(pageNum * pageSize);

    const totalElements = Number(total);
    const content: AuditLogItemRecord[] = rows.map((r) => ({
      id: r.id,
      actorId: r.actorId ?? "system",
      actorEmail: r.actorEmail,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      details: r.details,
      ipAddress: r.ipAddress ?? undefined,
      createdAt: r.createdAt.toISOString(),
    }));

    return {
      content,
      page: pageNum,
      size: pageSize,
      totalElements,
      totalPages: Math.max(1, Math.ceil(totalElements / pageSize)),
    };
  } catch (err) {
    throw wrapDbError("listAuditLogsRecord", err);
  }
}

export async function resetWorkspaceDatabase(): Promise<void> {
  try {
    await runSeedTransaction(true);
  } catch (err) {
    throw wrapDbError("resetWorkspaceDatabase", err);
  }
}

// --- Real PostgreSQL Analytics & Trend Aggregation ---
export async function getReportsSummaryRecord(params: {
  days?: number;
  departmentId?: string;
  priority?: string;
  requesterOnlyUserId?: string;
}) {
  try {
    await ensureSeeded();
    const numDays = Math.min(30, Math.max(4, params.days ?? 10));
    const conditions = [];
    if (params.requesterOnlyUserId) {
      conditions.push(eq(incidents.requesterId, params.requesterOnlyUserId));
    }
    if (params.departmentId && params.departmentId !== "All") {
      conditions.push(eq(incidents.departmentId, params.departmentId));
    }
    if (params.priority && params.priority !== "All") {
      conditions.push(eq(incidents.priority, params.priority));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await db
      .select({
        id: incidents.id,
        status: incidents.status,
        priority: incidents.priority,
        category: incidents.category,
        departmentId: incidents.departmentId,
        createdAt: incidents.createdAt,
        resolvedAt: incidents.resolvedAt,
        resolutionDueAt: incidents.resolutionDueAt,
        slaPaused: incidents.slaPaused,
      })
      .from(incidents)
      .where(whereClause);

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dailyTrend = Array.from({ length: numDays }).map((_, idx) => {
      const dayOffset = numDays - 1 - idx;
      const dayStart = startOfToday - dayOffset * 86_400_000;
      const dayEnd = dayStart + 86_400_000;
      const label = new Date(dayStart).toLocaleDateString("en-US", {
        month: "numeric",
        day: "numeric",
      });

      const created = rows.filter((r) => {
        const t = r.createdAt.getTime();
        return t >= dayStart && t < dayEnd;
      }).length;

      const resolved = rows.filter((r) => {
        if (!r.resolvedAt) return false;
        const t = r.resolvedAt.getTime();
        return t >= dayStart && t < dayEnd;
      }).length;

      return { label, created, resolved };
    });

    return {
      total: rows.length,
      dailyTrend,
    };
  } catch (err) {
    throw wrapDbError("getReportsSummaryRecord", err);
  }
}
