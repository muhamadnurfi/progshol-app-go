import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, RotateCcw, Trash2, X } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useMemo, useState } from "react";
import {
  budgetRevisionsApi,
  type Program,
  type ProgramBudget,
} from "../../lib/api";
import { cn, formatRupiah } from "../../lib/utils";
import { Input } from "../ui/input";
import { deltaColorClass, formatDeltaRupiah } from "./RevisionStatusBadge";

interface BudgetDraftRow {
  key: string;
  original_id: string | null;
  item_name: string;
  description: string;
  quantity: string;
  unit: string;
  unit_price: string;
}

interface BudgetRevisionFormModalProps {
  program: Program;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function makeKey(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function parseNonNegativeInt(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

export function BudgetRevisionFormModal({
  program,
  onClose,
  onSuccess,
}: BudgetRevisionFormModalProps) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const [rows, setRows] = useState<BudgetDraftRow[]>(() =>
    program.budgets.map((b) => ({
      key: `existing-${b.id}`,
      original_id: b.id,
      item_name: b.item_name,
      description: b.description ?? "",
      quantity: String(b.quantity),
      unit: b.unit,
      unit_price: String(b.unit_price),
    })),
  );

  const originalById = useMemo(() => {
    const map = new Map<string, ProgramBudget>();
    for (const b of program.budgets) {
      map.set(b.id, b);
    }
    return map;
  }, [program.budgets]);

  const removedOriginals = useMemo(() => {
    const keptIds = new Set(
      rows.map((r) => r.original_id).filter((id): id is string => Boolean(id)),
    );
    return program.budgets.filter((b) => !keptIds.has(b.id));
  }, [program.budgets, rows]);

  const proposedTotal = useMemo(() => {
    return rows.reduce((sum, r) => {
      return (
        sum +
        parseNonNegativeInt(r.quantity) * parseNonNegativeInt(r.unit_price)
      );
    }, 0);
  }, [rows]);

  const delta = proposedTotal - program.total_budget;

  const createMutation = useMutation({
    mutationFn: () =>
      budgetRevisionsApi.create(program.id, {
        reason: reason.trim(),
        proposed_items: rows.map((r) => ({
          id: r.original_id,
          item_name: r.item_name.trim(),
          description: r.description.trim(),
          quantity: parseNonNegativeInt(r.quantity),
          unit: r.unit.trim(),
          unit_price: parseNonNegativeInt(r.unit_price),
        })),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["budget-revisions"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      queryClient.invalidateQueries({ queryKey: ["finance"] });
      onSuccess(res.message);
    },
    onError: (err: Error) => {
      setLocalError(err.message);
    },
  });

  const addNewRow = () => {
    setRows((prev) => [
      ...prev,
      {
        key: makeKey("new"),
        original_id: null,
        item_name: "",
        description: "",
        quantity: "1",
        unit: "paket",
        unit_price: "0",
      },
    ]);
  };

  const restoreOriginal = (b: ProgramBudget) => {
    setRows((prev) => [
      ...prev,
      {
        key: `existing-${b.id}`,
        original_id: b.id,
        item_name: b.item_name,
        description: b.description ?? "",
        quantity: String(b.quantity),
        unit: b.unit,
        unit_price: String(b.unit_price),
      },
    ]);
  };

  const updateRow = (
    key: string,
    patch: Partial<Omit<BudgetDraftRow, "key" | "original_id">>,
  ) => {
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  const removeRow = (key: string) => {
    setRows((prev) => prev.filter((row) => row.key !== key));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if ([...reason.trim()].length < 5) {
      setLocalError("Alasan revisi anggaran wajib diisi minimal 5 karakter.");
      return;
    }

    for (const r of rows) {
      const nameLen = [...r.item_name.trim()].length;
      if (nameLen < 2 || nameLen > 150) {
        setLocalError(
          "Nama setiap komponen anggaran wajib 2 sampai 150 karakter.",
        );
        return;
      }
      if (parseNonNegativeInt(r.quantity) <= 0) {
        setLocalError(
          `Kuantitas untuk "${r.item_name.trim()}" wajib lebih dari 0.`,
        );
        return;
      }
      const unitLen = [...r.unit.trim()].length;
      if (unitLen < 1 || unitLen > 50) {
        setLocalError(
          `Satuan untuk "${r.item_name.trim()}" wajib diisi (maks. 50 karakter).`,
        );
        return;
      }
    }

    createMutation.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <motion.form
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        onSubmit={handleSubmit}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        {/* Header Modal */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
              {program.code}
            </span>
            <h3 className="mt-1 text-lg font-bold text-slate-900">
              Ajukan Revisi Anggaran Program Amal Solih
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {program.name} • {program.division.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form revisi anggaran"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Isi Scrollable */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {localError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {localError}
            </div>
          )}

          {/* Ringkasan Kalkulasi Real-time */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">Anggaran Saat Ini</p>
              <p className="mt-0.5 text-base font-bold text-slate-800 tabular-nums">
                {formatRupiah(program.total_budget)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Total Usulan Baru</p>
              <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                {formatRupiah(proposedTotal)}
              </p>
            </div>
            <div
              className={cn(
                "rounded-xl border p-3.5",
                delta > 0
                  ? "border-amber-200 bg-amber-50/70"
                  : delta < 0
                    ? "border-emerald-200 bg-emerald-50/70"
                    : "border-slate-200 bg-slate-50",
              )}
            >
              <p className="text-xs text-slate-600">Selisih (Delta)</p>
              <p
                className={cn(
                  "mt-0.5 text-base font-bold tabular-nums",
                  deltaColorClass(delta),
                )}
              >
                {formatDeltaRupiah(delta)}
              </p>
            </div>
          </div>

          {/* Alasan Revisi */}
          <div>
            <label
              htmlFor="revision-reason"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Alasan Pengajuan Revisi (Wajib, min. 5 karakter)
            </label>
            <textarea
              id="revision-reason"
              rows={2}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Penambahan kuota peserta dan penyesuaian harga sewa perlengkapan..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
            />
          </div>

          {/* Editor Komponen Anggaran */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  Usulan Komponen Anggaran ({rows.length} item)
                </h4>
                <p className="text-xs text-slate-500">
                  Ubah item lama langsung agar riwayat relasi transaksi tetap
                  terjaga, atau tambahkan komponen baru.
                </p>
              </div>
              <button
                type="button"
                onClick={addNewRow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Komponen Baru
              </button>
            </div>

            {rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/50 px-4 py-6 text-center text-xs text-amber-800">
                Seluruh komponen dihapus — usulan total anggaran menjadi{" "}
                <span className="font-bold">Rp 0</span>.
              </div>
            ) : (
              <div className="space-y-3">
                {rows.map((row, idx) => {
                  const qty = parseNonNegativeInt(row.quantity);
                  const price = parseNonNegativeInt(row.unit_price);
                  const subtotal = qty * price;
                  const orig = row.original_id
                    ? originalById.get(row.original_id)
                    : undefined;
                  const itemDelta = orig
                    ? subtotal - orig.total_amount
                    : subtotal;
                  const isChanged =
                    !orig ||
                    orig.item_name !== row.item_name.trim() ||
                    (orig.description ?? "") !== row.description.trim() ||
                    orig.quantity !== qty ||
                    orig.unit !== row.unit.trim() ||
                    orig.unit_price !== price;

                  return (
                    <div
                      key={row.key}
                      className={cn(
                        "rounded-xl border p-4",
                        !orig
                          ? "border-emerald-200 bg-emerald-50/40"
                          : isChanged
                            ? "border-amber-200 bg-amber-50/40"
                            : "border-slate-200 bg-slate-50/70",
                      )}
                    >
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-700">
                            Item #{idx + 1}
                          </span>
                          {!orig ? (
                            <span className="rounded-full border border-emerald-200 bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Komponen Baru
                            </span>
                          ) : isChanged ? (
                            <span className="rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Diubah ({formatDeltaRupiah(itemDelta)})
                            </span>
                          ) : (
                            <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              Tetap
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-xs font-semibold text-slate-900 tabular-nums">
                            Subtotal: {formatRupiah(subtotal)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeRow(row.key)}
                            aria-label="Hapus komponen dari usulan revisi"
                            className="rounded-md p-1 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                        <div className="md:col-span-4">
                          <label className="mb-1 block text-xs text-slate-500">
                            Nama Item
                          </label>
                          <Input
                            type="text"
                            required
                            maxLength={150}
                            value={row.item_name}
                            onChange={(e) =>
                              updateRow(row.key, { item_name: e.target.value })
                            }
                            placeholder="Nama komponen anggaran"
                          />
                        </div>

                        <div className="md:col-span-3">
                          <label className="mb-1 block text-xs text-slate-500">
                            Keterangan
                          </label>
                          <Input
                            type="text"
                            value={row.description}
                            onChange={(e) =>
                              updateRow(row.key, {
                                description: e.target.value,
                              })
                            }
                            placeholder="Catatan singkat..."
                          />
                        </div>

                        <div className="md:col-span-1">
                          <label className="mb-1 block text-xs text-slate-500">
                            Qty
                          </label>
                          <Input
                            type="text"
                            inputMode="numeric"
                            required
                            value={row.quantity}
                            onChange={(e) =>
                              updateRow(row.key, {
                                quantity: e.target.value.replace(/[^\d]/g, ""),
                              })
                            }
                            placeholder="1"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="mb-1 block text-xs text-slate-500">
                            Satuan
                          </label>
                          <Input
                            type="text"
                            required
                            maxLength={50}
                            value={row.unit}
                            onChange={(e) =>
                              updateRow(row.key, { unit: e.target.value })
                            }
                            placeholder="paket"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="mb-1 block text-xs text-slate-500">
                            Harga Satuan (Rp)
                          </label>
                          <Input
                            type="text"
                            inputMode="numeric"
                            value={row.unit_price}
                            onChange={(e) =>
                              updateRow(row.key, {
                                unit_price: e.target.value.replace(
                                  /[^\d]/g,
                                  "",
                                ),
                              })
                            }
                            placeholder="0"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Daftar Komponen Lama yang Dihapus */}
            {removedOriginals.length > 0 && (
              <div className="rounded-xl border border-red-200 bg-red-50/60 p-3.5">
                <p className="text-xs font-semibold text-red-800">
                  Komponen yang akan dihapus saat revisi disetujui (
                  {removedOriginals.length})
                </p>
                <div className="mt-2 space-y-1.5">
                  {removedOriginals.map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 px-3 py-2 text-xs"
                    >
                      <span className="text-slate-700 line-through">
                        {b.item_name} ({b.quantity} {b.unit} •{" "}
                        {formatRupiah(b.total_amount)})
                      </span>
                      <button
                        type="button"
                        onClick={() => restoreOriginal(b)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Pulihkan
                      </button>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-red-700/80">
                  Catatan: komponen yang sudah memiliki realisasi transaksi
                  tidak dapat dihapus saat Keimaman menyetujui revisi.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer Modal */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <p className="text-xs text-slate-500">
            Anggaran program tetap memakai angka lama sampai revisi disetujui
            Keimaman.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="group/btn relative h-10 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-5 text-sm font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700 disabled:opacity-50"
            >
              {createMutation.isPending
                ? "Mengirim..."
                : "Kirim Pengajuan Revisi"}
              <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
              <span className="absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-linear-to-r from-transparent via-indigo-400 to-transparent opacity-0 blur-xs transition duration-500 group-hover/btn:opacity-100" />
            </button>
          </div>
        </div>
      </motion.form>
    </div>
  );
}
