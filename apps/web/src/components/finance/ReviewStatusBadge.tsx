import type { BudgetReviewStatus } from "../../lib/api";
import { cn } from "../../lib/utils";

const REVIEW_META: Record<
  BudgetReviewStatus,
  { label: string; className: string }
> = {
  feasible: {
    label: "Layak",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  needs_clarification: {
    label: "Perlu Klarifikasi",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  noted: {
    label: "Catatan",
    className: "border-sky-200 bg-sky-50 text-sky-700",
  },
};

export const BUDGET_REVIEW_OPTIONS: {
  value: BudgetReviewStatus;
  label: string;
}[] = (Object.keys(REVIEW_META) as BudgetReviewStatus[]).map((key) => ({
  value: key,
  label: REVIEW_META[key].label,
}));

export function ReviewStatusBadge({
  status,
  className,
}: {
  status: BudgetReviewStatus;
  className?: string;
}) {
  const meta = REVIEW_META[status] ?? REVIEW_META.noted;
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
