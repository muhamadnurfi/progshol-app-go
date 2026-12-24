import type { ProgramStatus } from "../../lib/api";
import { cn } from "../../lib/utils";

const STATUS_META: Record<ProgramStatus, { label: string; className: string }> =
  {
    draft: {
      label: "Draft",
      className: "border-slate-200 bg-slate-100 text-slate-700",
    },
    submitted: {
      label: "Diajukan",
      className: "border-sky-200 bg-sky-50 text-sky-700",
    },
    revision: {
      label: "Perlu Revisi",
      className: "border-amber-200 bg-amber-50 text-amber-800",
    },
    rejected: {
      label: "Ditolak",
      className: "border-red-200 bg-red-50 text-red-700",
    },
    approved: {
      label: "Disetujui",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    },
    in_progress: {
      label: "Berjalan",
      className: "border-indigo-200 bg-indigo-50 text-indigo-700",
    },
    completed: {
      label: "Selesai",
      className: "border-teal-200 bg-teal-50 text-teal-800",
    },
  };

export const PROGRAM_STATUS_OPTIONS: { value: ProgramStatus; label: string }[] =
  (Object.keys(STATUS_META) as ProgramStatus[]).map((key) => ({
    value: key,
    label: STATUS_META[key].label,
  }));

export function ProgramStatusBadge({
  status,
  className,
}: {
  status: ProgramStatus;
  className?: string;
}) {
  const meta = STATUS_META[status] ?? STATUS_META.draft;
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
