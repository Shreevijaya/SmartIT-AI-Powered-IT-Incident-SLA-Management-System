import { useEffect, useMemo, useState } from "react";
import { Download, FileJson } from "lucide-react";
import { useSmartIT } from "../context/SmartITContext";
import {
  ComplianceDonut,
  DualTrendChart,
  HorizontalBarList,
  TrendPoint,
} from "../components/ui/Charts";
import {
  downloadFile,
  escapeCsvCell,
  evaluateIncidentSLA,
  formatDurationMins,
} from "../utils/formatters";
import { apiClient } from "../services/api";

export function ReportsPage() {
  const { incidents, slaPolicies, departments, users, showToast } = useSmartIT();

  const [deptFilter, setDeptFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [dailyTrend, setDailyTrend] = useState<TrendPoint[]>([]);

  useEffect(() => {
    let active = true;
    apiClient
      .getReportsSummary({
        days: 28,
        departmentId: deptFilter,
        priority: priorityFilter,
      })
      .then((res) => {
        if (active) setDailyTrend(res.dailyTrend);
      })
      .catch(() => {
        if (active) setDailyTrend([]);
      });
    return () => {
      active = false;
    };
  }, [deptFilter, priorityFilter, incidents.length]);

  const filtered = useMemo(() => {
    return incidents.filter((inc) => {
      if (deptFilter !== "All" && inc.departmentId !== deptFilter) return false;
      if (priorityFilter !== "All" && inc.priority !== priorityFilter) return false;
      return true;
    });
  }, [incidents, deptFilter, priorityFilter]);

  const metrics = useMemo(() => {
    const total = filtered.length;
    const resolved = filtered.filter((i) => i.status === "Resolved" || i.status === "Closed");
    const breached = filtered.filter(
      (i) => evaluateIncidentSLA(i, slaPolicies).state === "Breached"
    ).length;
    const compliancePct = total === 0 ? 100 : Math.round(((total - breached) / total) * 100);
    const resolutionRatePct = total === 0 ? 0 : Math.round((resolved.length / total) * 100);

    const avgResolutionMins =
      resolved.length === 0
        ? 0
        : Math.round(
            resolved.reduce((acc, i) => {
              const ms =
                new Date(i.resolvedAt ?? i.updatedAt).getTime() -
                new Date(i.createdAt).getTime();
              return acc + Math.max(15, ms / 60_000);
            }, 0) / resolved.length
          );

    return {
      total,
      resolvedCount: resolved.length,
      breached,
      compliancePct,
      resolutionRatePct,
      avgResolutionMins,
    };
  }, [filtered, slaPolicies]);

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    filtered.forEach((i) => {
      counts.set(i.category, (counts.get(i.category) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, value]) => ({
        label,
        value,
        tone: "blue" as const,
      }));
  }, [filtered]);

  const priorityBreakdown = useMemo(() => {
    const priorities = ["P1", "P2", "P3", "P4"] as const;
    return priorities.map((p) => ({
      label: `${p} Priority`,
      value: filtered.filter((i) => i.priority === p).length,
      tone:
        p === "P1"
          ? ("red" as const)
          : p === "P2"
            ? ("amber" as const)
            : p === "P3"
              ? ("blue" as const)
              : ("slate" as const),
    }));
  }, [filtered]);

  const monthlyTrend = useMemo(() => {
    if (dailyTrend.length === 0) return [];
    const buckets: TrendPoint[] = [];
    const chunkSize = Math.max(1, Math.ceil(dailyTrend.length / 4));
    for (let i = 0; i < 4; i++) {
      const slice = dailyTrend.slice(i * chunkSize, (i + 1) * chunkSize);
      const startLabel = slice[0]?.label ?? `Wk ${i + 1}`;
      const created = slice.reduce((acc, d) => acc + d.created, 0);
      const resolved = slice.reduce((acc, d) => acc + d.resolved, 0);
      buckets.push({ label: slice.length > 0 ? `Wk ${i + 1} (${startLabel})` : `Wk ${i + 1}`, created, resolved });
    }
    return buckets;
  }, [dailyTrend]);

  const exportCsvReport = (reportType: "incidents" | "sla" | "departments") => {
    if (reportType === "incidents") {
      const header = ["ID", "Title", "Priority", "Status", "Category", "Department", "Assignee"];
      const rows = filtered.map((i) =>
        [
          i.id,
          i.title,
          i.priority,
          i.status,
          i.category,
          departments.find((d) => d.id === i.departmentId)?.name ?? "",
          users.find((u) => u.id === i.assigneeId)?.name ?? "Unassigned",
        ]
          .map(escapeCsvCell)
          .join(",")
      );
      downloadFile("smartit-incident-report.csv", [header.join(","), ...rows].join("\n"), "text/csv");
    } else if (reportType === "sla") {
      const header = ["ID", "Priority", "SLA State", "Remaining/Overdue", "Due At"];
      const rows = filtered.map((i) => {
        const s = evaluateIncidentSLA(i, slaPolicies);
        return [i.id, i.priority, s.state, s.remainingLabel, i.resolutionDueAt]
          .map(escapeCsvCell)
          .join(",");
      });
      downloadFile("smartit-sla-audit.csv", [header.join(","), ...rows].join("\n"), "text/csv");
    } else {
      const header = ["Department", "Code", "SLA Tier", "Total Tickets", "Open Tickets"];
      const rows = departments.map((d) => {
        const deptIncs = filtered.filter((i) => i.departmentId === d.id);
        const open = deptIncs.filter((i) => i.status !== "Resolved" && i.status !== "Closed").length;
        return [d.name, d.code, d.slaTier, deptIncs.length, open].map(escapeCsvCell).join(",");
      });
      downloadFile(
        "smartit-department-workload.csv",
        [header.join(","), ...rows].join("\n"),
        "text/csv"
      );
    }
    showToast("Downloaded CSV report");
  };

  const exportJsonReport = () => {
    downloadFile(
      "smartit-analytics-bundle.json",
      JSON.stringify({ generatedAt: new Date().toISOString(), metrics, incidents: filtered }, null, 2),
      "application/json"
    );
    showToast("Downloaded JSON analytics bundle");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Reports & Service Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Slice incident throughput, SLA adherence, and department capacity for executive audits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="All">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="All">All Priorities</option>
            <option value="P1">P1 Critical</option>
            <option value="P2">P2 High</option>
            <option value="P3">P3 Medium</option>
            <option value="P4">P4 Low</option>
          </select>

          <button
            type="button"
            onClick={exportJsonReport}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      {/* Report KPIs */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Filtered Volume</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.total}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Resolution Rate</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.resolutionRatePct}%
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Mean Resolution Time</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatDurationMins(metrics.avgResolutionMins)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">SLA Breaches</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-red-600 dark:text-red-400">
            {metrics.breached}
          </p>
        </div>
      </section>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Weekly Intake vs. Closure Velocity
          </h2>
          <DualTrendChart data={monthlyTrend} />
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-3 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            By Category
          </h2>
          {categoryBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500">No data in selected filter.</p>
          ) : (
            <HorizontalBarList items={categoryBreakdown} />
          )}
        </div>

        <div className="space-y-6 rounded-lg border border-slate-200 bg-white p-5 lg:col-span-3 dark:border-slate-800 dark:bg-slate-900">
          <ComplianceDonut
            percentage={metrics.compliancePct}
            label="Filtered SLA Adherence"
            sublabel={`${metrics.total - metrics.breached} compliant out of ${metrics.total} tickets.`}
          />
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="mb-3 text-xs font-semibold text-slate-700 dark:text-slate-300">
              Severity Distribution
            </h3>
            <HorizontalBarList items={priorityBreakdown} />
          </div>
        </div>
      </div>

      {/* Exportable Reports Table */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Operational Report Exports
          </h2>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {[
            {
              key: "incidents" as const,
              name: "Incident Ledger Summary Report",
              desc: "Complete filtered incident list with priority, status, assignee, and department.",
            },
            {
              key: "sla" as const,
              name: "SLA Compliance & Breach Audit",
              desc: "Detailed evaluation of response/resolution adherence and remaining SLA windows.",
            },
            {
              key: "departments" as const,
              name: "Department Workload & Tier Capacity",
              desc: "Open ticket backlog and SLA tier breakdown grouped by IT support department.",
            },
          ].map((rep) => (
            <div
              key={rep.key}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {rep.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{rep.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => exportCsvReport(rep.key)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download CSV</span>
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
