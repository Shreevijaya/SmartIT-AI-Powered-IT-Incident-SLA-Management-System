import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Bot, Clock, FileDown } from "lucide-react";
import { useSmartIT } from "../context/SmartITContext";
import {
  ComplianceDonut,
  DualTrendChart,
  HorizontalBarList,
  TrendPoint,
} from "../components/ui/Charts";
import { PriorityText, SLAStateText, StatusText } from "../components/ui/StatusIndicator";
import {
  downloadFile,
  escapeCsvCell,
  evaluateIncidentSLA,
  formatDurationMins,
  formatRelativeTime,
} from "../utils/formatters";
import { Avatar } from "../components/ui/Avatar";
import { apiClient } from "../services/api";

export function DashboardPage() {
  const { incidents, slaPolicies, departments, users, navigate, showToast } = useSmartIT();
  const [range, setRange] = useState<"7d" | "14d" | "30d">("14d");
  const [trendData, setTrendData] = useState<TrendPoint[]>([]);

  useEffect(() => {
    let active = true;
    const days = range === "7d" ? 7 : range === "14d" ? 10 : 14;
    apiClient
      .getReportsSummary({ days })
      .then((res) => {
        if (active) setTrendData(res.dailyTrend);
      })
      .catch(() => {
        if (active) setTrendData([]);
      });
    return () => {
      active = false;
    };
  }, [range, incidents.length]);

  const stats = useMemo(() => {
    const open = incidents.filter((i) => i.status !== "Resolved" && i.status !== "Closed");
    const critical = open.filter((i) => i.priority === "P1");
    const evaluations = incidents.map((i) => ({
      inc: i,
      sla: evaluateIncidentSLA(i, slaPolicies),
    }));
    const breached = evaluations.filter((e) => e.sla.state === "Breached").length;
    const atRisk = evaluations.filter((e) => e.sla.state === "At Risk").length;
    const slaCompliantPct =
      incidents.length === 0
        ? 100
        : Math.round(((incidents.length - breached) / incidents.length) * 100);

    const resolvedList = incidents.filter((i) => i.resolvedAt);
    const avgResolveMins =
      resolvedList.length === 0
        ? 0
        : Math.round(
            resolvedList.reduce((acc, i) => {
              const diff =
                new Date(i.resolvedAt!).getTime() - new Date(i.createdAt).getTime();
              return acc + Math.max(15, diff / 60_000);
            }, 0) / resolvedList.length
          );

    return {
      openCount: open.length,
      criticalCount: critical.length,
      slaCompliantPct,
      breached,
      atRisk,
      avgResolveMins,
      evaluations,
    };
  }, [incidents, slaPolicies]);

  const departmentBars = useMemo(() => {
    return departments.map((dept) => {
      const count = incidents.filter((i) => i.departmentId === dept.id).length;
      const openCount = incidents.filter(
        (i) => i.departmentId === dept.id && i.status !== "Resolved" && i.status !== "Closed"
      ).length;
      return {
        label: dept.name,
        value: count,
        secondaryLabel: `${openCount} open`,
        tone: openCount >= 3 ? ("amber" as const) : ("blue" as const),
      };
    });
  }, [departments, incidents]);

  const priorityQueue = useMemo(() => {
    const rank = { P1: 0, P2: 1, P3: 2, P4: 3 };
    return incidents
      .filter((i) => i.status !== "Closed")
      .sort((a, b) => rank[a.priority] - rank[b.priority])
      .slice(0, 6);
  }, [incidents]);

  const handleExportSnapshot = () => {
    const header = ["ID", "Title", "Priority", "Status", "Department", "Updated"];
    const rows = incidents.map((i) => {
      const dept = departments.find((d) => d.id === i.departmentId)?.name ?? "";
      return [i.id, i.title, i.priority, i.status, dept, i.updatedAt].map(escapeCsvCell).join(",");
    });
    downloadFile(
      "smartit-operations-snapshot.csv",
      [header.join(","), ...rows].join("\n"),
      "text/csv;charset=utf-8"
    );
    showToast("Exported operations snapshot CSV");
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Service Operations Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Live queue throughput, SLA adherence, and active escalation posture across support groups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900">
            {(["7d", "14d", "30d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  range === r
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                {r === "7d" ? "7 Days" : r === "14d" ? "14 Days" : "30 Days"}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportSnapshot}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => navigate("ai-assistant")}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-950 whitespace-nowrap"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>Ask AI Copilot</span>
          </button>
        </div>
      </div>

      {/* Unified 4-KPI Strip (single container with hairline dividers, no cards-within-cards) */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => navigate("incidents", { preset: { status: "In Progress" } })}
          className="p-5 text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Open Incidents</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {stats.openCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {incidents.length} total tickets in ledger
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate("incidents", { preset: { priority: "P1" } })}
          className="p-5 text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Critical P1 Active</p>
          <p
            className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${
              stats.criticalCount > 0
                ? "text-red-600 dark:text-red-400"
                : "text-slate-900 dark:text-slate-100"
            }`}
          >
            {stats.criticalCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            15m response target enforced
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate("sla")}
          className="p-5 text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">SLA Compliance Rate</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {stats.slaCompliantPct}%
          </p>
          <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">
            {stats.breached} breached · {stats.atRisk} approaching threshold
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate("reports")}
          className="p-5 text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Mean Time to Resolve</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatDurationMins(stats.avgResolveMins)}
          </p>
          <p className="mt-1.5 text-xs text-emerald-700 dark:text-emerald-400">
            Calculated from resolved tickets
          </p>
        </button>
      </section>

      {/* Main Analytics Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Incident Intake vs. Resolution Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily ticket arrival compared against closed/resolved throughput
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("reports")}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 whitespace-nowrap"
            >
              <span>Full Analytics</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <DualTrendChart data={trendData} />
        </div>

        <div className="flex flex-col justify-between gap-6 rounded-lg border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              SLA Posture & Department Load
            </h2>
            <div className="mt-4">
              <ComplianceDonut
                percentage={stats.slaCompliantPct}
                label="Within SLA Targets"
                sublabel={`${incidents.length - stats.breached} of ${incidents.length} tickets compliant across active policies.`}
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="mb-3 text-xs font-medium text-slate-500 dark:text-slate-400">
              Tickets by Support Group
            </p>
            <HorizontalBarList items={departmentBars} />
          </div>
        </div>
      </div>

      {/* Priority Queue Table */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Priority Incident Queue
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any row to open full incident workspace, SLA controls, and AI triage
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("incidents")}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 whitespace-nowrap"
          >
            <span>View All Incidents</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-4 py-2.5 font-medium">ID</th>
                <th className="px-4 py-2.5 font-medium">Summary</th>
                <th className="px-4 py-2.5 font-medium">Priority</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Assignee</th>
                <th className="px-4 py-2.5 font-medium">SLA Target</th>
                <th className="px-4 py-2.5 text-right font-medium">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {priorityQueue.map((inc) => {
                const assignee = users.find((u) => u.id === inc.assigneeId);
                const dept = departments.find((d) => d.id === inc.departmentId);
                const slaEval = evaluateIncidentSLA(inc, slaPolicies);
                return (
                  <tr
                    key={inc.id}
                    onClick={() => navigate("incident-details", { incidentId: inc.id })}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                      {inc.id}
                    </td>
                    <td className="max-w-md px-4 py-3">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {inc.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {inc.category} · {dept?.name ?? "Unassigned Group"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <PriorityText priority={inc.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={inc.status} />
                    </td>
                    <td className="px-4 py-3">
                      {assignee ? (
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <Avatar name={assignee.name} src={assignee.avatarUrl} size="sm" />
                          <span className="text-slate-700 dark:text-slate-200">{assignee.name}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <SLAStateText evaluation={slaEval} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formatRelativeTime(inc.updatedAt)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
