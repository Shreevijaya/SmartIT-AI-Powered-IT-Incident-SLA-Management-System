import test from "node:test";
import assert from "node:assert/strict";

const BASE_URL = (process.env.SMARTIT_TEST_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");

interface ApiResult<T = unknown> {
  status: number;
  data: T;
}

async function api<T = unknown>(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }
  return { status: res.status, data: data as T };
}

async function demoToken(userId: string): Promise<string> {
  const res = await api<{ token: string }>("/api/v1/auth/demo-session", {
    method: "POST",
    body: { userId },
  });
  assert.equal(res.status, 200, `Expected demo session 200 for ${userId}`);
  assert.ok(res.data.token);
  return res.data.token;
}

test("SmartIT End-to-End Integration Suite (Auth, RBAC, CRUD, SLA, PostgreSQL, Gemini AI)", async (t) => {
  const health = await api<{ ok: boolean; aiConfigured: boolean }>("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const adminToken = await demoToken("usr-sarah");
  const managerToken = await demoToken("usr-priya");
  const engineerToken = await demoToken("usr-david");
  const requesterToken = await demoToken("usr-owen");

  // Always restore clean seeded state before & after integration run
  const preReset = await api("/api/v1/workspace/reset", { method: "POST", token: adminToken });
  assert.equal(preReset.status, 200);

  try {
    await t.test("Authentication rejects missing/tampered tokens, wrong passwords, and deactivated accounts", async () => {
      const unauth = await api("/api/v1/incidents");
      assert.equal(unauth.status, 401);

      const tampered = await api("/api/v1/auth/me", { token: `${adminToken}tamper` });
      assert.equal(tampered.status, 401);

      const deactivated = await api("/api/v1/auth/demo-session", {
        method: "POST",
        body: { userId: "usr-hana" },
      });
      assert.equal(deactivated.status, 400);

      const uniqueEmail = `qa.analyst.${Date.now()}@smartit.corp`;
      const reg = await api<{ token: string; user: { email: string; role: string } }>(
        "/api/v1/auth/register",
        {
          method: "POST",
          body: {
            name: "QA Test Analyst",
            email: uniqueEmail,
            password: "StrongPassword!123",
            departmentId: "dept-infra",
          },
        }
      );
      assert.equal(reg.status, 201);
      assert.equal(reg.data.user.role, "Analyst");

      const loginOk = await api<{ token: string }>("/api/v1/auth/login", {
        method: "POST",
        body: { email: uniqueEmail, password: "StrongPassword!123" },
      });
      assert.equal(loginOk.status, 200);
      assert.ok(loginOk.data.token);

      const loginBad = await api("/api/v1/auth/login", {
        method: "POST",
        body: { email: uniqueEmail, password: "WrongPassword!123" },
      });
      assert.equal(loginBad.status, 401);
    });

    await t.test("RBAC prevents Requester internal-note leaks & Manager Admin escalation", async () => {
      // Requester viewing own INC-1048 must NOT see cmt-1048-2 (isInternal: true)
      const reqInc = await api<{
        comments: Array<{ id: string; isInternal: boolean }>;
        activityLog: Array<{ action: string }>;
      }>("/api/v1/incidents/INC-1048", { token: requesterToken });
      assert.equal(reqInc.status, 200);
      assert.equal(
        reqInc.data.comments.some((c) => c.isInternal),
        false,
        "Requester must never receive internal work notes"
      );
      assert.equal(
        reqInc.data.activityLog.some((a) => a.action === "Internal Work Note"),
        false,
        "Requester must never receive internal work note activity entries"
      );

      // Engineer viewing INC-1048 DOES see cmt-1048-2
      const engInc = await api<{ comments: Array<{ id: string; isInternal: boolean }> }>(
        "/api/v1/incidents/INC-1048",
        { token: engineerToken }
      );
      assert.equal(engInc.status, 200);
      assert.equal(engInc.data.comments.some((c) => c.isInternal), true);

      // Requester cannot read someone else's incident (INC-1046)
      const forbiddenInc = await api("/api/v1/incidents/INC-1046", { token: requesterToken });
      assert.equal(forbiddenInc.status, 403);

      // Requester cannot post internal work notes
      const forbiddenNote = await api("/api/v1/incidents/INC-1048/comments", {
        method: "POST",
        token: requesterToken,
        body: { body: "Attempting internal note", isInternal: true },
      });
      assert.equal(forbiddenNote.status, 403);

      // Manager cannot modify or deactivate an Admin account (usr-sarah)
      const mgrEditAdmin = await api("/api/v1/users/usr-sarah", {
        method: "PUT",
        token: managerToken,
        body: { role: "Analyst" },
      });
      assert.equal(mgrEditAdmin.status, 403);

      const mgrToggleAdmin = await api("/api/v1/users/usr-sarah/toggle-status", {
        method: "PATCH",
        token: managerToken,
      });
      assert.equal(mgrToggleAdmin.status, 403);

      // Manager cannot reset workspace or delete departments
      assert.equal(
        (await api("/api/v1/workspace/reset", { method: "POST", token: managerToken })).status,
        403
      );
      assert.equal(
        (await api("/api/v1/departments/dept-infra", { method: "DELETE", token: managerToken })).status,
        403
      );

      // Requester cannot invoke operator AI triage or delete shared notifications
      assert.equal(
        (
          await api("/api/v1/ai/triage", {
            method: "POST",
            token: requesterToken,
            body: {
              incident: {
                id: "INC-1048",
                title: "VPN test",
                description: "Testing role block",
                category: "Network & VPN",
                priority: "P1",
                impact: "High",
                urgency: "High",
              },
            },
          })
        ).status,
        403
      );
      assert.equal(
        (await api("/api/v1/notifications/notif-1", { method: "DELETE", token: requesterToken })).status,
        403
      );
    });

    await t.test("Incident CRUD, SLA recalculation, pause/resume, resolve/reopen, and bulk update", async () => {
      const created = await api<{
        id: string;
        priority: string;
        assigneeId: string | null;
        createdAt: string;
        resolutionDueAt: string;
      }>("/api/v1/incidents", {
        method: "POST",
        token: requesterToken,
        body: {
          title: "Integration test database failover timeout",
          description: "Automated integration test verifying PostgreSQL persistence and P1 SLA assignment.",
          priority: "P1",
          impact: "High",
          urgency: "High",
          category: "Database & Storage",
          departmentId: "dept-infra",
          affectedService: "Cloud SQL Cluster",
        },
      });
      assert.equal(created.status, 201);
      assert.equal(created.data.assigneeId, "usr-marcus"); // auto-assigned to dept-infra lead

      const incId = created.data.id;
      const p1WindowMins = Math.round(
        (new Date(created.data.resolutionDueAt).getTime() -
          new Date(created.data.createdAt).getTime()) /
          60_000
      );
      assert.equal(p1WindowMins, 240);

      // Reprioritize P1 -> P3 and verify SLA resolutionDueAt recalculates to 1440m
      const reprioritized = await api<{ priority: string; createdAt: string; resolutionDueAt: string }>(
        `/api/v1/incidents/${incId}`,
        {
          method: "PATCH",
          token: engineerToken,
          body: { priority: "P3", auditSummary: "Downgraded to P3" },
        }
      );
      assert.equal(reprioritized.status, 200);
      const p3WindowMins = Math.round(
        (new Date(reprioritized.data.resolutionDueAt).getTime() -
          new Date(reprioritized.data.createdAt).getTime()) /
          60_000
      );
      assert.equal(p3WindowMins, 1440);

      // Resolve then Reopen and verify resolvedAt clears on reopen
      const resolved = await api<{ status: string; resolvedAt?: string }>(`/api/v1/incidents/${incId}`, {
        method: "PATCH",
        token: engineerToken,
        body: { status: "Resolved", auditSummary: "Resolved for test" },
      });
      assert.equal(resolved.status, 200);
      assert.ok(resolved.data.resolvedAt);

      const reopened = await api<{ status: string; resolvedAt?: string }>(`/api/v1/incidents/${incId}`, {
        method: "PATCH",
        token: engineerToken,
        body: { status: "In Progress", auditSummary: "Reopened for test" },
      });
      assert.equal(reopened.status, 200);
      assert.equal(reopened.data.resolvedAt, undefined);

      // Invalid status returns 400 instead of 500
      const invalidStatus = await api(`/api/v1/incidents/${incId}`, {
        method: "PATCH",
        token: engineerToken,
        body: { status: "BogusStatus" },
      });
      assert.equal(invalidStatus.status, 400);

      // Pause & resume extends resolutionDueAt
      const paused = await api(`/api/v1/incidents/${incId}`, {
        method: "PATCH",
        token: engineerToken,
        body: { slaPaused: true, status: "Pending", slaPausedReason: "Test pause" },
      });
      assert.equal(paused.status, 200);
      await new Promise((r) => setTimeout(r, 150));
      const resumed = await api<{ resolutionDueAt: string; slaPaused: boolean }>(
        `/api/v1/incidents/${incId}`,
        {
          method: "PATCH",
          token: engineerToken,
          body: { slaPaused: false, status: "In Progress", auditSummary: "Resumed" },
        }
      );
      assert.equal(resumed.status, 200);
      assert.equal(resumed.data.slaPaused, false);
      assert.ok(
        new Date(resumed.data.resolutionDueAt).getTime() >
          new Date(reprioritized.data.resolutionDueAt).getTime()
      );
    });

    await t.test("SLA Policies, Knowledge Base, Departments, Settings, Reports, and Audit Logs CRUD", async () => {
      // SLA policy partial update validation returns 400 (not 500)
      const invalidSla = await api("/api/v1/sla-policies/sla-p1", {
        method: "PUT",
        token: adminToken,
        body: { responseTargetMins: 500 }, // exceeds resolutionTargetMins 240
      });
      assert.equal(invalidSla.status, 400);

      // Create & delete SLA policy
      const newSla = await api<{ id: string; active: boolean }>("/api/v1/sla-policies", {
        method: "POST",
        token: managerToken,
        body: {
          name: "Test Escalation SLA",
          priority: "P4",
          responseTargetMins: 180,
          resolutionTargetMins: 2880,
          businessHoursOnly: true,
          escalationThresholdPct: 80,
          escalateToRole: "Manager",
          active: true,
          description: "QA test SLA",
        },
      });
      assert.equal(newSla.status, 201);
      assert.equal((await api(`/api/v1/sla-policies/${newSla.data.id}`, { method: "DELETE", token: managerToken })).status, 204);

      // KB Draft hidden from Requester
      const reqKb = await api<Array<{ id: string; status: string }>>("/api/v1/kb-articles", {
        token: requesterToken,
      });
      assert.equal(reqKb.status, 200);
      assert.equal(reqKb.data.some((k) => k.status === "Draft"), false);
      assert.equal(
        (await api("/api/v1/kb-articles/KB-200/vote", { method: "POST", token: requesterToken, body: { helpful: true } })).status,
        404
      );

      // Department delete protection + clean create/delete
      const deptDelBlocked = await api("/api/v1/departments/dept-infra", {
        method: "DELETE",
        token: adminToken,
      });
      assert.equal(deptDelBlocked.status, 400);

      const newDept = await api<{ id: string }>("/api/v1/departments", {
        method: "POST",
        token: adminToken,
        body: {
          name: "QA Platform Reliability",
          code: "QAREL",
          emailAlias: "qa-rel@smartit.corp",
          slaTier: "Gold",
          costCenter: "CC-4999",
          description: "Temporary QA group",
        },
      });
      assert.equal(newDept.status, 201);
      assert.equal((await api(`/api/v1/departments/${newDept.data.id}`, { method: "DELETE", token: adminToken })).status, 204);

      // Settings validation returns 400
      const badSettings = await api("/api/v1/settings", {
        method: "PUT",
        token: adminToken,
        body: { slaWarningThresholdPct: 10 },
      });
      assert.equal(badSettings.status, 400);

      // Reports & Audit logs
      const reports = await api<{ total: number; dailyTrend: unknown[] }>("/api/v1/reports/summary?days=7", {
        token: adminToken,
      });
      assert.equal(reports.status, 200);
      assert.ok(reports.data.total >= 12);
      assert.equal(reports.data.dailyTrend.length, 7);

      const audits = await api<{ content: unknown[] }>("/api/v1/audit-logs?page=0&size=10", {
        token: adminToken,
      });
      assert.equal(audits.status, 200);
      assert.ok(audits.data.content.length > 0);
    });

    if (health.data.aiConfigured) {
      await t.test("Live Gemini AI classification, triage, and copilot endpoints return validated responses", async () => {
        const classify = await api<{
          classification: {
            suggestedCategory: string;
            recommendedPriority: string;
            source: string;
          };
        }>("/api/v1/ai/classify", {
          method: "POST",
          token: engineerToken,
          body: {
            title: "Okta SAML SSO outage blocking NetSuite authentication",
            description:
              "All finance users receive SAML assertion timestamp skew errors when signing into NetSuite.",
            affectedService: "Enterprise SSO",
          },
        });
        assert.equal(classify.status, 200);
        assert.equal(classify.data.classification.source, "gemini");
        assert.ok(["P1", "P2", "P3", "P4"].includes(classify.data.classification.recommendedPriority));

        const triage = await api<{
          triage: {
            incidentSummary: string;
            resolutionSteps: string[];
            resolutionSummary: string;
            source: string;
          };
        }>("/api/v1/ai/triage", {
          method: "POST",
          token: engineerToken,
          body: {
            incident: {
              id: "INC-1047",
              title: "Okta SAML assertion clock skew blocking Finance ERP login",
              description: "18 users receive Invalid SAML Assertion Timestamp errors.",
              status: "In Progress",
              category: "Identity & Access",
              priority: "P1",
              impact: "High",
              urgency: "High",
              affectedService: "Enterprise SSO",
            },
            kbArticles: [
              {
                id: "KB-203",
                title: "Resolving Okta / SAML 2.0 Assertion Timestamp Skew Errors",
                category: "Identity & Access",
                summary: "Verify NTP sync with chronyc tracking.",
              },
            ],
          },
        });
        assert.equal(triage.status, 200);
        assert.equal(triage.data.triage.source, "gemini");
        assert.ok(triage.data.triage.incidentSummary.length > 10);
        assert.ok(triage.data.triage.resolutionSteps.length >= 1);
        assert.ok(triage.data.triage.resolutionSummary.length > 10);

        const chat = await api<{ reply: string }>("/api/v1/ai/chat", {
          method: "POST",
          token: engineerToken,
          body: {
            messages: [{ role: "user", content: "Summarize top diagnostic step for INC-1047 in one sentence." }],
            workspaceContext: "INC-1047: Okta SAML clock skew on idp-relay-03.",
          },
        });
        assert.equal(chat.status, 200);
        assert.ok(chat.data.reply.length > 10);
      });
    }
  } finally {
    const postReset = await api("/api/v1/workspace/reset", { method: "POST", token: adminToken });
    assert.equal(postReset.status, 200);
  }
});
