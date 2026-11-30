import React, { useEffect, useState } from "react";
import { Download, Loader2, Moon, RefreshCw, RotateCcw, Sun } from "lucide-react";
import { useSmartIT } from "../context/SmartITContext";
import { IncidentPriority } from "../types/itsm";
import { Modal } from "../components/ui/Modal";
import { downloadFile, formatRelativeTime } from "../utils/formatters";
import { ApiError, AuditLogItem, apiClient } from "../services/api";
import {
  canManageSettings,
  canResetWorkspace,
  canViewAuditLogs,
} from "../utils/permissions";

type SettingsTab = "general" | "profile" | "sla" | "appearance" | "audit" | "data";

export function SettingsPage() {
  const {
    settings,
    currentUser,
    incidents,
    slaPolicies,
    kbArticles,
    users,
    departments,
    updateSettings,
    saveUser,
    resetWorkspaceData,
    showToast,
  } = useSmartIT();

  const allowViewAuditLogs = canViewAuditLogs(currentUser?.role);
  const allowManageSettings = canManageSettings(currentUser?.role);
  const allowResetWorkspace = canResetWorkspace(currentUser?.role);

  const [tab, setTab] = useState<SettingsTab>("general");
  const [orgName, setOrgName] = useState(settings.orgName);
  const [supportEmail, setSupportEmail] = useState(settings.supportEmail);
  const [timezone, setTimezone] = useState(settings.timezone);

  useEffect(() => {
    setOrgName(settings.orgName);
    setSupportEmail(settings.supportEmail);
    setTimezone(settings.timezone);
  }, [settings.orgName, settings.supportEmail, settings.timezone]);

  const [profileName, setProfileName] = useState(currentUser?.name ?? "");
  const [profileTitle, setProfileTitle] = useState(currentUser?.title ?? "");
  const [profilePhone, setProfilePhone] = useState(currentUser?.phone ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profileError, setProfileError] = useState("");

  useEffect(() => {
    setProfileName(currentUser?.name ?? "");
    setProfileTitle(currentUser?.title ?? "");
    setProfilePhone(currentUser?.phone ?? "");
  }, [currentUser?.name, currentUser?.title, currentUser?.phone]);

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [resetModalOpen, setResetModalOpen] = useState(false);

  const loadAuditLogs = async () => {
    if (!allowViewAuditLogs) return;
    setAuditLoading(true);
    setAuditError(null);
    try {
      const page = await apiClient.listAuditLogs(0, 30);
      setAuditLogs(page.content);
    } catch (err) {
      setAuditError(
        err instanceof ApiError ? err.message : "Unable to load security audit trail."
      );
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    if (tab === "audit" && allowViewAuditLogs) {
      void loadAuditLogs();
    }
  }, [tab, allowViewAuditLogs]);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (orgName.trim().length < 2) return;
    await updateSettings({
      orgName: orgName.trim(),
      supportEmail: supportEmail.trim(),
      timezone,
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (profileName.trim().length < 2) {
      setProfileError("Name must be at least 2 characters.");
      return;
    }
    if (newPassword && newPassword.length < 8) {
      setProfileError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword && newPassword !== confirmPassword) {
      setProfileError("Password confirmation does not match.");
      return;
    }
    setProfileError("");
    const ok = await saveUser({
      ...currentUser,
      name: profileName.trim(),
      title: profileTitle.trim(),
      phone: profilePhone.trim(),
      ...(newPassword ? { newPassword } : {}),
    });
    if (ok) {
      if (newPassword) {
        showToast("Profile and password updated");
      }
      setNewPassword("");
      setConfirmPassword("");
    }
  };

  const handleBackupDownload = () => {
    downloadFile(
      "smartit-workspace-backup.json",
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          settings,
          departments,
          users,
          slaPolicies,
          incidents,
          kbArticles,
        },
        null,
        2
      ),
      "application/json"
    );
    showToast("Downloaded full workspace JSON backup");
  };

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: "general", label: "Organization" },
    { id: "profile", label: "Profile & Password" },
    { id: "sla", label: "Routing & SLA Defaults" },
    { id: "appearance", label: "Appearance" },
    ...(allowViewAuditLogs ? [{ id: "audit" as const, label: "Audit Logs" }] : []),
    { id: "data", label: "Backup & Reset" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Workspace Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Configure organization defaults, personal credentials, SLA routing, audit history, and theme.
        </p>
      </div>

      {/* Horizontal Settings Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3 dark:border-slate-800">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === t.id
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        className={`${
          tab === "audit" ? "max-w-5xl" : "max-w-3xl"
        } rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900`}
      >
        {tab === "general" && (
          <form onSubmit={handleSaveGeneral} className="space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Organization Identity
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Organization Display Name
              </label>
              <input
                type="text"
                value={orgName}
                disabled={!allowManageSettings}
                onChange={(e) => setOrgName(e.target.value)}
                className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm disabled:opacity-65 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Inbound Support Email
                </label>
                <input
                  type="email"
                  value={supportEmail}
                  disabled={!allowManageSettings}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm disabled:opacity-65 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Operations Timezone
                </label>
                <select
                  value={timezone}
                  disabled={!allowManageSettings}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm disabled:opacity-65 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="America/Los_Angeles (PST)">America/Los_Angeles (PST)</option>
                  <option value="America/New_York (EST)">America/New_York (EST)</option>
                  <option value="Europe/London (GMT)">Europe/London (GMT)</option>
                  <option value="Asia/Singapore (SGT)">Asia/Singapore (SGT)</option>
                </select>
              </div>
            </div>
            {allowManageSettings ? (
              <div className="pt-2">
                <button
                  type="submit"
                  className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Save Organization Settings
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Organization identity settings are managed by Admin and Manager roles.
              </p>
            )}
          </form>
        )}

        {tab === "profile" && (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Your Operator Profile
            </h2>
            {profileError && (
              <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                {profileError}
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Full Name
                </label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Job Title
                </label>
                <input
                  type="text"
                  value={profileTitle}
                  onChange={(e) => setProfileTitle(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                On-Call Phone
              </label>
              <input
                type="text"
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  New Password (optional)
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Update Profile
              </button>
            </div>
          </form>
        )}

        {tab === "sla" && (
          <div className="space-y-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Incident Routing & Escalation Defaults
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Default New Ticket Priority
                </label>
                <select
                  value={settings.defaultPriority}
                  disabled={!allowManageSettings}
                  onChange={(e) =>
                    updateSettings({ defaultPriority: e.target.value as IncidentPriority })
                  }
                  className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm disabled:opacity-65 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="P1">P1 Critical</option>
                  <option value="P2">P2 High</option>
                  <option value="P3">P3 Medium</option>
                  <option value="P4">P4 Low</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Alert Digest Cadence
                </label>
                <select
                  value={settings.digestFrequency}
                  disabled={!allowManageSettings}
                  onChange={(e) =>
                    updateSettings({
                      digestFrequency: e.target.value as "Realtime" | "Hourly" | "Daily",
                    })
                  }
                  className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm disabled:opacity-65 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="Realtime">Realtime Escalation</option>
                  <option value="Hourly">Hourly Digest</option>
                  <option value="Daily">Daily Summary</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 rounded-md border border-slate-200 p-4 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Auto-Assign Critical (P1) Incidents to Department Lead
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Automatically routes unassigned P1 tickets to the owning department lead on
                  creation.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.autoAssignCritical}
                disabled={!allowManageSettings}
                onChange={(e) => updateSettings({ autoAssignCritical: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 disabled:opacity-65"
              />
            </label>
          </div>
        )}

        {tab === "appearance" && (
          <div className="space-y-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Theme & Table Density
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => updateSettings({ theme: "light" })}
                className={`flex items-center gap-3 rounded-md border p-4 text-left transition-colors ${
                  settings.theme === "light"
                    ? "border-blue-600 bg-blue-50/50 dark:bg-blue-950/30"
                    : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                }`}
              >
                <Sun className="h-5 w-5 text-amber-600" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Light Mode
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    High-clarity crisp slate canvas
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => updateSettings({ theme: "dark" })}
                className={`flex items-center gap-3 rounded-md border p-4 text-left transition-colors ${
                  settings.theme === "dark"
                    ? "border-blue-600 bg-blue-50/50 dark:bg-blue-950/30"
                    : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                }`}
              >
                <Moon className="h-5 w-5 text-blue-500" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Dark Mode
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Low-glare NOC operations surface
                  </p>
                </div>
              </button>
            </div>

            <label className="flex items-center justify-between gap-4 rounded-md border border-slate-200 p-4 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Compact Incident Table Rows
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Increases vertical row density across the Incidents queue.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.compactTables}
                onChange={(e) => updateSettings({ compactTables: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
            </label>
          </div>
        )}

        {tab === "audit" && allowViewAuditLogs && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Security & Operations Audit Ledger
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Immutable backend log of authentication, incident updates, SLA edits, and role changes.
                </p>
              </div>
              <button
                type="button"
                onClick={loadAuditLogs}
                disabled={auditLoading}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {auditLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>Refresh</span>
              </button>
            </div>

            {auditError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                {auditError}
              </div>
            )}

            <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <th className="px-3.5 py-2.5 font-medium">Action</th>
                    <th className="px-3.5 py-2.5 font-medium">Actor</th>
                    <th className="px-3.5 py-2.5 font-medium">Target</th>
                    <th className="px-3.5 py-2.5 font-medium">Details</th>
                    <th className="px-3.5 py-2.5 text-right font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                      >
                        {auditLoading ? "Loading audit records..." : "No audit entries found."}
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="px-3.5 py-2.5 font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                          {entry.action}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                          {entry.actorEmail}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                          {entry.entityType}:{entry.entityId}
                        </td>
                        <td className="max-w-xs truncate px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                          {entry.details}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {formatRelativeTime(entry.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "data" && (
          <div className="space-y-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Workspace Data Management
            </h2>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-slate-200 p-4 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Export Complete Workspace Backup
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Download all incidents, SLA policies, KB articles, users, and departments as JSON.
                </p>
              </div>
              <button
                type="button"
                onClick={handleBackupDownload}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export JSON</span>
              </button>
            </div>

            {allowResetWorkspace && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-red-200 bg-red-50/40 p-4 dark:border-red-900/60 dark:bg-red-950/20">
                <div>
                  <p className="text-xs font-semibold text-red-800 dark:text-red-300">
                    Restore Default Dataset
                  </p>
                  <p className="mt-0.5 text-xs text-red-700/80 dark:text-red-400">
                    Resets server incidents, policies, and directory edits back to the initial baseline.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setResetModalOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-red-600 px-3.5 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Workspace</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Confirm Workspace Reset"
        subtitle="This will restore all incidents, SLAs, KB articles, and users to their initial seed state."
        footer={
          <>
            <button
              type="button"
              onClick={() => setResetModalOpen(false)}
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await resetWorkspaceData();
                setResetModalOpen(false);
              }}
              className="rounded-md bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              Restore Defaults
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Any custom incidents, comments, Knowledge Base drafts, or SLA policy edits saved on the
          backend will be replaced with the default SmartIT enterprise dataset.
        </p>
      </Modal>
    </div>
  );
}
