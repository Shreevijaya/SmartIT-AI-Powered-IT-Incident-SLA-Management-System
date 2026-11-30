import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  PauseCircle,
  ShieldAlert,
} from "lucide-react";
import { IncidentPriority, IncidentStatus } from "../../types/itsm";
import { SLAEvaluation } from "../../utils/formatters";

export function PriorityText({ priority }: { priority: IncidentPriority }) {
  const map: Record<IncidentPriority, { label: string; cls: string; Icon: typeof AlertOctagon }> = {
    P1: {
      label: "P1 Critical",
      cls: "text-red-700 dark:text-red-400",
      Icon: AlertOctagon,
    },
    P2: {
      label: "P2 High",
      cls: "text-amber-700 dark:text-amber-400",
      Icon: AlertTriangle,
    },
    P3: {
      label: "P3 Medium",
      cls: "text-blue-700 dark:text-blue-400",
      Icon: Clock,
    },
    P4: {
      label: "P4 Low",
      cls: "text-slate-600 dark:text-slate-400",
      Icon: Clock,
    },
  };
  const item = map[priority];
  const Icon = item.Icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums whitespace-nowrap ${item.cls}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{item.label}</span>
    </span>
  );
}

export function StatusText({ status }: { status: IncidentStatus }) {
  const map: Record<IncidentStatus, string> = {
    New: "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-300",
    "In Progress":
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300",
    Pending:
      "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
    Resolved:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300",
    Closed:
      "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400",
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${map[status]}`}
    >
      {status}
    </span>
  );
}

export function SLAStateText({ evaluation }: { evaluation: SLAEvaluation }) {
  const cfg = {
    Breached: {
      cls: "text-red-700 dark:text-red-400",
      Icon: ShieldAlert,
    },
    "At Risk": {
      cls: "text-amber-700 dark:text-amber-400",
      Icon: AlertTriangle,
    },
    "On Track": {
      cls: "text-emerald-700 dark:text-emerald-400",
      Icon: Clock,
    },
    Met: {
      cls: "text-emerald-700 dark:text-emerald-400",
      Icon: CheckCircle2,
    },
    Paused: {
      cls: "text-slate-600 dark:text-slate-400",
      Icon: PauseCircle,
    },
  }[evaluation.state];

  const Icon = cfg.Icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium tabular-nums whitespace-nowrap ${cfg.cls}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        {evaluation.state} · {evaluation.remainingLabel}
      </span>
    </span>
  );
}
