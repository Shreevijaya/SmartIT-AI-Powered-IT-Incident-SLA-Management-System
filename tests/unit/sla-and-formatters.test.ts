import test from "node:test";
import assert from "node:assert/strict";
import {
  escapeCsvCell,
  evaluateIncidentSLA,
  formatDateTime,
  formatDurationMins,
  formatRelativeTime,
  formatShortDate,
} from "../../src/utils/formatters.ts";
import type { Incident, SLAPolicy } from "../../src/types/itsm.ts";

const POLICIES: SLAPolicy[] = [
  {
    id: "sla-p1",
    name: "Critical P1",
    priority: "P1",
    responseTargetMins: 15,
    resolutionTargetMins: 240,
    businessHoursOnly: false,
    escalationThresholdPct: 75,
    escalateToRole: "Manager",
    active: true,
    description: "P1 SLA",
  },
  {
    id: "sla-p3",
    name: "Standard P3",
    priority: "P3",
    responseTargetMins: 120,
    resolutionTargetMins: 1440,
    businessHoursOnly: true,
    escalationThresholdPct: 80,
    escalateToRole: "Engineer",
    active: true,
    description: "P3 SLA",
  },
];

function makeIncident(overrides: Partial<Incident> = {}): Incident {
  const base = Date.UTC(2026, 0, 10, 10, 0, 0);
  return {
    id: "INC-9001",
    title: "Test incident",
    description: "Detailed incident description for testing SLA math.",
    status: "In Progress",
    priority: "P1",
    impact: "High",
    urgency: "High",
    category: "Network & VPN",
    departmentId: "dept-net",
    requesterId: "usr-owen",
    assigneeId: "usr-david",
    createdAt: new Date(base).toISOString(),
    updatedAt: new Date(base + 10 * 60_000).toISOString(),
    responseDueAt: new Date(base + 15 * 60_000).toISOString(),
    resolutionDueAt: new Date(base + 240 * 60_000).toISOString(),
    slaPaused: false,
    affectedService: "Corporate VPN",
    comments: [],
    activityLog: [],
    ...overrides,
  };
}

test("evaluateIncidentSLA returns On Track before escalation threshold", () => {
  const inc = makeIncident();
  const createdMs = new Date(inc.createdAt).getTime();
  // 60m elapsed of 240m = 25% (< 75% threshold)
  const evalRes = evaluateIncidentSLA(inc, POLICIES, createdMs + 60 * 60_000);
  assert.equal(evalRes.state, "On Track");
  assert.equal(evalRes.progressPct, 25);
  assert.equal(evalRes.remainingLabel, "3h left");
});

test("evaluateIncidentSLA returns At Risk at or above policy escalation threshold", () => {
  const inc = makeIncident();
  const createdMs = new Date(inc.createdAt).getTime();
  // 195m elapsed of 240m = 81% (>= 75% threshold)
  const evalRes = evaluateIncidentSLA(inc, POLICIES, createdMs + 195 * 60_000);
  assert.equal(evalRes.state, "At Risk");
  assert.equal(evalRes.progressPct, 81);
  assert.equal(evalRes.remainingLabel, "45m left");
});

test("evaluateIncidentSLA returns Breached when overdue", () => {
  const inc = makeIncident();
  const createdMs = new Date(inc.createdAt).getTime();
  // 265m elapsed -> 25m overdue
  const evalRes = evaluateIncidentSLA(inc, POLICIES, createdMs + 265 * 60_000);
  assert.equal(evalRes.state, "Breached");
  assert.equal(evalRes.progressPct, 100);
  assert.equal(evalRes.remainingLabel, "Overdue 25m");
  assert.ok(evalRes.remainingMs < 0);
});

test("evaluateIncidentSLA respects slaPaused state", () => {
  const inc = makeIncident({ slaPaused: true, slaPausedReason: "Awaiting vendor" });
  const evalRes = evaluateIncidentSLA(inc, POLICIES, Date.now());
  assert.equal(evalRes.state, "Paused");
  assert.match(evalRes.remainingLabel, /Awaiting vendor/);
});

test("evaluateIncidentSLA evaluates Resolved incidents as Met or Breached accurately", () => {
  const base = Date.UTC(2026, 0, 10, 10, 0, 0);
  const metInc = makeIncident({
    status: "Resolved",
    resolvedAt: new Date(base + 180 * 60_000).toISOString(),
  });
  const lateInc = makeIncident({
    status: "Closed",
    resolvedAt: new Date(base + 300 * 60_000).toISOString(),
  });

  assert.equal(evaluateIncidentSLA(metInc, POLICIES).state, "Met");
  assert.equal(evaluateIncidentSLA(metInc, POLICIES).remainingLabel, "Met within SLA");
  assert.equal(evaluateIncidentSLA(lateInc, POLICIES).state, "Breached");
  assert.equal(evaluateIncidentSLA(lateInc, POLICIES).remainingLabel, "Resolved late");
});

test("evaluateIncidentSLA handles malformed timestamps gracefully without NaN", () => {
  const badInc = makeIncident({ createdAt: "invalid-date", resolutionDueAt: "also-invalid" });
  const res = evaluateIncidentSLA(badInc, POLICIES);
  assert.equal(Number.isNaN(res.progressPct), false);
  assert.equal(res.state, "On Track");
});

test("escapeCsvCell neutralizes CSV formula injection and quotes special chars", () => {
  assert.equal(escapeCsvCell("=cmd|' /C calc'!A0"), "'=cmd|' /C calc'!A0");
  assert.equal(escapeCsvCell("+SUM(A1:A2)"), "'+SUM(A1:A2)");
  assert.equal(escapeCsvCell("-1+1"), "'-1+1");
  assert.equal(escapeCsvCell("@HYPERLINK"), "'@HYPERLINK");
  assert.equal(escapeCsvCell('VPN "edge-gw", West'), '"VPN ""edge-gw"", West"');
  assert.equal(escapeCsvCell("Normal Title"), "Normal Title");
});

test("duration and date formatters output expected human-readable strings", () => {
  assert.equal(formatDurationMins(45), "45m");
  assert.equal(formatDurationMins(90), "1h 30m");
  assert.equal(formatDurationMins(1500), "1d 1h");
  const now = Date.UTC(2026, 0, 10, 12, 0, 0);
  assert.equal(formatRelativeTime(new Date(now - 10 * 60_000).toISOString(), now), "10m ago");
  assert.equal(formatRelativeTime(new Date(now + 2 * 3_600_000).toISOString(), now), "in 2h");
  assert.equal(formatDateTime("bad"), "—");
  assert.equal(formatShortDate("bad"), "—");
});
