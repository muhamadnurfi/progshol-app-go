import type { ApprovalDecision } from "../../lib/api";
import { cn } from "../../lib/utils";

const DECISION_META: Record<
  ApprovalDecision,
  { label: string; className: string }
> = {
  approved: {
    label: "Disetujui",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  revision_requested: {
    label: "Minta Revisi",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  rejected: {
    label: "Ditolak",
    className: "border-red-200 bg-red-50 text-red-700",
  },
};

export const APPROVAL_DECISION_OPTIONS: {
  value: ApprovalDecision;
  label: string;
}[] = (Object.keys(DECISION_META) as ApprovalDecision[]).map((key) => ({
  value: key,
  label: DECISION_META[key].label,
}));

export function DecisionBadge({
  decision,
  className,
}: {
  decision: ApprovalDecision;
  className?: string;
}) {
  const meta = DECISION_META[decision] ?? DECISION_META.approved;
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
