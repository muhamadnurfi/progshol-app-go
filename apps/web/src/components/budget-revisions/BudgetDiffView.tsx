import { ArrowRight, Minus, Plus, RefreshCw } from "lucide-react";
import type { BudgetItemSnapshot } from "../../lib/api";
import { cn, formatRupiah } from "../../lib/utils";
import { deltaColorClass, formatDeltaRupiah } from "./RevisionStatusBadge";

export type DiffRowKind = "added" | "modified" | "removed" | "unchanged";

export interface BudgetDiffRow {
  key: string;
  kind: DiffRowKind;
  before: BudgetItemSnapshot | null;
  after: BudgetItemSnapshot | null;
  delta: number;
}

export function computeBudgetDiff(
  previousItems: BudgetItemSnapshot[] = [],
  proposedItems: BudgetItemSnapshot[] = [],
): BudgetDiffRow[] {
  const prevById = new Map<string, BudgetItemSnapshot>();
  for (const item of previousItems) {
    if (item.id) {
      prevById.set(item.id, item);
    }
  }

  const matchedIds = new Set<string>();
  const rows: BudgetDiffRow[] = [];

  for (let i = 0; i < proposedItems.length; i++) {
    const prop = proposedItems[i];
    if (prop.id && prevById.has(prop.id)) {
      const prev = prevById.get(prop.id) as BudgetItemSnapshot;
      matchedIds.add(prop.id);

      const changed =
        prev.item_name !== prop.item_name ||
        (prev.description ?? "") !== (prop.description ?? "") ||
        prev.quantity !== prop.quantity ||
        prev.unit !== prop.unit ||
        prev.unit_price !== prop.unit_price ||
        prev.total_amount !== prop.total_amount;

      rows.push({
        key: `id-${prop.id}`,
        kind: changed ? "modified" : "unchanged",
        before: prev,
        after: prop,
        delta: prop.total_amount - prev.total_amount,
      });
    } else {
      rows.push({
        key: `add-${prop.id ?? "new"}-${prop.item_name}-${i}`,
        kind: "added",
        before: null,
        after: prop,
        delta: prop.total_amount,
      });
    }
  }

  for (let i = 0; i < previousItems.length; i++) {
    const prev = previousItems[i];
    if (prev.id && !matchedIds.has(prev.id)) {
      rows.push({
        key: `rem-${prev.id}`,
        kind: "removed",
        before: prev,
        after: null,
        delta: -prev.total_amount,
      });
    } else if (!prev.id) {
      rows.push({
        key: `rem-noid-${prev.item_name}-${i}`,
        kind: "removed",
        before: prev,
        after: null,
        delta: -prev.total_amount,
      });
    }
  }

  return rows;
}

export function summarizeBudgetDiff(
  previousItems: BudgetItemSnapshot[] = [],
  proposedItems: BudgetItemSnapshot[] = [],
) {
  const rows = computeBudgetDiff(previousItems, proposedItems);
  return {
    added: rows.filter((r) => r.kind === "added").length,
    modified: rows.filter((r) => r.kind === "modified").length,
    removed: rows.filter((r) => r.kind === "removed").length,
    unchanged: rows.filter((r) => r.kind === "unchanged").length,
  };
}

const KIND_META: Record<
  DiffRowKind,
  { label: string; rowClass: string; badgeClass: string }
> = {
  added: {
    label: "Ditambahkan",
    rowClass: "bg-emerald-50/50",
    badgeClass: "border-emerald-200 bg-emerald-100 text-emerald-800",
  },
  modified: {
    label: "Diubah",
    rowClass: "bg-amber-50/50",
    badgeClass: "border-amber-200 bg-amber-100 text-amber-800",
  },
  removed: {
    label: "Dihapus",
    rowClass: "bg-red-50/50",
    badgeClass: "border-red-200 bg-red-100 text-red-800",
  },
  unchanged: {
    label: "Tetap",
    rowClass: "bg-white",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-600",
  },
};

export function DiffSummaryPills({
  previousItems,
  proposedItems,
  className,
}: {
  previousItems: BudgetItemSnapshot[];
  proposedItems: BudgetItemSnapshot[];
  className?: string;
}) {
  const counts = summarizeBudgetDiff(previousItems, proposedItems);
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1.5 text-[11px]",
        className,
      )}
    >
      {counts.added > 0 && (
        <span className="inline-flex items-center gap-0.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
          <Plus className="h-3 w-3" />
          {counts.added} baru
        </span>
      )}
      {counts.modified > 0 && (
        <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
          <RefreshCw className="h-2.5 w-2.5" />
          {counts.modified} diubah
        </span>
      )}
      {counts.removed > 0 && (
        <span className="inline-flex items-center gap-0.5 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 font-medium text-red-700">
          <Minus className="h-3 w-3" />
          {counts.removed} dihapus
        </span>
      )}
      {counts.added === 0 && counts.modified === 0 && counts.removed === 0 && (
        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-500">
          Tidak ada perubahan item
        </span>
      )}
    </div>
  );
}

interface BudgetDiffViewProps {
  previousItems: BudgetItemSnapshot[];
  proposedItems: BudgetItemSnapshot[];
  previousTotal: number;
  proposedTotal: number;
  compact?: boolean;
}

export function BudgetDiffView({
  previousItems,
  proposedItems,
  previousTotal,
  proposedTotal,
  compact = false,
}: BudgetDiffViewProps) {
  const rows = computeBudgetDiff(previousItems, proposedItems);
  const delta = proposedTotal - previousTotal;

  return (
    <div className="space-y-3">
      {/* Ringkasan Sebelum vs Sesudah */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">
            Anggaran Sebelumnya
          </p>
          <p className="mt-0.5 text-sm font-bold text-slate-800 tabular-nums">
            {formatRupiah(previousTotal)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Usulan Baru</p>
          <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
            {formatRupiah(proposedTotal)}
          </p>
        </div>

        <div
          className={cn(
            "rounded-xl border px-3.5 py-2.5",
            delta > 0
              ? "border-amber-200 bg-amber-50/70"
              : delta < 0
                ? "border-emerald-200 bg-emerald-50/70"
                : "border-slate-200 bg-slate-50",
          )}
        >
          <p className="text-[11px] font-medium text-slate-600">
            Selisih (Delta)
          </p>
          <p
            className={cn(
              "mt-0.5 text-sm font-bold tabular-nums",
              deltaColorClass(delta),
            )}
          >
            {formatDeltaRupiah(delta)}
          </p>
        </div>
      </div>

      {/* Tabel Perbandingan Komponen */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div
          className={cn(
            "overflow-x-auto",
            compact && "max-h-64 overflow-y-auto",
          )}
        >
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Komponen Anggaran</th>
                <th className="px-3 py-2.5">Sebelum</th>
                <th className="px-3 py-2.5">Sesudah</th>
                <th className="px-3 py-2.5 text-right">Selisih Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-6 text-center text-slate-400"
                  >
                    Tidak ada komponen anggaran sebelum maupun sesudah revisi
                    (Rp 0).
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const meta = KIND_META[row.kind];
                  const activeItem = row.after ?? row.before;
                  const nameChanged =
                    row.kind === "modified" &&
                    row.before?.item_name !== row.after?.item_name;
                  const descChanged =
                    row.kind === "modified" &&
                    (row.before?.description ?? "") !==
                      (row.after?.description ?? "");

                  return (
                    <tr key={row.key} className={meta.rowClass}>
                      <td className="px-3 py-2.5 align-top whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                            meta.badgeClass,
                          )}
                        >
                          {meta.label}
                        </span>
                      </td>

                      <td className="px-3 py-2.5 align-top">
                        {nameChanged ? (
                          <div className="space-y-0.5">
                            <p className="text-slate-400 line-through">
                              {row.before?.item_name}
                            </p>
                            <p className="font-semibold text-slate-900">
                              {row.after?.item_name}
                            </p>
                          </div>
                        ) : (
                          <p
                            className={cn(
                              "font-semibold text-slate-900",
                              row.kind === "removed" &&
                                "text-red-700 line-through",
                            )}
                          >
                            {activeItem?.item_name}
                          </p>
                        )}

                        {descChanged ? (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            <span className="line-through opacity-70">
                              {row.before?.description || "(tanpa keterangan)"}
                            </span>{" "}
                            <ArrowRight className="inline h-3 w-3 text-slate-400" />{" "}
                            <span className="text-slate-700">
                              {row.after?.description || "(tanpa keterangan)"}
                            </span>
                          </p>
                        ) : (
                          activeItem?.description && (
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {activeItem.description}
                            </p>
                          )
                        )}
                      </td>

                      <td className="px-3 py-2.5 align-top whitespace-nowrap text-slate-600 tabular-nums">
                        {row.before ? (
                          <div
                            className={
                              row.kind === "removed"
                                ? "line-through opacity-80"
                                : ""
                            }
                          >
                            <p>
                              {row.before.quantity} {row.before.unit} ×{" "}
                              {formatRupiah(row.before.unit_price)}
                            </p>
                            <p className="font-semibold text-slate-700">
                              {formatRupiah(row.before.total_amount)}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-3 py-2.5 align-top whitespace-nowrap text-slate-700 tabular-nums">
                        {row.after ? (
                          <div>
                            <p>
                              {row.after.quantity} {row.after.unit} ×{" "}
                              {formatRupiah(row.after.unit_price)}
                            </p>
                            <p className="font-semibold text-slate-900">
                              {formatRupiah(row.after.total_amount)}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td
                        className={cn(
                          "px-3 py-2.5 text-right align-top font-semibold whitespace-nowrap tabular-nums",
                          deltaColorClass(row.delta),
                        )}
                      >
                        {formatDeltaRupiah(row.delta)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
