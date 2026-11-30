import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { adminAuth } from "./src/lib/firebase-admin.ts";
import {
  addIncidentCommentRecord,
  bulkUpdateIncidentsRecord,
  createDepartmentRecord,
  createIncidentRecord,
  createKbArticleRecord,
  createSlaPolicyRecord,
  createUserRecord,
  deleteDepartmentRecord,
  deleteKbArticleRecord,
  deleteNotificationRecord,
  deleteSlaPolicyRecord,
  findUserByEmail,
  findUserById,
  getIncidentById,
  getPublicBootstrap,
  getReportsSummaryRecord,
  getSettingsRecord,
  incrementKbViewRecord,
  listAuditLogsRecord,
  listDepartmentsRecord,
  listKbArticlesRecord,
  listNotificationsRecord,
  listSlaPoliciesRecord,
  listUsersRecord,
  markAllNotificationsReadRecord,
  queryIncidents,
  recordAudit,
  registerUserAccount,
  resetWorkspaceDatabase,
  sanitizeUser,
  setNotificationReadRecord,
  toggleSlaPolicyRecord,
  toggleUserStatusRecord,
  touchUserActive,
  updateDepartmentRecord,
  updateIncidentRecord,
  updateKbArticleRecord,
  updateSettingsRecord,
  updateSlaPolicyRecord,
  updateUserRecord,
  upsertFirebaseUser,
  voteKbArticleRecord,
} from "./src/db/repository.ts";
import { verifyPassword } from "./src/db/seed.ts";
import { AuthedRequest, requireAuth, requireRoles, signJwt } from "./src/middleware/auth.ts";
import type {
  AiClassificationResult,
  AiTriageResult,
  Department,
  ImpactUrgency,
  Incident,
  IncidentPriority,
  IncidentStatus,
  KBArticle,
  SLAPolicy,
  User,
  WorkspaceSettings,
} from "./src/types/itsm.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SPRING_BOOT_URL = (() => {
  const raw = (process.env.SPRING_BOOT_URL || "").trim().replace(/\/+$/, "");
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return raw;
    }
  } catch {
    // Ignore non-URL placeholder values
  }
  return "";
})();
const ALLOW_DEMO_LOGIN = process.env.ALLOW_DEMO_LOGIN !== "false";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function handleGeminiError(res: express.Response, err: unknown) {
  const message = err instanceof Error ? err.message : "Unknown Gemini API error";
  const errStatus =
    typeof (err as { status?: unknown })?.status === "number"
      ? (err as { status: number }).status
      : undefined;
  const statusMatch = message.match(/\b(400|401|403|404|429|500|502|503)\b/);
  const status = errStatus ?? (statusMatch ? Number(statusMatch[1]) : 500);

  if (status === 403 || message.includes("PERMISSION_DENIED") || message.includes("API_KEY_INVALID")) {
    return res.status(403).json({
      error: "Gemini API key is missing or invalid. Verify GEMINI_API_KEY in Settings > Secrets.",
      code: "API_KEY_INVALID",
    });
  }
  if (status === 429 || message.includes("RESOURCE_EXHAUSTED")) {
    return res.status(429).json({
      error: "Gemini API rate limit or quota reached. Please try again shortly.",
      code: "RESOURCE_EXHAUSTED",
    });
  }
  return res.status(status >= 400 && status < 600 ? status : 500).json({
    error: message,
    code: "GEMINI_ERROR",
  });
}

function handleDbRouteError(res: express.Response, err: unknown, fallback = "Internal database error") {
  const msg = err instanceof Error ? err.message : fallback;
  if (msg.startsWith("VALIDATION:")) {
    return res.status(400).json({ error: msg.slice("VALIDATION:".length), code: "VALIDATION_ERROR" });
  }
  if (msg.startsWith("FORBIDDEN:")) {
    return res.status(403).json({ error: msg.slice("FORBIDDEN:".length), code: "FORBIDDEN" });
  }
  if (msg.startsWith("NOT_FOUND:")) {
    return res.status(404).json({ error: msg.slice("NOT_FOUND:".length), code: "NOT_FOUND" });
  }
  if (msg.startsWith("CONFLICT:")) {
    return res.status(409).json({ error: msg.slice("CONFLICT:".length), code: "CONFLICT" });
  }
  return res.status(500).json({ error: msg || fallback, code: "DATABASE_ERROR" });
}

async function proxyToSpringBoot(req: express.Request, res: express.Response) {
  const targetUrl = `${SPRING_BOOT_URL}${req.originalUrl}`;
  const headers: Record<string, string> = {
    "Content-Type": req.headers["content-type"] || "application/json",
  };
  if (req.headers.authorization) {
    headers.Authorization = req.headers.authorization;
  }

  const init: RequestInit = {
    method: req.method,
    headers,
  };
  if (!["GET", "HEAD"].includes(req.method.toUpperCase()) && req.body !== undefined) {
    init.body = JSON.stringify(req.body);
  }

  const upstream = await fetch(targetUrl, init);
  const text = await upstream.text();
  res.status(upstream.status);
  const contentType = upstream.headers.get("content-type");
  if (contentType) res.setHeader("Content-Type", contentType);
  return res.send(text);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      backendMode: SPRING_BOOT_URL ? "spring-boot-proxy" : "node-postgres",
      aiConfigured: Boolean(getGeminiClient()),
    });
  });

  if (SPRING_BOOT_URL) {
    app.use("/api/v1", async (req, res) => {
      try {
        await proxyToSpringBoot(req, res);
      } catch (err) {
        res.status(502).json({
          error: `Spring Boot upstream unavailable at ${SPRING_BOOT_URL}`,
          code: "UPSTREAM_UNAVAILABLE",
          detail: err instanceof Error ? err.message : String(err),
        });
      }
    });
  } else {
    const v1 = express.Router();

    // --- Public Bootstrap & Authentication ---
    v1.get("/auth/bootstrap", async (_req, res) => {
      try {
        const data = await getPublicBootstrap(ALLOW_DEMO_LOGIN);
        return res.json(data);
      } catch (err) {
        return handleDbRouteError(res, err, "Unable to load workspace bootstrap metadata.");
      }
    });

    v1.post("/auth/google", async (req, res) => {
      try {
        const { idToken } = req.body as { idToken?: string };
        if (!idToken || typeof idToken !== "string") {
          return res.status(400).json({ error: "Firebase ID token is required." });
        }
        const decoded = await adminAuth.verifyIdToken(idToken);
        if (!decoded.email) {
          return res.status(400).json({ error: "Google account does not expose a verified email." });
        }
        const user = await upsertFirebaseUser({
          uid: decoded.uid,
          email: decoded.email,
          name: decoded.name,
          avatarUrl: decoded.picture,
        });
        if (user.status === "Deactivated") {
          return res.status(403).json({ error: "This account is deactivated.", code: "ACCOUNT_DEACTIVATED" });
        }
        const token = signJwt({ sub: user.email, uid: user.id, role: user.role });
        await recordAudit(user, "USER_GOOGLE_SSO", "User", user.id, "Authenticated via Google SSO", req.ip);
        return res.json({ token, tokenType: "Bearer", user: sanitizeUser(user) });
      } catch (err) {
        console.error("Google SSO verification error:", err);
        return res.status(401).json({ error: "Google Sign-In verification failed.", code: "INVALID_TOKEN" });
      }
    });

    v1.post("/auth/login", async (req, res) => {
      try {
        const { email, password } = req.body as { email?: string; password?: string };
        if (!email || !password || password.length < 6) {
          return res.status(400).json({ error: "Valid email and password (min 6 chars) are required." });
        }
        const user = await findUserByEmail(email);
        if (!user || !verifyPassword(password, user.passwordHash)) {
          return res.status(401).json({ error: "Invalid email or password.", code: "INVALID_CREDENTIALS" });
        }
        if (user.status === "Deactivated") {
          return res.status(403).json({ error: "This account is deactivated.", code: "ACCOUNT_DEACTIVATED" });
        }
        const updated = (await touchUserActive(user.id)) ?? user;
        const token = signJwt({ sub: updated.email, uid: updated.id, role: updated.role });
        await recordAudit(updated, "USER_LOGIN", "User", updated.id, "Authenticated via email/password", req.ip);
        return res.json({ token, tokenType: "Bearer", user: sanitizeUser(updated) });
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.post("/auth/register", async (req, res) => {
      try {
        const { name, email, password, title, departmentId } = req.body as {
          name?: string;
          email?: string;
          password?: string;
          title?: string;
          departmentId?: string;
        };
        if (!name || name.trim().length < 2) {
          return res.status(400).json({ error: "Full name must be at least 2 characters." });
        }
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
          return res.status(400).json({ error: "Valid corporate email is required." });
        }
        if (!password || password.length < 8) {
          return res.status(400).json({ error: "Password must be at least 8 characters." });
        }
        const existing = await findUserByEmail(email);
        if (existing) {
          return res.status(409).json({ error: "An account with this corporate email already exists." });
        }
        const created = await registerUserAccount({ name, email, password, title, departmentId });
        const token = signJwt({ sub: created.email, uid: created.id, role: created.role });
        await recordAudit(created, "USER_REGISTERED", "User", created.id, "Registered new account", req.ip);
        return res.status(201).json({ token, tokenType: "Bearer", user: sanitizeUser(created) });
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.post("/auth/demo-session", async (req, res) => {
      try {
        if (!ALLOW_DEMO_LOGIN) {
          return res.status(403).json({ error: "Demo role sign-in is disabled." });
        }
        const { userId } = req.body as { userId?: string };
        if (!userId) {
          return res.status(400).json({ error: "User ID is required." });
        }
        const user = await findUserById(userId);
        if (!user) {
          return res.status(404).json({ error: "Requested user not found." });
        }
        if (user.status === "Deactivated") {
          return res.status(400).json({ error: "Cannot sign in to deactivated account." });
        }
        const updated = (await touchUserActive(user.id)) ?? user;
        const token = signJwt({ sub: updated.email, uid: updated.id, role: updated.role });
        await recordAudit(updated, "DEMO_LOGIN", "User", updated.id, "Signed in via workspace role switch", req.ip);
        return res.json({ token, tokenType: "Bearer", user: sanitizeUser(updated) });
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.get("/auth/me", requireAuth, (req: AuthedRequest, res) => {
      return res.json(sanitizeUser(req.authUser!));
    });

    // --- Incidents ---
    v1.get("/incidents", requireAuth, async (req: AuthedRequest, res) => {
      try {
        const {
          search = "",
          status = "",
          priority = "",
          departmentId = "",
          assigneeId = "",
          page = "0",
          size = "100",
          sortBy = "updatedAt",
          sortDir = "desc",
        } = req.query as Record<string, string>;

        const isRequester = req.authUser!.role === "Requester";
        const result = await queryIncidents({
          search,
          status,
          priority,
          departmentId,
          assigneeId,
          requesterOnlyUserId: isRequester ? req.authUser!.id : undefined,
          page: Number(page) || 0,
          size: Number(size) || 100,
          sortBy,
          sortDir,
        });
        return res.json(result);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.get("/incidents/:id", requireAuth, async (req: AuthedRequest, res) => {
      try {
        const isRequester = req.authUser!.role === "Requester";
        const inc = await getIncidentById(String(req.params.id), {
          includeInternal: !isRequester,
        });
        if (!inc) return res.status(404).json({ error: "Incident not found." });
        if (isRequester && inc.requesterId !== req.authUser!.id) {
          return res.status(403).json({ error: "You may only view incidents you submitted.", code: "FORBIDDEN" });
        }
        return res.json(inc);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.post("/incidents", requireAuth, async (req: AuthedRequest, res) => {
      try {
        const body = req.body as {
          title?: string;
          description?: string;
          priority?: IncidentPriority;
          impact?: ImpactUrgency;
          urgency?: ImpactUrgency;
          category?: string;
          departmentId?: string;
          assigneeId?: string | null;
          affectedService?: string;
        };
        if (!body.title || body.title.trim().length < 6) {
          return res.status(400).json({ error: "Incident title must be at least 6 characters." });
        }
        if (!body.description || body.description.trim().length < 15) {
          return res.status(400).json({ error: "Incident description must be at least 15 characters." });
        }
        if (!body.departmentId) {
          return res.status(400).json({ error: "Department ID is required." });
        }
        if (body.priority && !["P1", "P2", "P3", "P4"].includes(body.priority)) {
          return res.status(400).json({ error: "Priority must be P1, P2, P3, or P4." });
        }
        if (body.impact && !["High", "Medium", "Low"].includes(body.impact)) {
          return res.status(400).json({ error: "Impact must be High, Medium, or Low." });
        }
        if (body.urgency && !["High", "Medium", "Low"].includes(body.urgency)) {
          return res.status(400).json({ error: "Urgency must be High, Medium, or Low." });
        }

        // Requesters cannot assign agents directly on submission
        const safeAssignee =
          req.authUser!.role === "Requester" ? null : (body.assigneeId ?? null);

        const created = await createIncidentRecord({
          title: body.title,
          description: body.description,
          priority: body.priority,
          impact: body.impact,
          urgency: body.urgency,
          category: body.category,
          departmentId: body.departmentId,
          assigneeId: safeAssignee,
          affectedService: body.affectedService,
          requesterId: req.authUser!.id,
        });
        await recordAudit(req.authUser!, "INCIDENT_CREATED", "Incident", created.id, created.title, req.ip);
        return res.status(201).json(created);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.patch(
      "/incidents/bulk",
      requireAuth,
      requireRoles("Admin", "Manager", "Engineer", "Analyst"),
      async (req: AuthedRequest, res) => {
        try {
          const { ids, status, assigneeId, auditSummary } = req.body as {
            ids?: string[];
            status?: IncidentStatus;
            assigneeId?: string;
            auditSummary?: string;
          };
          if (!Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ error: "Incident IDs are required." });
          }
          const updatedList = await bulkUpdateIncidentsRecord(ids, req.authUser!.id, {
            status,
            assigneeId,
            auditSummary,
          });
          await recordAudit(
            req.authUser!,
            "INCIDENT_BULK_UPDATE",
            "Incident",
            ids.join(","),
            auditSummary || "Bulk updated",
            req.ip
          );
          return res.json(updatedList);
        } catch (err) {
          return handleDbRouteError(res, err);
        }
      }
    );

    v1.patch(
      "/incidents/:id",
      requireAuth,
      requireRoles("Admin", "Manager", "Engineer", "Analyst"),
      async (req: AuthedRequest, res) => {
        try {
          const patch = req.body as Partial<Incident> & { auditSummary?: string; clearAssignee?: boolean };
          const updated = await updateIncidentRecord(String(req.params.id), req.authUser!.id, patch);
          if (!updated) return res.status(404).json({ error: "Incident not found." });
          if (patch.auditSummary) {
            await recordAudit(
              req.authUser!,
              "INCIDENT_UPDATED",
              "Incident",
              updated.id,
              patch.auditSummary,
              req.ip
            );
          }
          return res.json(updated);
        } catch (err) {
          return handleDbRouteError(res, err);
        }
      }
    );

    v1.post("/incidents/:id/comments", requireAuth, async (req: AuthedRequest, res) => {
      try {
        const inc = await getIncidentById(String(req.params.id));
        if (!inc) return res.status(404).json({ error: "Incident not found." });
        const { body, isInternal, attachmentName } = req.body as {
          body?: string;
          isInternal?: boolean;
          attachmentName?: string;
        };
        if (req.authUser!.role === "Requester") {
          if (inc.requesterId !== req.authUser!.id) {
            return res.status(403).json({ error: "You may only reply to incidents you submitted.", code: "FORBIDDEN" });
          }
          if (isInternal) {
            return res.status(403).json({ error: "Requesters cannot create internal work notes.", code: "FORBIDDEN" });
          }
        }
        if (!body || body.trim().length < 3) {
          return res.status(400).json({ error: "Comment body must be at least 3 characters." });
        }
        const updated = await addIncidentCommentRecord({
          incidentId: inc.id,
          authorId: req.authUser!.id,
          body,
          isInternal: Boolean(isInternal),
          attachmentName,
          includeInternal: req.authUser!.role !== "Requester",
        });
        await recordAudit(
          req.authUser!,
          "INCIDENT_COMMENT",
          "Incident",
          inc.id,
          isInternal ? "Added internal work note" : "Added public reply",
          req.ip
        );
        return res.status(201).json(updated);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    // --- SLA Policies ---
    v1.get("/sla-policies", requireAuth, async (_req, res) => {
      try {
        return res.json(await listSlaPoliciesRecord());
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.post("/sla-policies", requireAuth, requireRoles("Admin", "Manager"), async (req: AuthedRequest, res) => {
      try {
        const body = req.body as Partial<Omit<SLAPolicy, "id">>;
        if (!body.name || body.name.trim().length < 4) {
          return res.status(400).json({ error: "Policy name must be at least 4 characters." });
        }
        if (!body.priority || !["P1", "P2", "P3", "P4"].includes(body.priority)) {
          return res.status(400).json({ error: "Priority must be P1, P2, P3, or P4." });
        }
        if (
          typeof body.responseTargetMins !== "number" ||
          typeof body.resolutionTargetMins !== "number" ||
          body.responseTargetMins < 1 ||
          body.resolutionTargetMins <= body.responseTargetMins
        ) {
          return res.status(400).json({ error: "Resolution target must exceed response target (min 1m)." });
        }
        const escalateToRole = body.escalateToRole ?? "Manager";
        if (!["Admin", "Manager", "Engineer", "Analyst", "Requester"].includes(escalateToRole)) {
          return res.status(400).json({ error: "Invalid escalation role." });
        }
        const escalationThresholdPct = body.escalationThresholdPct ?? 80;
        if (escalationThresholdPct < 50 || escalationThresholdPct > 99) {
          return res.status(400).json({ error: "Escalation threshold must be between 50 and 99." });
        }
        const created = await createSlaPolicyRecord({
          name: body.name,
          priority: body.priority,
          responseTargetMins: body.responseTargetMins,
          resolutionTargetMins: body.resolutionTargetMins,
          businessHoursOnly: Boolean(body.businessHoursOnly),
          escalationThresholdPct,
          escalateToRole,
          active: body.active ?? true,
          description: body.description ?? "",
        });
        await recordAudit(req.authUser!, "SLA_CREATED", "SlaPolicy", created.id, created.name, req.ip);
        return res.status(201).json(created);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.put("/sla-policies/:id", requireAuth, requireRoles("Admin", "Manager"), async (req: AuthedRequest, res) => {
      try {
        const body = req.body as Partial<Omit<SLAPolicy, "id">>;
        if (
          body.responseTargetMins !== undefined &&
          body.resolutionTargetMins !== undefined &&
          body.resolutionTargetMins <= body.responseTargetMins
        ) {
          return res.status(400).json({ error: "Resolution target must exceed response target." });
        }
        const updated = await updateSlaPolicyRecord(String(req.params.id), body);
        if (!updated) return res.status(404).json({ error: "SLA policy not found." });
        await recordAudit(req.authUser!, "SLA_UPDATED", "SlaPolicy", updated.id, updated.name, req.ip);
        return res.json(updated);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.patch("/sla-policies/:id/toggle", requireAuth, requireRoles("Admin", "Manager"), async (req: AuthedRequest, res) => {
      try {
        const updated = await toggleSlaPolicyRecord(String(req.params.id));
        if (!updated) return res.status(404).json({ error: "SLA policy not found." });
        await recordAudit(req.authUser!, "SLA_TOGGLED", "SlaPolicy", updated.id, `active=${updated.active}`, req.ip);
        return res.json(updated);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.delete("/sla-policies/:id", requireAuth, requireRoles("Admin", "Manager"), async (req: AuthedRequest, res) => {
      try {
        const ok = await deleteSlaPolicyRecord(String(req.params.id));
        if (!ok) return res.status(404).json({ error: "SLA policy not found." });
        await recordAudit(req.authUser!, "SLA_DELETED", "SlaPolicy", String(req.params.id), "Removed SLA policy", req.ip);
        return res.status(204).send();
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    // --- Knowledge Base ---
    v1.get("/kb-articles", requireAuth, async (req: AuthedRequest, res) => {
      try {
        const publishedOnly = req.authUser!.role === "Requester";
        return res.json(await listKbArticlesRecord(publishedOnly));
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.post(
      "/kb-articles",
      requireAuth,
      requireRoles("Admin", "Manager", "Engineer", "Analyst"),
      async (req: AuthedRequest, res) => {
        try {
          const body = req.body as Partial<KBArticle>;
          if (!body.title || body.title.trim().length < 6) {
            return res.status(400).json({ error: "Title must be at least 6 characters." });
          }
          const created = await createKbArticleRecord(body, req.authUser!.id);
          await recordAudit(req.authUser!, "KB_CREATED", "KbArticle", created.id, created.title, req.ip);
          return res.status(201).json(created);
        } catch (err) {
          return handleDbRouteError(res, err);
        }
      }
    );

    v1.put(
      "/kb-articles/:id",
      requireAuth,
      requireRoles("Admin", "Manager", "Engineer", "Analyst"),
      async (req: AuthedRequest, res) => {
        try {
          const updated = await updateKbArticleRecord(String(req.params.id), req.body as Partial<KBArticle>);
          if (!updated) return res.status(404).json({ error: "Article not found." });
          await recordAudit(req.authUser!, "KB_UPDATED", "KbArticle", updated.id, updated.title, req.ip);
          return res.json(updated);
        } catch (err) {
          return handleDbRouteError(res, err);
        }
      }
    );

    v1.post("/kb-articles/:id/view", requireAuth, async (req: AuthedRequest, res) => {
      try {
        const publishedOnly = req.authUser!.role === "Requester";
        const updated = await incrementKbViewRecord(String(req.params.id), publishedOnly);
        if (!updated) return res.status(404).json({ error: "Article not found." });
        return res.json(updated);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.post("/kb-articles/:id/vote", requireAuth, async (req: AuthedRequest, res) => {
      try {
        const { helpful } = req.body as { helpful?: boolean };
        const publishedOnly = req.authUser!.role === "Requester";
        const updated = await voteKbArticleRecord(String(req.params.id), Boolean(helpful), publishedOnly);
        if (!updated) return res.status(404).json({ error: "Article not found." });
        return res.json(updated);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.delete("/kb-articles/:id", requireAuth, requireRoles("Admin", "Manager"), async (req: AuthedRequest, res) => {
      try {
        const ok = await deleteKbArticleRecord(String(req.params.id));
        if (!ok) return res.status(404).json({ error: "Article not found." });
        await recordAudit(req.authUser!, "KB_DELETED", "KbArticle", String(req.params.id), "Deleted KB article", req.ip);
        return res.status(204).send();
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    // --- Users ---
    v1.get("/users", requireAuth, async (req, res) => {
      try {
        const { search = "", role = "", status = "", page = "0", size = "200" } =
          req.query as Record<string, string>;
        const data = await listUsersRecord({
          search,
          role,
          status,
          page: Number(page) || 0,
          size: Number(size) || 200,
        });
        return res.json(data);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.post("/users", requireAuth, requireRoles("Admin", "Manager"), async (req: AuthedRequest, res) => {
      try {
        const body = req.body as Partial<User> & { newPassword?: string };
        if (!body.name || !body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
          return res.status(400).json({ error: "Valid name and corporate email are required." });
        }
        if (body.role === "Admin" && req.authUser!.role !== "Admin") {
          return res.status(403).json({ error: "Only Admins can provision new Admin accounts.", code: "FORBIDDEN" });
        }
        const existing = await findUserByEmail(body.email);
        if (existing) {
          return res.status(409).json({ error: "A user with this email already exists." });
        }
        const created = await createUserRecord(body);
        await recordAudit(req.authUser!, "USER_CREATED", "User", created.id, created.email, req.ip);
        return res.status(201).json(created);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.put("/users/:id", requireAuth, async (req: AuthedRequest, res) => {
      try {
        const targetId = String(req.params.id);
        const isSelf = req.authUser!.id === targetId;
        const isPrivileged = req.authUser!.role === "Admin" || req.authUser!.role === "Manager";
        if (!isSelf && !isPrivileged) {
          return res.status(403).json({ error: "Insufficient permissions to edit this user.", code: "FORBIDDEN" });
        }
        const body = req.body as Partial<User> & { newPassword?: string };
        if (body.role === "Admin" && req.authUser!.role !== "Admin") {
          return res.status(403).json({ error: "Only Admins can grant the Admin role.", code: "FORBIDDEN" });
        }
        if (body.email) {
          const dup = await findUserByEmail(body.email);
          if (dup && dup.id !== targetId) {
            return res.status(409).json({ error: "Another user already uses this email." });
          }
        }
        const updated = await updateUserRecord(targetId, body, isPrivileged, req.authUser!.role);
        if (!updated) return res.status(404).json({ error: "User not found." });
        await recordAudit(req.authUser!, "USER_UPDATED", "User", updated.id, updated.email, req.ip);
        return res.json(updated);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.patch(
      "/users/:id/toggle-status",
      requireAuth,
      requireRoles("Admin", "Manager"),
      async (req: AuthedRequest, res) => {
        try {
          const targetId = String(req.params.id);
          if (targetId === req.authUser!.id) {
            return res.status(400).json({ error: "You cannot deactivate your own active session." });
          }
          const updated = await toggleUserStatusRecord(targetId, req.authUser!.role);
          if (!updated) return res.status(404).json({ error: "User not found." });
          await recordAudit(req.authUser!, "USER_STATUS_TOGGLED", "User", updated.id, updated.status, req.ip);
          return res.json(updated);
        } catch (err) {
          return handleDbRouteError(res, err);
        }
      }
    );

    // --- Departments ---
    v1.get("/departments", requireAuth, async (_req, res) => {
      try {
        return res.json(await listDepartmentsRecord());
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.post("/departments", requireAuth, requireRoles("Admin", "Manager"), async (req: AuthedRequest, res) => {
      try {
        const body = req.body as Omit<Department, "id">;
        if (!body.name || !body.code) {
          return res.status(400).json({ error: "Department name and code are required." });
        }
        if (body.slaTier && !["Platinum", "Gold", "Standard"].includes(body.slaTier)) {
          return res.status(400).json({ error: "SLA Tier must be Platinum, Gold, or Standard." });
        }
        const created = await createDepartmentRecord(body);
        await recordAudit(req.authUser!, "DEPARTMENT_CREATED", "Department", created.id, created.name, req.ip);
        return res.status(201).json(created);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.put("/departments/:id", requireAuth, requireRoles("Admin", "Manager"), async (req: AuthedRequest, res) => {
      try {
        const body = req.body as Partial<Omit<Department, "id">>;
        if (body.slaTier && !["Platinum", "Gold", "Standard"].includes(body.slaTier)) {
          return res.status(400).json({ error: "SLA Tier must be Platinum, Gold, or Standard." });
        }
        const updated = await updateDepartmentRecord(String(req.params.id), body);
        if (!updated) return res.status(404).json({ error: "Department not found." });
        await recordAudit(req.authUser!, "DEPARTMENT_UPDATED", "Department", updated.id, updated.name, req.ip);
        return res.json(updated);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.delete("/departments/:id", requireAuth, requireRoles("Admin"), async (req: AuthedRequest, res) => {
      try {
        const result = await deleteDepartmentRecord(String(req.params.id));
        if (!result.ok) {
          return res.status(result.error === "Department not found." ? 404 : 400).json({ error: result.error });
        }
        await recordAudit(req.authUser!, "DEPARTMENT_DELETED", "Department", String(req.params.id), "Removed department", req.ip);
        return res.status(204).send();
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    // --- Notifications ---
    v1.get("/notifications", requireAuth, async (req: AuthedRequest, res) => {
      try {
        return res.json(
          await listNotificationsRecord({
            userId: req.authUser!.id,
            role: req.authUser!.role,
          })
        );
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.patch("/notifications/:id/read", requireAuth, async (req: AuthedRequest, res) => {
      try {
        const read = Boolean((req.body as { read?: boolean }).read ?? true);
        const updated = await setNotificationReadRecord(String(req.params.id), read, {
          userId: req.authUser!.id,
          role: req.authUser!.role,
        });
        if (!updated) return res.status(404).json({ error: "Notification not found." });
        return res.json(updated);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.post("/notifications/mark-all-read", requireAuth, async (req: AuthedRequest, res) => {
      try {
        await markAllNotificationsReadRecord({
          userId: req.authUser!.id,
          role: req.authUser!.role,
        });
        return res.status(204).send();
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.delete("/notifications/:id", requireAuth, async (req: AuthedRequest, res) => {
      try {
        const outcome = await deleteNotificationRecord(String(req.params.id), {
          userId: req.authUser!.id,
          role: req.authUser!.role,
        });
        if (outcome === "not_found") return res.status(404).json({ error: "Notification not found." });
        if (outcome === "forbidden") {
          return res.status(403).json({
            error: "Insufficient permissions to delete shared workspace alerts.",
            code: "FORBIDDEN",
          });
        }
        return res.status(204).send();
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    // --- Reports Aggregation ---
    v1.get("/reports/summary", requireAuth, async (req: AuthedRequest, res) => {
      try {
        const { days = "10", departmentId = "All", priority = "All" } =
          req.query as Record<string, string>;
        const summary = await getReportsSummaryRecord({
          days: Number(days) || 10,
          departmentId,
          priority,
          requesterOnlyUserId: req.authUser!.role === "Requester" ? req.authUser!.id : undefined,
        });
        return res.json(summary);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    // --- Settings, Audit Logs & Workspace Reset ---
    v1.get("/settings", requireAuth, async (_req, res) => {
      try {
        return res.json(await getSettingsRecord());
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.put("/settings", requireAuth, requireRoles("Admin", "Manager"), async (req: AuthedRequest, res) => {
      try {
        const saved = await updateSettingsRecord(req.body as Partial<WorkspaceSettings>);
        await recordAudit(req.authUser!, "SETTINGS_UPDATED", "WorkspaceSettings", "default", saved.orgName, req.ip);
        return res.json(saved);
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.get("/audit-logs", requireAuth, requireRoles("Admin", "Manager"), async (req, res) => {
      try {
        const page = Math.max(0, Number(req.query.page) || 0);
        const size = Math.min(100, Math.max(1, Number(req.query.size) || 25));
        return res.json(await listAuditLogsRecord(page, size));
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    v1.post("/workspace/reset", requireAuth, requireRoles("Admin"), async (req: AuthedRequest, res) => {
      try {
        await resetWorkspaceDatabase();
        await recordAudit(req.authUser!, "WORKSPACE_RESET", "Workspace", "default", "Restored PostgreSQL default dataset", req.ip);
        return res.json({ ok: true });
      } catch (err) {
        return handleDbRouteError(res, err);
      }
    });

    // --- AI Assistant (Server-Side Gemini Integration with Strict Validation & Retry) ---
    const VALID_CATEGORIES = [
      "Network & VPN",
      "Identity & Access",
      "Cloud Infrastructure",
      "Enterprise Apps",
      "Endpoint & MDM",
      "Database & Storage",
      "Security & Compliance",
      "Hardware & AV",
    ];
    const VALID_PRIORITIES: IncidentPriority[] = ["P1", "P2", "P3", "P4"];
    const VALID_IMPACT_URGENCY: ImpactUrgency[] = ["High", "Medium", "Low"];

    const normalizeEnum = <T extends string>(
      raw: unknown,
      allowed: readonly T[],
      fallback: T,
      fieldLabel: string,
      warnings: string[]
    ): T => {
      if (typeof raw === "string") {
        const trimmed = raw.trim();
        const exact = allowed.find((a) => a.toLowerCase() === trimmed.toLowerCase());
        if (exact) return exact;
        const partial = allowed.find((a) => trimmed.toUpperCase().includes(a.toUpperCase()));
        if (partial) return partial;
      }
      warnings.push(`${fieldLabel} normalized to ${fallback}.`);
      return fallback;
    };

    const normalizeCategory = (raw: unknown, fallback: string, warnings: string[]): string => {
      if (typeof raw === "string") {
        const trimmed = raw.trim();
        const exact = VALID_CATEGORIES.find((c) => c.toLowerCase() === trimmed.toLowerCase());
        if (exact) return exact;
        const fuzzy = VALID_CATEGORIES.find(
          (c) =>
            trimmed.toLowerCase().includes(c.split(" ")[0].toLowerCase()) ||
            c.toLowerCase().includes(trimmed.toLowerCase())
        );
        if (fuzzy) {
          warnings.push(`Mapped suggested category "${trimmed}" to taxonomy "${fuzzy}".`);
          return fuzzy;
        }
      }
      const safeFallback = VALID_CATEGORIES.includes(fallback) ? fallback : VALID_CATEGORIES[0];
      warnings.push(`Category defaulted to "${safeFallback}" after taxonomy validation.`);
      return safeFallback;
    };

    const parseAiJson = (rawText: string): Record<string, unknown> | null => {
      const cleaned = rawText
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      try {
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
        return null;
      } catch {
        return null;
      }
    };

    const callGeminiWithRetry = async <T>(fn: () => Promise<T>): Promise<T> => {
      let lastErr: unknown;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          return await fn();
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : "";
          const nonRetryable = /\b(400|401|403|404|429)\b|PERMISSION_DENIED|API_KEY_INVALID|RESOURCE_EXHAUSTED/.test(
            msg
          );
          if (nonRetryable || attempt === 1) {
            throw err;
          }
          await new Promise((r) => setTimeout(r, 600));
        }
      }
      throw lastErr;
    };

    v1.post("/ai/chat", requireAuth, async (req: AuthedRequest, res) => {
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(403).json({
          error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
          code: "MISSING_API_KEY",
          retryable: false,
        });
      }

      const { messages, workspaceContext } = req.body as {
        messages?: Array<{ role: "user" | "assistant"; content: string }>;
        workspaceContext?: string;
      };
      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: "Messages array is required." });
      }
      const cleanMessages = messages
        .filter((m) => m && typeof m.content === "string" && m.content.trim().length > 0)
        .slice(-20)
        .map((m) => ({
          role: m.role === "assistant" ? ("model" as const) : ("user" as const),
          parts: [{ text: m.content.trim().slice(0, 6000) }],
        }));

      if (cleanMessages.length === 0) {
        return res.status(400).json({ error: "At least one non-empty message is required." });
      }

      const systemInstruction = [
        "You are the SmartIT Enterprise Service Desk Copilot.",
        "Assist IT service managers, SREs, and support analysts with incident classification, priority assessment, summarization, troubleshooting diagnostics, and resolution summaries.",
        "Be concise, structured, factual, and operational. Cite specific incident IDs or KB article IDs from the provided workspace context when relevant.",
        workspaceContext ? `\nLIVE WORKSPACE CONTEXT:\n${String(workspaceContext).slice(0, 12000)}` : "",
      ].join("\n");

      try {
        const text = await callGeminiWithRetry(async () => {
          const response = await ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents: cleanMessages,
            config: { systemInstruction },
          });
          const out = response.text?.trim();
          if (!out) {
            throw new Error("502 Empty response received from Gemini model.");
          }
          return out;
        });
        await recordAudit(req.authUser!, "AI_COPILOT_QUERY", "AiAssistant", "chat", "Generated operational copilot guidance", req.ip);
        return res.json({ reply: text });
      } catch (err) {
        return handleGeminiError(res, err);
      }
    });

    v1.post("/ai/classify", requireAuth, async (req: AuthedRequest, res) => {
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(403).json({
          error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
          code: "MISSING_API_KEY",
          retryable: false,
        });
      }
      const { title, description, affectedService, departments } = req.body as {
        title?: string;
        description?: string;
        affectedService?: string;
        departments?: Array<{ id: string; name: string; code: string }>;
      };

      if (!title || title.trim().length < 4 || !description || description.trim().length < 8) {
        return res.status(400).json({
          error: "Provide an incident title (4+ chars) and symptoms (8+ chars) for classification.",
        });
      }

      const dbDepts = await listDepartmentsRecord();
      const deptList =
        Array.isArray(departments) && departments.length > 0
          ? departments
          : dbDepts.map((d) => ({ id: d.id, name: d.name, code: d.code }));

      const prompt = [
        "Classify this IT incident and recommend ITIL Impact, Urgency, Priority, and owning Support Group.",
        `Allowed Categories: ${VALID_CATEGORIES.join(", ")}`,
        `Allowed Departments: ${deptList.map((d) => `${d.id} (${d.name} - ${d.code})`).join("; ")}`,
        `Title: ${title.trim()}`,
        affectedService ? `Affected Service: ${affectedService.trim()}` : "",
        `Description: ${description.trim()}`,
      ]
        .filter(Boolean)
        .join("\n");

      try {
        const raw = await callGeminiWithRetry(async () => {
          const response = await ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              systemInstruction:
                "You are an enterprise ITIL service desk classifier. Return strict JSON matching the schema with valid category, priority (P1-P4), impact (High/Medium/Low), urgency (High/Medium/Low), departmentId, rationale, and confidenceScore (0-100).",
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  suggestedCategory: { type: Type.STRING },
                  classificationRationale: { type: Type.STRING },
                  suggestedDepartmentId: { type: Type.STRING },
                  recommendedPriority: { type: Type.STRING },
                  recommendedImpact: { type: Type.STRING },
                  recommendedUrgency: { type: Type.STRING },
                  priorityRationale: { type: Type.STRING },
                  confidenceScore: { type: Type.INTEGER },
                },
                required: [
                  "suggestedCategory",
                  "classificationRationale",
                  "recommendedPriority",
                  "recommendedImpact",
                  "recommendedUrgency",
                  "priorityRationale",
                ],
              },
            },
          });
          const text = (response.text ?? "").trim();
          if (!parseAiJson(text)) {
            throw new Error("502 Invalid JSON structure received from Gemini model.");
          }
          return text;
        });

        const parsed = parseAiJson(raw);
        if (!parsed) {
          return res.status(502).json({
            error: "AI response failed JSON validation.",
            code: "INVALID_AI_RESPONSE",
            retryable: true,
          });
        }

        const warnings: string[] = [];
        const suggestedCategory = normalizeCategory(parsed.suggestedCategory, "Network & VPN", warnings);
        const recommendedImpact = normalizeEnum(parsed.recommendedImpact, VALID_IMPACT_URGENCY, "Medium", "Impact", warnings);
        const recommendedUrgency = normalizeEnum(parsed.recommendedUrgency, VALID_IMPACT_URGENCY, "Medium", "Urgency", warnings);
        const recommendedPriority = normalizeEnum(parsed.recommendedPriority, VALID_PRIORITIES, "P3", "Priority", warnings);

        const rawDept = typeof parsed.suggestedDepartmentId === "string" ? parsed.suggestedDepartmentId.trim() : "";
        const validDept = deptList.find((d) => d.id === rawDept || d.code.toLowerCase() === rawDept.toLowerCase());
        if (rawDept && !validDept) {
          warnings.push(`Unrecognized department ID "${rawDept}" omitted.`);
        }

        const confidenceRaw = Number(parsed.confidenceScore);
        const confidenceScore = Number.isFinite(confidenceRaw)
          ? Math.max(10, Math.min(100, Math.round(confidenceRaw)))
          : 82;

        const classification: AiClassificationResult = {
          suggestedCategory,
          classificationRationale:
            typeof parsed.classificationRationale === "string" && parsed.classificationRationale.trim().length > 0
              ? parsed.classificationRationale.trim().slice(0, 500)
              : `Matched incident symptoms to ${suggestedCategory}.`,
          suggestedDepartmentId: validDept?.id ?? null,
          recommendedPriority,
          recommendedImpact,
          recommendedUrgency,
          priorityRationale:
            typeof parsed.priorityRationale === "string" && parsed.priorityRationale.trim().length > 0
              ? parsed.priorityRationale.trim().slice(0, 500)
              : `Assessed as ${recommendedPriority} (${recommendedImpact} impact / ${recommendedUrgency} urgency).`,
          confidenceScore,
          validated: warnings.length === 0,
          validationWarnings: warnings,
          source: "gemini",
        };

        await recordAudit(req.authUser!, "AI_CLASSIFICATION_SUGGESTED", "AiAssistant", "draft", `${suggestedCategory} / ${recommendedPriority}`, req.ip);
        return res.json({ classification });
      } catch (err) {
        return handleGeminiError(res, err);
      }
    });

    v1.post(
      "/ai/triage",
      requireAuth,
      requireRoles("Admin", "Manager", "Engineer", "Analyst"),
      async (req: AuthedRequest, res) => {
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(403).json({
          error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
          code: "MISSING_API_KEY",
          retryable: false,
        });
      }
      const { incident, departments, kbArticles } = req.body as {
        incident?: {
          id: string;
          title: string;
          description: string;
          status?: string;
          category: string;
          priority: string;
          impact: string;
          urgency: string;
          affectedService?: string;
          comments?: Array<{ author: string; isInternal: boolean; body: string }>;
        };
        departments?: Array<{ id: string; name: string; code: string }>;
        kbArticles?: Array<{ id: string; title: string; category: string; summary: string }>;
      };
      if (!incident || !incident.title) {
        return res.status(400).json({ error: "Incident details are required for triage." });
      }

      const dbDepts = await listDepartmentsRecord();
      const deptList =
        Array.isArray(departments) && departments.length > 0
          ? departments
          : dbDepts.map((d) => ({ id: d.id, name: d.name, code: d.code }));
      const kbList = Array.isArray(kbArticles) ? kbArticles : [];

      const kbSummary = kbList
        .map((k) => `${k.id} (${k.category}): ${k.title} — ${k.summary}`)
        .join("\n");
      const commentSummary = (incident.comments ?? [])
        .slice(-6)
        .map((c) => `- [${c.isInternal ? "Work Note" : "Public Reply"}] ${c.author}: ${c.body}`)
        .join("\n");

      const prompt = [
        `Perform comprehensive ITSM triage for incident ${incident.id}:`,
        `Title: ${incident.title}`,
        `Status: ${incident.status ?? "Open"} | Service: ${incident.affectedService ?? incident.category}`,
        `Current Classification: ${incident.category} | Priority: ${incident.priority} | Impact: ${incident.impact} | Urgency: ${incident.urgency}`,
        `Allowed Categories: ${VALID_CATEGORIES.join(", ")}`,
        `Allowed Departments: ${deptList.map((d) => `${d.id} (${d.name} - ${d.code})`).join("; ")}`,
        `Description:\n${incident.description}`,
        commentSummary ? `\nRecent Timeline Notes:\n${commentSummary}` : "",
        kbSummary ? `\nAvailable Knowledge Base Articles:\n${kbSummary}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      try {
        const raw = await callGeminiWithRetry(async () => {
          const response = await ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              systemInstruction: [
                "You are a senior IT Service Management triage and resolution engineer.",
                "Produce complete, factual JSON covering all 5 operational dimensions:",
                "1) Incident classification (suggestedCategory from Allowed Categories, classificationRationale, suggestedDepartmentId from Allowed Departments)",
                "2) Priority recommendation (recommendedPriority P1-P4, recommendedImpact High/Medium/Low, recommendedUrgency High/Medium/Low, priorityRationale)",
                "3) Concise incidentSummary synthesizing symptoms, timeline notes, and operational impact",
                "4) Troubleshooting suggestions (probableCause, 3-6 concrete actionable resolutionSteps, matchedKbId only if directly matching one in Available KB Articles or empty string)",
                "5) Formal resolutionSummary suitable for closing audit documentation and a clear requester-facing draftReply.",
              ].join("\n"),
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  suggestedCategory: { type: Type.STRING },
                  classificationRationale: { type: Type.STRING },
                  suggestedDepartmentId: { type: Type.STRING },
                  recommendedPriority: { type: Type.STRING },
                  recommendedImpact: { type: Type.STRING },
                  recommendedUrgency: { type: Type.STRING },
                  priorityRationale: { type: Type.STRING },
                  incidentSummary: { type: Type.STRING },
                  probableCause: { type: Type.STRING },
                  resolutionSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
                  matchedKbId: { type: Type.STRING },
                  resolutionSummary: { type: Type.STRING },
                  draftReply: { type: Type.STRING },
                  confidenceScore: { type: Type.INTEGER },
                },
                required: [
                  "suggestedCategory",
                  "recommendedPriority",
                  "recommendedImpact",
                  "recommendedUrgency",
                  "incidentSummary",
                  "probableCause",
                  "resolutionSteps",
                  "resolutionSummary",
                  "draftReply",
                ],
              },
            },
          });
          const text = (response.text ?? "").trim();
          if (!parseAiJson(text)) {
            throw new Error("502 Invalid JSON structure received from Gemini model.");
          }
          return text;
        });

        const parsed = parseAiJson(raw);
        if (!parsed) {
          return res.status(502).json({
            error: "AI triage response failed schema validation.",
            code: "INVALID_AI_RESPONSE",
            retryable: true,
          });
        }

        const warnings: string[] = [];
        const fallbackPriority = normalizeEnum(incident.priority, VALID_PRIORITIES, "P3", "Current Priority", []);
        const fallbackImpact = normalizeEnum(incident.impact, VALID_IMPACT_URGENCY, "Medium", "Current Impact", []);
        const fallbackUrgency = normalizeEnum(incident.urgency, VALID_IMPACT_URGENCY, "Medium", "Current Urgency", []);

        const suggestedCategory = normalizeCategory(parsed.suggestedCategory, incident.category, warnings);
        const recommendedPriority = normalizeEnum(parsed.recommendedPriority, VALID_PRIORITIES, fallbackPriority, "Priority", warnings);
        const recommendedImpact = normalizeEnum(parsed.recommendedImpact, VALID_IMPACT_URGENCY, fallbackImpact, "Impact", warnings);
        const recommendedUrgency = normalizeEnum(parsed.recommendedUrgency, VALID_IMPACT_URGENCY, fallbackUrgency, "Urgency", warnings);

        const rawDept = typeof parsed.suggestedDepartmentId === "string" ? parsed.suggestedDepartmentId.trim() : "";
        const validDept = deptList.find((d) => d.id === rawDept || d.code.toLowerCase() === rawDept.toLowerCase());
        if (rawDept && !validDept) {
          warnings.push(`Ignored unrecognized department suggestion "${rawDept}".`);
        }

        const rawKb = typeof parsed.matchedKbId === "string" ? parsed.matchedKbId.trim() : "";
        const validKb = rawKb ? kbList.find((k) => k.id.toLowerCase() === rawKb.toLowerCase()) : undefined;
        if (rawKb && !validKb) {
          warnings.push(`Unmatched KB reference "${rawKb}" cleared during validation.`);
        }

        const rawSteps = Array.isArray(parsed.resolutionSteps)
          ? parsed.resolutionSteps
              .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
              .map((s) => s.trim().slice(0, 400))
              .slice(0, 8)
          : [];
        if (rawSteps.length === 0) {
          warnings.push("AI returned no diagnostic steps; supplied baseline verification step.");
          rawSteps.push("Validate service health telemetry and reproduce symptoms with affected requester.");
        }

        const incidentSummary =
          typeof parsed.incidentSummary === "string" && parsed.incidentSummary.trim().length > 0
            ? parsed.incidentSummary.trim().slice(0, 1200)
            : `${incident.id}: ${incident.title} (${suggestedCategory}, ${recommendedPriority}).`;
        const probableCause =
          typeof parsed.probableCause === "string" && parsed.probableCause.trim().length > 0
            ? parsed.probableCause.trim().slice(0, 1000)
            : "Pending log correlation and telemetry inspection.";
        const resolutionSummary =
          typeof parsed.resolutionSummary === "string" && parsed.resolutionSummary.trim().length > 0
            ? parsed.resolutionSummary.trim().slice(0, 1200)
            : `Investigated ${incident.id} (${suggestedCategory}); verified remediation steps and confirmed service stability prior to closure.`;
        const draftReply =
          typeof parsed.draftReply === "string" && parsed.draftReply.trim().length > 0
            ? parsed.draftReply.trim().slice(0, 1200)
            : `We are actively investigating ${incident.id} ("${incident.title}") and will share the next status update shortly.`;

        const confidenceRaw = Number(parsed.confidenceScore);
        const confidenceScore = Number.isFinite(confidenceRaw)
          ? Math.max(10, Math.min(100, Math.round(confidenceRaw)))
          : 85;

        const triage: AiTriageResult = {
          suggestedCategory,
          classificationRationale:
            typeof parsed.classificationRationale === "string" && parsed.classificationRationale.trim().length > 0
              ? parsed.classificationRationale.trim().slice(0, 500)
              : `Categorized under ${suggestedCategory} based on affected service and symptoms.`,
          suggestedDepartmentId: validDept?.id ?? null,
          recommendedPriority,
          recommendedImpact,
          recommendedUrgency,
          priorityRationale:
            typeof parsed.priorityRationale === "string" && parsed.priorityRationale.trim().length > 0
              ? parsed.priorityRationale.trim().slice(0, 500)
              : `Recommended ${recommendedPriority} (${recommendedImpact} impact / ${recommendedUrgency} urgency).`,
          incidentSummary,
          probableCause,
          resolutionSteps: rawSteps,
          matchedKbId: validKb?.id ?? null,
          resolutionSummary,
          draftReply,
          confidenceScore,
          validated: warnings.length === 0,
          validationWarnings: warnings,
          source: "gemini",
        };

        await recordAudit(
          req.authUser!,
          "AI_TRIAGE_SUGGESTED",
          "Incident",
          incident.id,
          `Pending agent approval (${suggestedCategory}, ${recommendedPriority})`,
          req.ip
        );
        return res.json({ triage });
      } catch (err) {
        return handleGeminiError(res, err);
      }
    });

    app.use("/api/v1", v1);
  }

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `SmartIT gateway listening on http://0.0.0.0:${PORT} (${
        SPRING_BOOT_URL ? `proxying /api/v1 -> ${SPRING_BOOT_URL}` : "PostgreSQL + Express /api/v1 active"
      })`
    );
  });
}

startServer();
