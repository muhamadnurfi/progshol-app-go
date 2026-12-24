import { motion } from "motion/react";
import { cn } from "../../lib/utils";

interface UtilizationBarProps {
  percent: number;
  isOverBudget?: boolean;
  showLabel?: boolean;
  size?: "sm" | "md";
  className?: string;
}

export function formatPercentID(percent: number): string {
  const safe = Number.isFinite(percent) ? percent : 0;
  return `${safe.toLocaleString("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  })}%`;
}

export function utilizationTextColor(
  percent: number,
  isOverBudget = false,
): string {
  if (isOverBudget || percent > 100) return "text-red-700";
  if (percent >= 85) return "text-amber-700";
  if (percent > 0) return "text-emerald-700";
  return "text-slate-500";
}

export function UtilizationBar({
  percent,
  isOverBudget = false,
  showLabel = true,
  size = "sm",
  className,
}: UtilizationBarProps) {
  const safePercent = Number.isFinite(percent) ? Math.max(0, percent) : 0;
  const widthPercent = Math.min(100, safePercent);

  const fillClass =
    isOverBudget || safePercent > 100
      ? "bg-linear-to-r from-red-500 to-rose-600"
      : safePercent >= 85
        ? "bg-linear-to-r from-amber-500 to-orange-500"
        : safePercent > 0
          ? "bg-linear-to-r from-emerald-500 to-teal-500"
          : "bg-slate-300";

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
          animate={{ width: `${widthPercent}%` }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className={cn("h-full rounded-full", fillClass)}
        />
      </div>
      {showLabel && (
        <span
          className={cn(
            "shrink-0 text-xs font-semibold tabular-nums",
            utilizationTextColor(safePercent, isOverBudget),
          )}
        >
          {formatPercentID(safePercent)}
        </span>
      )}
    </div>
  );
}
