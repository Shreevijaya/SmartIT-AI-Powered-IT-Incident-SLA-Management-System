import { relations, sql } from "drizzle-orm";
import {
  AnyPgColumn,
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

export const departments = pgTable(
  "departments",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    name: varchar("name", { length: 120 }).notNull().unique(),
    code: varchar("code", { length: 24 }).notNull().unique(),
    leadId: varchar("lead_id", { length: 64 }).references((): AnyPgColumn => users.id, {
      onDelete: "set null",
    }),
    emailAlias: varchar("email_alias", { length: 160 }).notNull(),
    slaTier: varchar("sla_tier", { length: 32 }).notNull().default("Gold"),
    costCenter: varchar("cost_center", { length: 40 }).notNull(),
    description: text("description").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("chk_departments_sla_tier", sql`${t.slaTier} IN ('Platinum', 'Gold', 'Standard')`),
    index("idx_departments_lead").on(t.leadId),
  ]
);

export const users = pgTable(
  "users",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    uid: varchar("uid", { length: 128 }).unique(),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 160 }).notNull().unique(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    role: varchar("role", { length: 32 }).notNull().default("Analyst"),
    title: varchar("title", { length: 160 }).notNull(),
    departmentId: varchar("department_id", { length: 64 }).references(() => departments.id, {
      onDelete: "set null",
    }),
    status: varchar("status", { length: 32 }).notNull().default("Active"),
    phone: varchar("phone", { length: 40 }).notNull().default(""),
    avatarUrl: varchar("avatar_url", { length: 512 }),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check(
      "chk_users_role",
      sql`${t.role} IN ('Admin', 'Manager', 'Engineer', 'Analyst', 'Requester')`
    ),
    check("chk_users_status", sql`${t.status} IN ('Active', 'Away', 'Deactivated')`),
    index("idx_users_department").on(t.departmentId),
    index("idx_users_role_status").on(t.role, t.status),
  ]
);

export const slaPolicies = pgTable(
  "sla_policies",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    name: varchar("name", { length: 160 }).notNull(),
    priority: varchar("priority", { length: 16 }).notNull(),
    responseTargetMins: integer("response_target_mins").notNull(),
    resolutionTargetMins: integer("resolution_target_mins").notNull(),
    businessHoursOnly: boolean("business_hours_only").notNull().default(false),
    escalationThresholdPct: integer("escalation_threshold_pct").notNull().default(80),
    escalateToRole: varchar("escalate_to_role", { length: 32 }).notNull(),
    active: boolean("active").notNull().default(true),
    description: text("description").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("chk_sla_priority", sql`${t.priority} IN ('P1', 'P2', 'P3', 'P4')`),
    check("chk_sla_response_mins", sql`${t.responseTargetMins} >= 1`),
    check("chk_sla_resolution_gt_response", sql`${t.resolutionTargetMins} > ${t.responseTargetMins}`),
    check("chk_sla_threshold_pct", sql`${t.escalationThresholdPct} BETWEEN 50 AND 99`),
    check(
      "chk_sla_escalate_role",
      sql`${t.escalateToRole} IN ('Admin', 'Manager', 'Engineer', 'Analyst', 'Requester')`
    ),
    index("idx_sla_priority_active").on(t.priority, t.active),
  ]
);

export const incidents = pgTable(
  "incidents",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    title: varchar("title", { length: 240 }).notNull(),
    description: text("description").notNull(),
    status: varchar("status", { length: 32 }).notNull().default("New"),
    priority: varchar("priority", { length: 16 }).notNull().default("P3"),
    impact: varchar("impact", { length: 16 }).notNull().default("Medium"),
    urgency: varchar("urgency", { length: 16 }).notNull().default("Medium"),
    category: varchar("category", { length: 80 }).notNull(),
    departmentId: varchar("department_id", { length: 64 })
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    requesterId: varchar("requester_id", { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    assigneeId: varchar("assignee_id", { length: 64 }).references(() => users.id, {
      onDelete: "set null",
    }),
    affectedService: varchar("affected_service", { length: 160 }).notNull(),
    responseDueAt: timestamp("response_due_at", { withTimezone: true }).notNull(),
    resolutionDueAt: timestamp("resolution_due_at", { withTimezone: true }).notNull(),
    firstRespondedAt: timestamp("first_responded_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    slaPaused: boolean("sla_paused").notNull().default(false),
    slaPausedReason: varchar("sla_paused_reason", { length: 255 }),
    version: bigint("version", { mode: "number" }).notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check(
      "chk_incidents_status",
      sql`${t.status} IN ('New', 'In Progress', 'Pending', 'Resolved', 'Closed')`
    ),
    check("chk_incidents_priority", sql`${t.priority} IN ('P1', 'P2', 'P3', 'P4')`),
    check("chk_incidents_impact", sql`${t.impact} IN ('High', 'Medium', 'Low')`),
    check("chk_incidents_urgency", sql`${t.urgency} IN ('High', 'Medium', 'Low')`),
    check("chk_incidents_due_order", sql`${t.resolutionDueAt} >= ${t.responseDueAt}`),
    index("idx_incidents_status").on(t.status),
    index("idx_incidents_priority").on(t.priority),
    index("idx_incidents_department").on(t.departmentId),
    index("idx_incidents_requester").on(t.requesterId),
    index("idx_incidents_assignee").on(t.assigneeId),
    index("idx_incidents_due").on(t.resolutionDueAt),
    index("idx_incidents_updated").on(t.updatedAt),
    index("idx_incidents_status_priority").on(t.status, t.priority),
  ]
);

export const incidentComments = pgTable(
  "incident_comments",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    incidentId: varchar("incident_id", { length: 64 })
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    authorId: varchar("author_id", { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    body: text("body").notNull(),
    isInternal: boolean("is_internal").notNull().default(false),
    attachmentName: varchar("attachment_name", { length: 255 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_comments_incident").on(t.incidentId, t.createdAt)]
);

export const incidentActivity = pgTable(
  "incident_activity",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    incidentId: varchar("incident_id", { length: 64 })
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    actorId: varchar("actor_id", { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    action: varchar("action", { length: 120 }).notNull(),
    detail: text("detail").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_activity_incident").on(t.incidentId, t.createdAt)]
);

export const kbArticles = pgTable(
  "kb_articles",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    title: varchar("title", { length: 240 }).notNull(),
    category: varchar("category", { length: 80 }).notNull(),
    summary: text("summary").notNull(),
    content: text("content").notNull(),
    authorId: varchar("author_id", { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: varchar("status", { length: 32 }).notNull().default("Published"),
    views: integer("views").notNull().default(0),
    helpfulCount: integer("helpful_count").notNull().default(0),
    notHelpfulCount: integer("not_helpful_count").notNull().default(0),
    readTimeMins: integer("read_time_mins").notNull().default(3),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("chk_kb_status", sql`${t.status} IN ('Published', 'Draft')`),
    check("chk_kb_views_nonneg", sql`${t.views} >= 0`),
    check("chk_kb_helpful_nonneg", sql`${t.helpfulCount} >= 0 AND ${t.notHelpfulCount} >= 0`),
    check("chk_kb_read_time_pos", sql`${t.readTimeMins} >= 1`),
    index("idx_kb_category_status").on(t.category, t.status),
  ]
);

export const notifications = pgTable(
  "notifications",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    recipientId: varchar("recipient_id", { length: 64 }).references(() => users.id, {
      onDelete: "cascade",
    }),
    title: varchar("title", { length: 200 }).notNull(),
    message: text("message").notNull(),
    category: varchar("category", { length: 32 }).notNull(),
    isRead: boolean("is_read").notNull().default(false),
    targetPage: varchar("target_page", { length: 64 }).notNull().default("incidents"),
    targetId: varchar("target_id", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check(
      "chk_notifications_category",
      sql`${t.category} IN ('sla', 'assignment', 'incident', 'system')`
    ),
    index("idx_notifications_read").on(t.isRead, t.createdAt),
    index("idx_notifications_recipient").on(t.recipientId, t.isRead),
  ]
);

export const workspaceSettings = pgTable(
  "workspace_settings",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    orgName: varchar("org_name", { length: 160 }).notNull(),
    supportEmail: varchar("support_email", { length: 160 }).notNull(),
    timezone: varchar("timezone", { length: 80 }).notNull(),
    defaultPriority: varchar("default_priority", { length: 16 }).notNull().default("P3"),
    autoAssignCritical: boolean("auto_assign_critical").notNull().default(true),
    slaWarningThresholdPct: integer("sla_warning_threshold_pct").notNull().default(75),
    digestFrequency: varchar("digest_frequency", { length: 32 }).notNull().default("Realtime"),
    theme: varchar("theme", { length: 16 }).notNull().default("light"),
    compactTables: boolean("compact_tables").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("chk_settings_priority", sql`${t.defaultPriority} IN ('P1', 'P2', 'P3', 'P4')`),
    check("chk_settings_threshold", sql`${t.slaWarningThresholdPct} BETWEEN 50 AND 99`),
    check(
      "chk_settings_digest",
      sql`${t.digestFrequency} IN ('Realtime', 'Hourly', 'Daily')`
    ),
    check("chk_settings_theme", sql`${t.theme} IN ('light', 'dark')`),
  ]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    actorId: varchar("actor_id", { length: 64 }),
    actorEmail: varchar("actor_email", { length: 160 }).notNull(),
    action: varchar("action", { length: 120 }).notNull(),
    entityType: varchar("entity_type", { length: 80 }).notNull(),
    entityId: varchar("entity_id", { length: 64 }).notNull(),
    details: text("details").notNull(),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("idx_audit_entity").on(t.entityType, t.entityId, t.createdAt),
    index("idx_audit_created").on(t.createdAt),
  ]
);

// Drizzle Relational Definitions
export const departmentsRelations = relations(departments, ({ one, many }) => ({
  lead: one(users, {
    fields: [departments.leadId],
    references: [users.id],
  }),
  members: many(users),
  incidents: many(incidents),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  department: one(departments, {
    fields: [users.departmentId],
    references: [departments.id],
  }),
  requestedIncidents: many(incidents, { relationName: "requester" }),
  assignedIncidents: many(incidents, { relationName: "assignee" }),
  kbArticles: many(kbArticles),
  comments: many(incidentComments),
}));

export const incidentsRelations = relations(incidents, ({ one, many }) => ({
  department: one(departments, {
    fields: [incidents.departmentId],
    references: [departments.id],
  }),
  requester: one(users, {
    fields: [incidents.requesterId],
    references: [users.id],
    relationName: "requester",
  }),
  assignee: one(users, {
    fields: [incidents.assigneeId],
    references: [users.id],
    relationName: "assignee",
  }),
  comments: many(incidentComments),
  activityLog: many(incidentActivity),
}));

export const incidentCommentsRelations = relations(incidentComments, ({ one }) => ({
  incident: one(incidents, {
    fields: [incidentComments.incidentId],
    references: [incidents.id],
  }),
  author: one(users, {
    fields: [incidentComments.authorId],
    references: [users.id],
  }),
}));

export const incidentActivityRelations = relations(incidentActivity, ({ one }) => ({
  incident: one(incidents, {
    fields: [incidentActivity.incidentId],
    references: [incidents.id],
  }),
  actor: one(users, {
    fields: [incidentActivity.actorId],
    references: [users.id],
  }),
}));

export const kbArticlesRelations = relations(kbArticles, ({ one }) => ({
  author: one(users, {
    fields: [kbArticles.authorId],
    references: [users.id],
  }),
}));
