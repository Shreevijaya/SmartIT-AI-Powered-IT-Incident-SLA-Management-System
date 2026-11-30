import React, { useMemo, useState } from "react";
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Building2,
  CheckCircle2,
  Clock,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Ticket,
  Users,
  X,
} from "lucide-react";
import { useSmartIT } from "../../context/SmartITContext";
import { NavPage } from "../../types/itsm";
import { Avatar } from "../ui/Avatar";
import { NewIncidentModal } from "../incidents/NewIncidentModal";

interface NavItem {
  id: NavPage;
  label: string;
  Icon: typeof LayoutDashboard;
  group: "Operations" | "Intelligence" | "Organization";
}

const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard, group: "Operations" },
  { id: "incidents", label: "Incidents", Icon: Ticket, group: "Operations" },
  { id: "sla", label: "SLA Management", Icon: Clock, group: "Operations" },
  { id: "ai-assistant", label: "AI Assistant", Icon: Bot, group: "Intelligence" },
  { id: "knowledge-base", label: "Knowledge Base", Icon: BookOpen, group: "Intelligence" },
  { id: "reports", label: "Reports", Icon: BarChart3, group: "Intelligence" },
  { id: "users", label: "Users", Icon: Users, group: "Organization" },
  { id: "departments", label: "Departments", Icon: Building2, group: "Organization" },
  { id: "notifications", label: "Notifications", Icon: Bell, group: "Organization" },
  { id: "settings", label: "Settings", Icon: Settings, group: "Organization" },
];

const PAGE_LABELS: Record<NavPage, string> = {
  dashboard: "Dashboard",
  incidents: "Incidents",
  "incident-details": "Incident Details",
  sla: "SLA Management",
  "ai-assistant": "AI Assistant",
  "knowledge-base": "Knowledge Base",
  reports: "Reports",
  users: "Users",
  departments: "Departments",
  notifications: "Notifications",
  settings: "Settings",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    currentUser,
    activePage,
    selectedIncidentId,
    incidents,
    notifications,
    settings,
    globalSearchQuery,
    setGlobalSearchQuery,
    navigate,
    logout,
    toastMessage,
    dismissToast,
  } = useSmartIT();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [newIncidentOpen, setNewIncidentOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const openIncidentCount = incidents.filter(
    (i) => i.status !== "Resolved" && i.status !== "Closed"
  ).length;

  const quickMatches = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return incidents
      .filter(
        (i) =>
          i.id.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q) ||
          i.affectedService.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [globalSearchQuery, incidents]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    navigate("incidents");
  };

  const renderSidebarContent = () => {
    const groups: Array<"Operations" | "Intelligence" | "Organization"> = [
      "Operations",
      "Intelligence",
      "Organization",
    ];

    return (
      <div className="flex h-full flex-col">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              navigate("dashboard");
              setMobileNavOpen(false);
            }}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 font-display text-sm font-bold text-white">
              S
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              SmartIT
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Primary Navigation">
          {groups.map((groupName) => (
            <div key={groupName}>
              <p className="px-3 pb-2 text-xs font-medium text-slate-400 dark:text-slate-500">
                {groupName}
              </p>
              <ul className="space-y-1">
                {NAV_ITEMS.filter((item) => item.group === groupName).map((item) => {
                  const Icon = item.Icon;
                  const isActive =
                    activePage === item.id ||
                    (item.id === "incidents" && activePage === "incident-details");

                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          navigate(item.id);
                          setMobileNavOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                          isActive
                            ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{item.label}</span>
                        </span>
                        {item.id === "incidents" && openIncidentCount > 0 && (
                          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            {openIncidentCount}
                          </span>
                        )}
                        {item.id === "notifications" && unreadCount > 0 && (
                          <span className="font-mono text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                            {unreadCount}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {currentUser && (
          <div className="border-t border-slate-200 p-3 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 rounded-md px-2 py-2">
              <button
                type="button"
                onClick={() => {
                  navigate("settings");
                  setMobileNavOpen(false);
                }}
                className="flex min-w-0 items-center gap-2.5 text-left"
              >
                <Avatar name={currentUser.name} src={currentUser.avatarUrl} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {currentUser.name}
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {currentUser.role} · {settings.orgName.split(" ")[0]}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white dark:bg-slate-900">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <button
                type="button"
                onClick={() => navigate("dashboard")}
                className="hidden text-slate-500 hover:text-slate-900 sm:inline dark:text-slate-400 dark:hover:text-slate-100 whitespace-nowrap"
              >
                {settings.orgName}
              </button>
              <span className="hidden text-slate-300 sm:inline dark:text-slate-700">/</span>
              {activePage === "incident-details" && (
                <>
                  <button
                    type="button"
                    onClick={() => navigate("incidents")}
                    className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    Incidents
                  </button>
                  <span className="text-slate-300 dark:text-slate-700">/</span>
                </>
              )}
              <span className="truncate font-display font-semibold text-slate-900 dark:text-slate-100">
                {activePage === "incident-details" && selectedIncidentId
                  ? selectedIncidentId
                  : PAGE_LABELS[activePage]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <form onSubmit={handleSearchSubmit} className="relative hidden md:block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={globalSearchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                placeholder="Search incidents, IDs, services..."
                className="h-9 w-64 rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
              />

              {searchFocused && quickMatches.length > 0 && (
                <div className="absolute right-0 top-11 z-40 w-80 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  <div className="border-b border-slate-100 px-3 py-2 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Matching Incidents
                  </div>
                  <ul>
                    {quickMatches.map((inc) => (
                      <li key={inc.id}>
                        <button
                          type="button"
                          onMouseDown={() => {
                            navigate("incident-details", { incidentId: inc.id });
                            setSearchFocused(false);
                          }}
                          className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                            {inc.id}
                          </span>
                          <span className="line-clamp-1 text-xs text-slate-700 dark:text-slate-200">
                            {inc.title}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </form>

            <button
              type="button"
              onClick={() => navigate("notifications")}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="font-mono font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setNewIncidentOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>New Incident</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>

      <NewIncidentModal
        open={newIncidentOpen}
        onClose={() => setNewIncidentOpen(false)}
        onCreated={(id) => navigate("incident-details", { incidentId: id })}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-md border border-slate-200 bg-white px-4 py-3 text-xs font-medium text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <CheckCircle2
            className={`h-4 w-4 shrink-0 ${
              toastMessage.tone === "error"
                ? "text-red-600"
                : toastMessage.tone === "info"
                  ? "text-blue-600"
                  : "text-emerald-600"
            }`}
          />
          <span>{toastMessage.text}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
