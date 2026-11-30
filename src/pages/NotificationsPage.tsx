import { useMemo, useState } from "react";
import { AlertTriangle, Bell, Check, CheckCheck, Ticket, Trash2 } from "lucide-react";
import { useSmartIT } from "../context/SmartITContext";
import { formatRelativeTime } from "../utils/formatters";

type NotifFilter = "all" | "unread" | "sla" | "assignment" | "incident" | "system";

export function NotificationsPage() {
  const {
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    navigate,
  } = useSmartIT();

  const [filter, setFilter] = useState<NotifFilter>("all");

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === "unread") return !n.read;
      if (filter !== "all" && n.category !== filter) return false;
      return true;
    });
  }, [notifications, filter]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Real-time SLA warnings, queue assignments, and operational alerts ({unreadCount} unread).
          </p>
        </div>

        <button
          type="button"
          disabled={unreadCount === 0}
          onClick={markAllNotificationsRead}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
        >
          <CheckCheck className="h-3.5 w-3.5" />
          <span>Mark All Read</span>
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3 dark:border-slate-800">
        {(
          [
            { id: "all", label: "All Alerts" },
            { id: "unread", label: `Unread (${unreadCount})` },
            { id: "sla", label: "SLA Warnings" },
            { id: "assignment", label: "Assignments" },
            { id: "incident", label: "Incidents" },
            { id: "system", label: "System" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filter === tab.id
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Bell className="mx-auto h-7 w-7 text-slate-400" />
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              No notifications in this view
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              New SLA warnings and ticket assignments will appear here automatically.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((notif) => {
              const Icon =
                notif.category === "sla"
                  ? AlertTriangle
                  : notif.category === "incident" || notif.category === "assignment"
                    ? Ticket
                    : Bell;

              return (
                <li
                  key={notif.id}
                  className={`flex flex-wrap items-start justify-between gap-4 px-5 py-4 transition-colors ${
                    !notif.read
                      ? "bg-blue-50/40 dark:bg-blue-950/20"
                      : "hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      markNotificationRead(notif.id, true);
                      navigate(notif.targetPage, { incidentId: notif.targetId });
                    }}
                    className="flex min-w-0 flex-1 items-start gap-3.5 text-left"
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
                        notif.category === "sla"
                          ? "border-red-200 bg-red-50 text-red-600 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400"
                          : "border-slate-200 bg-slate-50 text-blue-600 dark:border-slate-800 dark:bg-slate-950 dark:text-blue-400"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {notif.title}
                        </span>
                        {!notif.read && (
                          <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                            · Unread
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {notif.message}
                      </p>
                      <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400">
                        {formatRelativeTime(notif.createdAt)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => markNotificationRead(notif.id, !notif.read)}
                      title={notif.read ? "Mark as unread" : "Mark as read"}
                      className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{notif.read ? "Unread" : "Mark Read"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteNotification(notif.id)}
                      aria-label="Delete notification"
                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
