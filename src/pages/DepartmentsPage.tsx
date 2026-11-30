import React, { useState } from "react";
import { Edit2, Plus, Trash2 } from "lucide-react";
import { useSmartIT } from "../context/SmartITContext";
import { Department } from "../types/itsm";
import { Avatar } from "../components/ui/Avatar";
import { Modal } from "../components/ui/Modal";
import { evaluateIncidentSLA } from "../utils/formatters";
import { canDeleteDepartments, canManageDepartments } from "../utils/permissions";

export function DepartmentsPage() {
  const {
    currentUser,
    departments,
    users,
    incidents,
    slaPolicies,
    saveDepartment,
    deleteDepartment,
    navigate,
  } = useSmartIT();

  const allowManageDepts = canManageDepartments(currentUser?.role);
  const allowDeleteDepts = canDeleteDepartments(currentUser?.role);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [leadId, setLeadId] = useState(users[0]?.id ?? "");
  const [emailAlias, setEmailAlias] = useState("");
  const [slaTier, setSlaTier] = useState<"Platinum" | "Gold" | "Standard">("Gold");
  const [costCenter, setCostCenter] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const openNewModal = () => {
    setEditing(null);
    setName("");
    setCode("");
    setLeadId(users[0]?.id ?? "");
    setEmailAlias("");
    setSlaTier("Gold");
    setCostCenter("CC-4500");
    setDescription("");
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (dept: Department) => {
    setEditing(dept);
    setName(dept.name);
    setCode(dept.code);
    setLeadId(dept.leadId);
    setEmailAlias(dept.emailAlias);
    setSlaTier(dept.slaTier);
    setCostCenter(dept.costCenter);
    setDescription(dept.description);
    setErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 3) nextErrors.name = "Department name is required.";
    if (code.trim().length < 2) nextErrors.code = "Short code (e.g., SRE) is required.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailAlias.trim())) {
      nextErrors.emailAlias = "Valid routing email alias is required.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const ok = await saveDepartment({
      id: editing?.id,
      name: name.trim(),
      code: code.trim().toUpperCase(),
      leadId,
      emailAlias: emailAlias.trim(),
      slaTier,
      costCenter: costCenter.trim() || "CC-4000",
      description: description.trim() || "Enterprise IT support group.",
    });
    if (ok) {
      setModalOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Departments & Support Groups
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configure escalation leads, cost centers, SLA tiers, and live queue capacity per group.
          </p>
        </div>

        {allowManageDepts && (
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>New Department</span>
          </button>
        )}
      </div>

      {/* Department Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {departments.map((dept) => {
          const lead = users.find((u) => u.id === dept.leadId);
          const members = users.filter((u) => u.departmentId === dept.id);
          const deptTickets = incidents.filter((i) => i.departmentId === dept.id);
          const openCount = deptTickets.filter(
            (i) => i.status !== "Resolved" && i.status !== "Closed"
          ).length;
          const breachedCount = deptTickets.filter(
            (i) => evaluateIncidentSLA(i, slaPolicies).state === "Breached"
          ).length;
          const slaPct =
            deptTickets.length === 0
              ? 100
              : Math.round(((deptTickets.length - breachedCount) / deptTickets.length) * 100);

          return (
            <section
              key={dept.id}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                      {dept.code} · {dept.slaTier} Tier · {dept.costCenter}
                    </p>
                    <h2 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      {dept.name}
                    </h2>
                  </div>

                  {(allowManageDepts || allowDeleteDepts) && (
                    <div className="flex items-center gap-1">
                      {allowManageDepts && (
                        <button
                          type="button"
                          onClick={() => openEditModal(dept)}
                          title="Edit department"
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {allowDeleteDepts && departments.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteDepartment(dept.id)}
                          title="Delete department"
                          className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {dept.description}
                </p>

                {lead && (
                  <div className="mt-4 flex items-center gap-2.5 border-t border-slate-200 pt-3.5 dark:border-slate-800">
                    <Avatar name={lead.name} src={lead.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {lead.name}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        Group Lead · {dept.emailAlias}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 grid grid-cols-3 divide-x divide-slate-200 border-t border-slate-200 pt-3.5 text-center dark:divide-slate-800 dark:border-slate-800">
                <div>
                  <p className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {members.length}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Members</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("incidents")}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <p className="font-mono text-base font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                    {openCount}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Open Tickets</p>
                </button>
                <div>
                  <p className="font-mono text-base font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {slaPct}%
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">SLA Met</p>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : "Create Support Department"}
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
              form="department-form"
              className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {editing ? "Save Department" : "Create Department"}
            </button>
          </>
        }
      >
        <form id="department-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Department Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Code *
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="INFRA"
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm uppercase dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.code && <p className="mt-1 text-xs text-red-600">{errors.code}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Department Lead
              </label>
              <select
                value={leadId}
                onChange={(e) => setLeadId(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {users
                  .filter((u) => u.status !== "Deactivated")
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Routing Email Alias *
              </label>
              <input
                type="email"
                value={emailAlias}
                onChange={(e) => setEmailAlias(e.target.value)}
                placeholder="team@smartit.corp"
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.emailAlias && (
                <p className="mt-1 text-xs text-red-600">{errors.emailAlias}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                SLA Support Tier
              </label>
              <select
                value={slaTier}
                onChange={(e) =>
                  setSlaTier(e.target.value as "Platinum" | "Gold" | "Standard")
                }
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="Platinum">Platinum (24/7)</option>
                <option value="Gold">Gold (Priority)</option>
                <option value="Standard">Standard (8x5)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Cost Center
              </label>
              <input
                type="text"
                value={costCenter}
                onChange={(e) => setCostCenter(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Scope & Responsibilities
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
