import { Incident, SLAPolicy } from "../types/itsm";

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatRelativeTime(iso: string, nowMs = Date.now()): string {
  const diffMs = nowMs - new Date(iso).getTime();
  const absMins = Math.round(Math.abs(diffMs) / 60000);
  if (absMins < 1) return "just now";
  if (absMins < 60) return diffMs >= 0 ? `${absMins}m ago` : `in ${absMins}m`;
  const hrs = Math.round(absMins / 60);
  if (hrs < 24) return diffMs >= 0 ? `${hrs}h ago` : `in ${hrs}h`;
  const days = Math.round(hrs / 24);
  return diffMs >= 0 ? `${days}d ago` : `in ${days}d`;
}

export function formatDurationMins(mins: number): string {
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs < 24) return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remH = hrs % 24;
  return remH > 0 ? `${days}d ${remH}h` : `${days}d`;
}

export interface SLAEvaluation {
  state: "Met" | "On Track" | "At Risk" | "Breached" | "Paused";
  remainingLabel: string;
  progressPct: number;
  remainingMs: number;
}

export function evaluateIncidentSLA(
  incident: Incident,
  policies: SLAPolicy[],
  nowMs = Date.now()
): SLAEvaluation {
  if (incident.status === "Resolved" || incident.status === "Closed") {
    const endMs = new Date(incident.resolvedAt ?? incident.updatedAt).getTime();
    const dueMs = new Date(incident.resolutionDueAt).getTime();
    if (Number.isNaN(endMs) || Number.isNaN(dueMs)) {
      return {
        state: "Met",
        remainingLabel: "Met within SLA",
        progressPct: 100,
        remainingMs: 0,
      };
    }
    const met = endMs <= dueMs;
    return {
      state: met ? "Met" : "Breached",
      remainingLabel: met ? "Met within SLA" : "Resolved late",
      progressPct: 100,
      remainingMs: dueMs - endMs,
    };
  }

  if (incident.slaPaused) {
    return {
      state: "Paused",
      remainingLabel: incident.slaPausedReason ? `Paused · ${incident.slaPausedReason}` : "SLA Paused",
      progressPct: 50,
      remainingMs: 0,
    };
  }

  const createdMs = new Date(incident.createdAt).getTime();
  const dueMs = new Date(incident.resolutionDueAt).getTime();
  if (Number.isNaN(createdMs) || Number.isNaN(dueMs)) {
    return {
      state: "On Track",
      remainingLabel: "Schedule pending",
      progressPct: 0,
      remainingMs: 0,
    };
  }
  const totalMs = Math.max(1, dueMs - createdMs);
  const elapsedMs = Math.max(0, nowMs - createdMs);
  const remainingMs = dueMs - nowMs;
  const progressPct = Math.min(100, Math.max(0, Math.round((elapsedMs / totalMs) * 100)));

  const policy = policies.find((p) => p.priority === incident.priority && p.active);
  const warnThreshold = policy?.escalationThresholdPct ?? 75;

  if (remainingMs <= 0) {
    const overdueMins = Math.max(1, Math.round(Math.abs(remainingMs) / 60000));
    return {
      state: "Breached",
      remainingLabel: `Overdue ${formatDurationMins(overdueMins)}`,
      progressPct: 100,
      remainingMs,
    };
  }

  const remMins = Math.max(1, Math.round(remainingMs / 60000));
  if (progressPct >= warnThreshold) {
    return {
      state: "At Risk",
      remainingLabel: `${formatDurationMins(remMins)} left`,
      progressPct,
      remainingMs,
    };
  }

  return {
    state: "On Track",
    remainingLabel: `${formatDurationMins(remMins)} left`,
    progressPct,
    remainingMs,
  };
}

export function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (safe.includes(",") || safe.includes('"') || safe.includes("\n") || safe.includes("\r")) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
