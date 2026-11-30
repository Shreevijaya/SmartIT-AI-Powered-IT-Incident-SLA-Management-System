import { useState } from "react";

export interface TrendPoint {
  label: string;
  created: number;
  resolved: number;
}

export function DualTrendChart({ data }: { data: TrendPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(4, ...data.flatMap((d) => [d.created, d.resolved]));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-blue-600 dark:bg-blue-500" />
            <span>Incidents Logged</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-500" />
            <span>Incidents Resolved</span>
          </span>
        </div>
        {hoveredIdx !== null && data[hoveredIdx] && (
          <span className="font-mono text-xs font-medium tabular-nums text-slate-800 dark:text-slate-200">
            {data[hoveredIdx].label}: {data[hoveredIdx].created} logged / {data[hoveredIdx].resolved} resolved
          </span>
        )}
      </div>

      <div className="relative h-52 w-full">
        <div className="flex h-full items-end gap-2 border-b border-slate-200 pb-6 pt-4 dark:border-slate-800">
          {data.map((point, idx) => {
            const createdH = Math.round((point.created / maxVal) * 100);
            const resolvedH = Math.round((point.resolved / maxVal) * 100);
            const isHovered = hoveredIdx === idx;
            return (
              <div
                key={point.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={`group relative flex h-full flex-1 flex-col items-center justify-end rounded-t transition-colors ${
                  isHovered ? "bg-slate-100/80 dark:bg-slate-800/50" : ""
                }`}
              >
                <div className="flex h-full w-full items-end justify-center gap-1 px-1">
                  <div
                    style={{ height: `${Math.max(4, createdH)}%` }}
                    className="w-2.5 rounded-t-xs bg-blue-600 transition-opacity dark:bg-blue-500"
                    title={`${point.label} Logged: ${point.created}`}
                  />
                  <div
                    style={{ height: `${Math.max(4, resolvedH)}%` }}
                    className="w-2.5 rounded-t-xs bg-emerald-600 transition-opacity dark:bg-emerald-500"
                    title={`${point.label} Resolved: ${point.resolved}`}
                  />
                </div>
                <span className="absolute -bottom-5 text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                  {point.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface BarItem {
  label: string;
  value: number;
  secondaryLabel?: string;
  tone?: "blue" | "emerald" | "amber" | "red" | "slate";
}

export function HorizontalBarList({ items }: { items: BarItem[] }) {
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  const toneClass = {
    blue: "bg-blue-600 dark:bg-blue-500",
    emerald: "bg-emerald-600 dark:bg-emerald-500",
    amber: "bg-amber-600 dark:bg-amber-500",
    red: "bg-red-600 dark:bg-red-500",
    slate: "bg-slate-600 dark:bg-slate-400",
  };

  return (
    <div className="space-y-3.5">
      {items.map((item) => {
        const pct = Math.round((item.value / maxVal) * 100);
        return (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                {item.label}
              </span>
              <span className="shrink-0 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                {item.value}
                {item.secondaryLabel ? ` · ${item.secondaryLabel}` : ""}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-xs bg-slate-100 dark:bg-slate-800">
              <div
                style={{ width: `${Math.max(4, pct)}%` }}
                className={`h-full rounded-xs ${toneClass[item.tone ?? "blue"]}`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ComplianceDonut({
  percentage,
  label,
  sublabel,
}: {
  percentage: number;
  label: string;
  sublabel: string;
}) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 90
      ? "stroke-emerald-600 dark:stroke-emerald-500"
      : clamped >= 75
        ? "stroke-amber-600 dark:stroke-amber-500"
        : "stroke-red-600 dark:stroke-red-500";

  return (
    <div className="flex items-center gap-5">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 108 108" className="h-full w-full -rotate-90">
          <circle
            cx="54"
            cy="54"
            r={radius}
            fill="none"
            strokeWidth="10"
            className="stroke-slate-100 dark:stroke-slate-800"
          />
          <circle
            cx="54"
            cy="54"
            r={radius}
            fill="none"
            strokeWidth="10"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className={strokeColor}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {clamped}%
          </span>
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{sublabel}</p>
      </div>
    </div>
  );
}
