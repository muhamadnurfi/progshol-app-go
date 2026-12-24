import type { BudgetRevisionStatus } from "../../lib/api";
import { cn, formatRupiah } from "../../lib/utils";

const STATUS_META: Record<
  BudgetRevisionStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "Menunggu Keputusan",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  approved: {
    label: "Disetujui",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  rejected: {
    label: "Ditolak",
    className: "border-red-200 bg-red-50 text-red-700",
  },
};

export const REVISION_STATUS_OPTIONS: {
  value: BudgetRevisionStatus;
  label: string;
}[] = (Object.keys(STATUS_META) as BudgetRevisionStatus[]).map((key) => ({
  value: key,
  label: STATUS_META[key].label,
}));

export function RevisionStatusBadge({
  status,
  className,
}: {
  status: BudgetRevisionStatus;
  className?: string;
}) {
  const meta = STATUS_META[status] ?? STATUS_META.pending;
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

export function formatDeltaRupiah(delta: number): string {
  if (delta > 0) return `+${formatRupiah(delta)}`;
  if (delta < 0) return `-${formatRupiah(Math.abs(delta))}`;
  return formatRupiah(0);
}

export function deltaColorClass(delta: number): string {
  if (delta > 0) return "text-amber-700";
  if (delta < 0) return "text-emerald-700";
  return "text-slate-600";
}
