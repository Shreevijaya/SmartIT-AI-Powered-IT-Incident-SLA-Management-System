import React, { useMemo, useState } from "react";
import { Edit2, Plus, Power, Trash2 } from "lucide-react";
import { useSmartIT } from "../context/SmartITContext";
import { IncidentPriority, SLAPolicy, UserRole } from "../types/itsm";
import { PriorityText, SLAStateText } from "../components/ui/StatusIndicator";
import { Modal } from "../components/ui/Modal";
import { evaluateIncidentSLA, formatDurationMins } from "../utils/formatters";
import { canManageSLA } from "../utils/permissions";

export function SLAManagementPage() {
  const {
    currentUser,
    slaPolicies,
    incidents,
    users,
    saveSLAPolicy,
    toggleSLAPolicy,
    deleteSLAPolicy,
    navigate,
  } = useSmartIT();

  const allowManageSla = canManageSLA(currentUser?.role);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SLAPolicy | null>(null);

  const [name, setName] = useState("");
  const [priority, setPriority] = useState<IncidentPriority>("P2");
  const [responseTargetMins, setResponseTargetMins] = useState(30);
  const [resolutionTargetMins, setResolutionTargetMins] = useState(480);
  const [businessHoursOnly, setBusinessHoursOnly] = useState(false);
  const [escalationThresholdPct, setEscalationThresholdPct] = useState(75);
  const [escalateToRole, setEscalateToRole] = useState<UserRole>("Manager");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const openCreateModal = () => {
    setEditing(null);
    setName("");
    setPriority("P2");
    setResponseTargetMins(30);
    setResolutionTargetMins(480);
    setBusinessHoursOnly(false);
    setEscalationThresholdPct(80);
    setEscalateToRole("Manager");
    setDescription("");
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (policy: SLAPolicy) => {
    setEditing(policy);
    setName(policy.name);
    setPriority(policy.priority);
    setResponseTargetMins(policy.responseTargetMins);
    setResolutionTargetMins(policy.resolutionTargetMins);
    setBusinessHoursOnly(policy.businessHoursOnly);
    setEscalationThresholdPct(policy.escalationThresholdPct);
    setEscalateToRole(policy.escalateToRole);
    setDescription(policy.description);
    setErrors({});
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 4) nextErrors.name = "Policy name must be at least 4 characters.";
    if (responseTargetMins < 5) nextErrors.response = "Response target must be >= 5 minutes.";
    if (resolutionTargetMins <= responseTargetMins) {
      nextErrors.resolution = "Resolution target must exceed response target.";
    }
    if (escalationThresholdPct < 50 || escalationThresholdPct > 99) {
      nextErrors.threshold = "Threshold must be between 50% and 99%.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    saveSLAPolicy({
      id: editing?.id,
      name: name.trim(),
      priority,
      responseTargetMins,
      resolutionTargetMins,
      businessHoursOnly,
      escalationThresholdPct,
      escalateToRole,
      active: editing ? editing.active : true,
      description: description.trim() || "Configured enterprise service level target.",
    });
    setModalOpen(false);
  };

  const riskQueue = useMemo(() => {
    return incidents
      .filter((i) => i.status !== "Resolved" && i.status !== "Closed")
      .map((inc) => ({
        inc,
        eval: evaluateIncidentSLA(inc, slaPolicies),
      }))
      .sort((a, b) => a.eval.remainingMs - b.eval.remainingMs);
  }, [incidents, slaPolicies]);

  const breachedCount = riskQueue.filter((r) => r.eval.state === "Breached").length;
  const atRiskCount = riskQueue.filter((r) => r.eval.state === "At Risk").length;
  const activePoliciesCount = slaPolicies.filter((p) => p.active).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            SLA Management
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configure response/resolution targets, escalation thresholds, and monitor active clocks.
          </p>
        </div>

        {allowManageSla && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>New SLA Policy</span>
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Policies</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {activePoliciesCount} / {slaPolicies.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Approaching Breach</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {atRiskCount}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Breaches</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-red-600 dark:text-red-400">
            {breachedCount}
          </p>
        </div>
      </section>

      {/* Policy Matrix Table */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Configured SLA Policies
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-4 py-2.5 font-medium">Policy Name</th>
                <th className="px-4 py-2.5 font-medium">Priority</th>
                <th className="px-4 py-2.5 font-medium">First Response</th>
                <th className="px-4 py-2.5 font-medium">Resolution Target</th>
                <th className="px-4 py-2.5 font-medium">Coverage</th>
                <th className="px-4 py-2.5 font-medium">Escalation Rule</th>
                <th className="px-4 py-2.5 font-medium">State</th>
                {allowManageSla && <th className="px-4 py-2.5 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {slaPolicies.map((policy) => (
                <tr key={policy.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{policy.name}</p>
                    <p className="mt-0.5 max-w-sm truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {policy.description}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <PriorityText priority={policy.priority} />
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {formatDurationMins(policy.responseTargetMins)}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {formatDurationMins(policy.resolutionTargetMins)}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {policy.businessHoursOnly ? "Business Hours (8x5)" : "24/7 Continuous"}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    At <span className="font-mono tabular-nums">{policy.escalationThresholdPct}%</span> →{" "}
                    {policy.escalateToRole}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium ${
                        policy.active
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                          : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {policy.active ? "Active" : "Disabled"}
                    </span>
                  </td>
                  {allowManageSla && (
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(policy)}
                          title="Edit policy"
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSLAPolicy(policy.id)}
                          title={policy.active ? "Disable policy" : "Enable policy"}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSLAPolicy(policy.id)}
                          title="Delete policy"
                          className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live SLA Countdown Monitor */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Live Open Incident SLA Monitor
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ordered by nearest resolution deadline; select an incident to pause clock or escalate.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-4 py-2.5 font-medium">Incident</th>
                <th className="px-4 py-2.5 font-medium">Priority</th>
                <th className="px-4 py-2.5 font-medium">Assignee</th>
                <th className="px-4 py-2.5 font-medium">Elapsed Progress</th>
                <th className="px-4 py-2.5 font-medium">SLA Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {riskQueue.map(({ inc, eval: slaEval }) => {
                const assignee = users.find((u) => u.id === inc.assigneeId);
                return (
                  <tr
                    key={inc.id}
                    onClick={() => navigate("incident-details", { incidentId: inc.id })}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-4 py-3">
                      <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                        {inc.id}
                      </span>
                      <span className="ml-2.5 font-medium text-slate-900 dark:text-slate-100">
                        {inc.title}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <PriorityText priority={inc.priority} />
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {assignee?.name ?? "Unassigned"}
                    </td>
                    <td className="w-44 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-xs bg-slate-100 dark:bg-slate-800">
                          <div
                            style={{ width: `${slaEval.progressPct}%` }}
                            className={`h-full ${
                              slaEval.state === "Breached"
                                ? "bg-red-600"
                                : slaEval.state === "At Risk"
                                  ? "bg-amber-600"
                                  : slaEval.state === "Paused"
                                    ? "bg-slate-400"
                                    : "bg-emerald-600"
                            }`}
                          />
                        </div>
                        <span className="w-9 text-right font-mono tabular-nums text-slate-500">
                          {slaEval.progressPct}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <SLAStateText evaluation={slaEval} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit SLA Policy" : "Create SLA Policy"}
        subtitle="Define target response and resolution windows enforced across matching priority tickets."
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="sla-policy-form"
              className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {editing ? "Save Policy" : "Create Policy"}
            </button>
          </>
        }
      >
        <form id="sla-policy-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Policy Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Executive VIP Priority SLA"
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Priority Tier
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as IncidentPriority)}
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="P1">P1 Critical</option>
                <option value="P2">P2 High</option>
                <option value="P3">P3 Medium</option>
                <option value="P4">P4 Low</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                First Response Target (minutes)
              </label>
              <input
                type="number"
                min={5}
                value={responseTargetMins}
                onChange={(e) => setResponseTargetMins(Number(e.target.value))}
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.response && <p className="mt-1 text-xs text-red-600">{errors.response}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Resolution Target (minutes)
              </label>
              <input
                type="number"
                min={15}
                value={resolutionTargetMins}
                onChange={(e) => setResolutionTargetMins(Number(e.target.value))}
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.resolution && (
                <p className="mt-1 text-xs text-red-600">{errors.resolution}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Escalation Alert Threshold (%)
              </label>
              <input
                type="number"
                min={50}
                max={99}
                value={escalationThresholdPct}
                onChange={(e) => setEscalationThresholdPct(Number(e.target.value))}
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.threshold && (
                <p className="mt-1 text-xs text-red-600">{errors.threshold}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Escalate To Role
              </label>
              <select
                value={escalateToRole}
                onChange={(e) => setEscalateToRole(e.target.value as UserRole)}
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="Admin">Admin</option>
                <option value="Manager">Manager</option>
                <option value="Engineer">Engineer</option>
                <option value="Analyst">Analyst</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={businessHoursOnly}
              onChange={(e) => setBusinessHoursOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            <span>Enforce during Business Hours only (Mon–Fri, 08:00–17:00)</span>
          </label>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Policy Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
