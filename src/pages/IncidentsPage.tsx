import { useEffect, useState } from "react";
import { ArrowUpDown, Download, Plus, Search, X } from "lucide-react";
import { useSmartIT } from "../context/SmartITContext";
import { Incident, IncidentPriority, IncidentStatus } from "../types/itsm";
import { PriorityText, SLAStateText, StatusText } from "../components/ui/StatusIndicator";
import { Avatar } from "../components/ui/Avatar";
import { Pagination } from "../components/ui/Pagination";
import { NewIncidentModal } from "../components/incidents/NewIncidentModal";
import { apiClient } from "../services/api";
import { canEditIncidents } from "../utils/permissions";
import {
  downloadFile,
  escapeCsvCell,
  evaluateIncidentSLA,
  formatDateTime,
} from "../utils/formatters";

type SortKey = "updatedAt" | "priority" | "id" | "resolutionDueAt";

export function IncidentsPage() {
  const {
    currentUser,
    incidents,
    slaPolicies,
    departments,
    users,
    settings,
    globalSearchQuery,
    setGlobalSearchQuery,
    incidentFilterPreset,
    navigate,
    bulkUpdateIncidents,
    showToast,
  } = useSmartIT();

  const allowEdit = canEditIncidents(currentUser?.role);

  const [statusFilter, setStatusFilter] = useState<IncidentStatus | "All">("All");
  const [priorityFilter, setPriorityFilter] = useState<IncidentPriority | "All">("All");
  const [departmentFilter, setDepartmentFilter] = useState<string>("All");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("All");
  const [sortBy, setSortBy] = useState<SortKey>("updatedAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAssignee, setBulkAssignee] = useState("");
  const [newModalOpen, setNewModalOpen] = useState(false);

  const [paged, setPaged] = useState<Incident[]>(() => incidents.slice(0, 10));
  const [totalElements, setTotalElements] = useState<number>(incidents.length);

  useEffect(() => {
    if (incidentFilterPreset) {
      if (incidentFilterPreset.status) setStatusFilter(incidentFilterPreset.status);
      if (incidentFilterPreset.priority) setPriorityFilter(incidentFilterPreset.priority);
      if (incidentFilterPreset.assigneeId) setAssigneeFilter(incidentFilterPreset.assigneeId);
      setPage(1);
    }
  }, [incidentFilterPreset]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      apiClient
        .listIncidents({
          search: globalSearchQuery.trim() || undefined,
          status: statusFilter,
          priority: priorityFilter,
          departmentId: departmentFilter,
          assigneeId: assigneeFilter,
          page: Math.max(0, page - 1),
          size: pageSize,
          sortBy,
          sortDir,
        })
        .then((res) => {
          if (!active) return;
          setPaged(res.content);
          setTotalElements(res.totalElements);
        })
        .catch(() => {
          // Keep current rows if transient error occurs
        });
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    incidents,
    statusFilter,
    priorityFilter,
    departmentFilter,
    assigneeFilter,
    globalSearchQuery,
    sortBy,
    sortDir,
    page,
    pageSize,
  ]);

  const totalPages = Math.max(1, Math.ceil(totalElements / pageSize));
  const safePage = Math.min(page, totalPages);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortDir(key === "priority" || key === "resolutionDueAt" ? "asc" : "desc");
    }
  };

  const toggleSelectAllPage = () => {
    const pageIds = paged.map((i) => i.id);
    const allSelected = pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const clearFilters = () => {
    setStatusFilter("All");
    setPriorityFilter("All");
    setDepartmentFilter("All");
    setAssigneeFilter("All");
    setGlobalSearchQuery("");
    setPage(1);
  };

  const handleExportCsv = async () => {
    const res = await apiClient
      .listIncidents({
        search: globalSearchQuery.trim() || undefined,
        status: statusFilter,
        priority: priorityFilter,
        departmentId: departmentFilter,
        assigneeId: assigneeFilter,
        page: 0,
        size: 200,
        sortBy,
        sortDir,
      })
      .catch(() => ({ content: paged }));
    const exportList = res.content;

    const header = [
      "ID",
      "Title",
      "Priority",
      "Status",
      "Category",
      "Department",
      "Assignee",
      "SLA State",
      "Created At",
      "Resolution Due",
    ];
    const rows = exportList.map((inc) => {
      const dept = departments.find((d) => d.id === inc.departmentId)?.name ?? "";
      const assignee = users.find((u) => u.id === inc.assigneeId)?.name ?? "Unassigned";
      const sla = evaluateIncidentSLA(inc, slaPolicies);
      return [
        inc.id,
        inc.title,
        inc.priority,
        inc.status,
        inc.category,
        dept,
        assignee,
        `${sla.state} (${sla.remainingLabel})`,
        inc.createdAt,
        inc.resolutionDueAt,
      ]
        .map(escapeCsvCell)
        .join(",");
    });
    downloadFile(
      "smartit-incidents-export.csv",
      [header.join(","), ...rows].join("\n"),
      "text/csv;charset=utf-8"
    );
    showToast(`Exported ${exportList.length} incidents to CSV`);
  };

  const agents = users.filter((u) => u.role !== "Requester" && u.status !== "Deactivated");
  const hasActiveFilters =
    statusFilter !== "All" ||
    priorityFilter !== "All" ||
    departmentFilter !== "All" ||
    assigneeFilter !== "All" ||
    globalSearchQuery.trim() !== "";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Incidents
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Search, filter, triage, and bulk-manage active and historical service incidents.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setNewModalOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Log Incident</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={globalSearchQuery}
              onChange={(e) => {
                setGlobalSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by ID, summary, category, or affected service..."
              className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as IncidentStatus | "All");
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="All">All Statuses</option>
            <option value="New">New</option>
            <option value="In Progress">In Progress</option>
            <option value="Pending">Pending</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value as IncidentPriority | "All");
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="All">All Priorities</option>
            <option value="P1">P1 Critical</option>
            <option value="P2">P2 High</option>
            <option value="P3">P3 Medium</option>
            <option value="P4">P4 Low</option>
          </select>

          <select
            aria-label="Filter by department"
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="All">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={(e) => {
              setAssigneeFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="All">All Assignees</option>
            <option value="UNASSIGNED">Unassigned</option>
            {agents.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <X className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Bulk Action Bar */}
        {allowEdit && selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
              {selectedIds.length} incident{selectedIds.length === 1 ? "" : "s"} selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={bulkAssignee}
                onChange={(e) => setBulkAssignee(e.target.value)}
                className="h-8 rounded border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Assign to agent...</option>
                {agents.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!bulkAssignee}
                onClick={() => {
                  const agentName = users.find((u) => u.id === bulkAssignee)?.name ?? "agent";
                  bulkUpdateIncidents(
                    selectedIds,
                    { assigneeId: bulkAssignee, status: "In Progress" },
                    `Bulk assigned to ${agentName}`
                  );
                  setSelectedIds([]);
                  setBulkAssignee("");
                }}
                className="h-8 rounded border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
              >
                Apply Assignment
              </button>
              <button
                type="button"
                onClick={() => {
                  bulkUpdateIncidents(selectedIds, { status: "Resolved" }, "Bulk marked Resolved");
                  setSelectedIds([]);
                }}
                className="h-8 rounded bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
              >
                Mark Resolved
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="h-8 px-2 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400"
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Data Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {paged.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No incidents match your current filters
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Adjust your search terms or reset filters to view all logged tickets.
            </p>
            <div className="mt-4 flex justify-center gap-3">
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Reset Filters
              </button>
              <button
                type="button"
                onClick={() => setNewModalOpen(true)}
                className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Log New Incident
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  {allowEdit && (
                    <th className="w-10 px-4 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Select all incidents on page"
                        checked={paged.length > 0 && paged.every((i) => selectedIds.includes(i.id))}
                        onChange={toggleSelectAllPage}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                      />
                    </th>
                  )}
                  <th className="px-3 py-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("id")}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200"
                    >
                      <span>ID</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-medium">Summary & Service</th>
                  <th className="px-3 py-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("priority")}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200"
                    >
                      <span>Priority</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Assignee</th>
                  <th className="px-3 py-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("resolutionDueAt")}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200"
                    >
                      <span>SLA Target</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("updatedAt")}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200"
                    >
                      <span>Updated</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {paged.map((inc) => {
                  const dept = departments.find((d) => d.id === inc.departmentId);
                  const assignee = users.find((u) => u.id === inc.assigneeId);
                  const slaEval = evaluateIncidentSLA(inc, slaPolicies);
                  const rowPad = settings.compactTables ? "py-2" : "py-3";
                  return (
                    <tr
                      key={inc.id}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      {allowEdit && (
                        <td className={`px-4 ${rowPad}`}>
                          <input
                            type="checkbox"
                            aria-label={`Select ${inc.id}`}
                            checked={selectedIds.includes(inc.id)}
                            onChange={() => toggleSelectRow(inc.id)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                          />
                        </td>
                      )}
                      <td className={`px-3 ${rowPad} font-mono font-semibold whitespace-nowrap`}>
                        <button
                          type="button"
                          onClick={() => navigate("incident-details", { incidentId: inc.id })}
                          className="text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {inc.id}
                        </button>
                      </td>
                      <td
                        onClick={() => navigate("incident-details", { incidentId: inc.id })}
                        className={`max-w-md cursor-pointer px-3 ${rowPad}`}
                      >
                        <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {inc.title}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {inc.affectedService} · {dept?.code ?? "IT"} · {inc.category}
                        </p>
                      </td>
                      <td className={`px-3 ${rowPad}`}>
                        <PriorityText priority={inc.priority} />
                      </td>
                      <td className={`px-3 ${rowPad}`}>
                        <StatusText status={inc.status} />
                      </td>
                      <td className={`px-3 ${rowPad}`}>
                        {assignee ? (
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            <Avatar name={assignee.name} src={assignee.avatarUrl} size="sm" />
                            <span className="text-slate-700 dark:text-slate-200">{assignee.name}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className={`px-3 ${rowPad}`}>
                        <SLAStateText evaluation={slaEval} />
                      </td>
                      <td
                        className={`px-4 ${rowPad} text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap`}
                      >
                        {formatDateTime(inc.updatedAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          totalItems={totalElements}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      </div>

      <NewIncidentModal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        onCreated={(id) => navigate("incident-details", { incidentId: id })}
      />
    </div>
  );
}
