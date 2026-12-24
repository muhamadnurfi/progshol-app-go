import { motion } from "motion/react";
import type { EvaluationStatus } from "../../lib/api";
import { cn } from "../../lib/utils";

const EVAL_STATUS_META: Record<
  EvaluationStatus,
  { label: string; className: string }
> = {
  not_evaluated: {
    label: "Belum Dievaluasi",
    className: "border-slate-200 bg-slate-100 text-slate-600",
  },
  in_progress: {
    label: "Sedang Dievaluasi",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  completed: {
    label: "Selesai Dievaluasi",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
};

export const EVALUATION_STATUS_OPTIONS: {
  value: EvaluationStatus;
  label: string;
}[] = (Object.keys(EVAL_STATUS_META) as EvaluationStatus[]).map((key) => ({
  value: key,
  label: EVAL_STATUS_META[key].label,
}));

export function EvaluationStatusBadge({
  status,
  className,
}: {
  status: EvaluationStatus;
  className?: string;
}) {
  const meta = EVAL_STATUS_META[status] ?? EVAL_STATUS_META.not_evaluated;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        meta.className,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}

export function ProgressBar({
  percent,
  size = "sm",
  showLabel = true,
  className,
}: {
  percent: number;
  size?: "sm" | "md";
  showLabel?: boolean;
  className?: string;
}) {
  const clamped = Number.isFinite(percent)
    ? Math.max(0, Math.min(100, Math.round(percent)))
    : 0;

  const fillClass =
    clamped === 100
      ? "bg-linear-to-r from-teal-500 to-emerald-500"
      : clamped >= 50
        ? "bg-linear-to-r from-indigo-500 to-sky-500"
        : clamped > 0
          ? "bg-linear-to-r from-sky-500 to-cyan-500"
          : "bg-slate-300";

  const textClass =
    clamped === 100
      ? "text-teal-700"
      : clamped > 0
        ? "text-indigo-700"
        : "text-slate-500";

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div
        className={cn(
          "w-full overflow-hidden rounded-full bg-slate-200/80",
          size === "md" ? "h-2.5" : "h-2",
        )}
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${clamped}%` }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className={cn("h-full rounded-full", fillClass)}
        />
      </div>
      {showLabel && (
        <span
          className={cn(
            "shrink-0 text-xs font-semibold tabular-nums",
            textClass,
          )}
        >
          {clamped}%
        </span>
      )}
    </div>
  );
}

export function safeExternalHref(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  return null;
}
