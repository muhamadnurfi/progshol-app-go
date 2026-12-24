import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, X } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import {
  type BudgetTransaction,
  financeApi,
  type ProgramBudgetSummary,
} from "../../lib/api";
import { cn, formatRupiah, toDateInputValue } from "../../lib/utils";
import { Input } from "../ui/input";
import { UtilizationBar } from "./UtilizationBar";

interface TransactionFormModalProps {
  programId: string;
  programCode?: string;
  programName?: string;
  initialSummary?: ProgramBudgetSummary;
  defaultBudgetItemId?: string;
  editingTransaction?: BudgetTransaction | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parsePositiveInt(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

function isValidReceiptURL(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      Boolean(parsed.host)
    );
  } catch {
    return false;
  }
}

export function TransactionFormModal({
  programId,
  programCode,
  programName,
  initialSummary,
  defaultBudgetItemId,
  editingTransaction = null,
  onClose,
  onSuccess,
}: TransactionFormModalProps) {
  const queryClient = useQueryClient();
  const isEditing = Boolean(editingTransaction);

  const summaryQuery = useQuery({
    queryKey: ["finance", "program-summary", programId],
    queryFn: () => financeApi.getProgramSummary(programId),
    staleTime: 0,
  });

  const summary = summaryQuery.data?.data ?? initialSummary ?? null;
  const budgetItems = useMemo(() => summary?.items ?? [], [summary]);

  const [budgetItemId, setBudgetItemId] = useState(
    editingTransaction?.budget_item_id ?? defaultBudgetItemId ?? "",
  );
  const [transactionDate, setTransactionDate] = useState(
    editingTransaction
      ? toDateInputValue(editingTransaction.transaction_date)
      : getTodayDateInput(),
  );
  const [description, setDescription] = useState(
    editingTransaction?.description ?? "",
  );
  const [amountRaw, setAmountRaw] = useState(
    editingTransaction ? String(editingTransaction.amount) : "",
  );
  const [receiptUrl, setReceiptUrl] = useState(
    editingTransaction?.receipt_url ?? "",
  );
  const [localError, setLocalError] = useState<string | null>(null);

  // Pilih komponen anggaran default saat daftar item selesai dimuat
  useEffect(() => {
    if (isEditing || budgetItems.length === 0) return;
    const stillValid = budgetItems.some(
      (it) => it.budget_item_id === budgetItemId,
    );
    if (stillValid) return;

    const preferred =
      budgetItems.find((it) => it.remaining_amount > 0) ?? budgetItems[0];
    setBudgetItemId(preferred.budget_item_id);
  }, [isEditing, budgetItems, budgetItemId]);

  const selectedItem = useMemo(
    () => budgetItems.find((it) => it.budget_item_id === budgetItemId) ?? null,
    [budgetItems, budgetItemId],
  );

  const parsedAmount = useMemo(() => parsePositiveInt(amountRaw), [amountRaw]);

  const isSameItemAsEditing = Boolean(
    editingTransaction && editingTransaction.budget_item_id === budgetItemId,
  );

  const availableRemaining = useMemo(() => {
    if (!selectedItem) return 0;
    return (
      selectedItem.remaining_amount +
      (isSameItemAsEditing && editingTransaction
        ? editingTransaction.amount
        : 0)
    );
  }, [selectedItem, isSameItemAsEditing, editingTransaction]);

  const spentExcludingCurrent = selectedItem
    ? selectedItem.budget_amount - availableRemaining
    : 0;
  const projectedSpent = spentExcludingCurrent + parsedAmount;
  const projectedRemaining = availableRemaining - parsedAmount;
  const projectedPercent =
    selectedItem && selectedItem.budget_amount > 0
      ? Math.round((projectedSpent / selectedItem.budget_amount) * 10000) / 100
      : 0;

  const isOverPagu = Boolean(selectedItem && parsedAmount > availableRemaining);
  const hasNoBudgetItems = !summaryQuery.isLoading && budgetItems.length === 0;

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        budget_item_id: budgetItemId,
        transaction_date: transactionDate,
        description: description.trim(),
        amount: parsedAmount,
        receipt_url: receiptUrl.trim(),
      };
      if (editingTransaction) {
        return financeApi.updateTransaction(editingTransaction.id, payload);
      }
      return financeApi.createTransaction(programId, payload);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["finance"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      queryClient.invalidateQueries({ queryKey: ["budget-revisions"] });
      onSuccess(res.message);
    },
    onError: (err: Error) => {
      setLocalError(err.message);
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!budgetItemId) {
      setLocalError("Pilih komponen anggaran yang direalisasikan.");
      return;
    }
    if (!transactionDate) {
      setLocalError("Tanggal transaksi wajib diisi.");
      return;
    }
    if ([...description.trim()].length < 3) {
      setLocalError("Deskripsi pengeluaran wajib diisi minimal 3 karakter.");
      return;
    }
    if (parsedAmount <= 0) {
      setLocalError("Nominal pengeluaran wajib lebih besar dari Rp 0.");
      return;
    }
    if (isOverPagu) {
      setLocalError(
        `Nominal melebihi sisa pagu komponen sebesar ${formatRupiah(parsedAmount - availableRemaining)}.`,
      );
      return;
    }
    if (!isValidReceiptURL(receiptUrl)) {
      setLocalError(
        "URL bukti nota harus diawali http:// atau https:// yang valid.",
      );
      return;
    }

    saveMutation.mutate();
  };

  const displayCode = summary?.program_code ?? programCode;
  const displayName =
    summary?.program_name ?? programName ?? "Program Amal Solih";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <motion.form
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        onSubmit={handleSubmit}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            {displayCode && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                {displayCode}
              </span>
            )}
            <h3 className="mt-1 text-lg font-bold text-slate-900">
              {isEditing
                ? "Edit Realisasi Pengeluaran"
                : "Catat Realisasi Pengeluaran"}
            </h3>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {displayName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal transaksi"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {localError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {localError}
            </div>
          )}

          {hasNoBudgetItems ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Program Amal Solih ini belum memiliki komponen anggaran. Tambahkan
              komponen terlebih dahulu melalui pengajuan Revisi Anggaran sebelum
              mencatat pengeluaran.
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="tx-budget-item"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Komponen Anggaran
                </label>
                <select
                  id="tx-budget-item"
                  required
                  value={budgetItemId}
                  onChange={(e) => {
                    setBudgetItemId(e.target.value);
                    setLocalError(null);
                  }}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                >
                  {summaryQuery.isLoading && budgetItems.length === 0 ? (
                    <option value="">Memuat komponen anggaran...</option>
                  ) : (
                    <>
                      <option value="">-- Pilih Komponen Anggaran --</option>
                      {budgetItems.map((item) => {
                        const effectiveRem =
                          item.remaining_amount +
                          (editingTransaction?.budget_item_id ===
                          item.budget_item_id
                            ? editingTransaction.amount
                            : 0);
                        return (
                          <option
                            key={item.budget_item_id}
                            value={item.budget_item_id}
                          >
                            {item.item_name} — Sisa:{" "}
                            {formatRupiah(effectiveRem)}
                          </option>
                        );
                      })}
                    </>
                  )}
                </select>
              </div>

              {/* Kartu Validasi Sisa Pagu Komponen */}
              {selectedItem && (
                <div
                  className={cn(
                    "space-y-3 rounded-xl border p-4",
                    isOverPagu
                      ? "border-red-200 bg-red-50/70"
                      : "border-slate-200 bg-slate-50/80",
                  )}
                >
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <p className="text-slate-500">Pagu Komponen</p>
                      <p className="mt-0.5 font-bold text-slate-900 tabular-nums">
                        {formatRupiah(selectedItem.budget_amount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">
                        Sisa Tersedia{" "}
                        {isSameItemAsEditing ? "(Termasuk Nilai Lama)" : ""}
                      </p>
                      <p className="mt-0.5 font-bold text-emerald-700 tabular-nums">
                        {formatRupiah(availableRemaining)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-slate-500">Proyeksi Sisa</p>
                      <p
                        className={cn(
                          "mt-0.5 font-bold tabular-nums",
                          isOverPagu ? "text-red-700" : "text-slate-900",
                        )}
                      >
                        {formatRupiah(projectedRemaining)}
                      </p>
                    </div>
                  </div>

                  <UtilizationBar
                    percent={projectedPercent}
                    isOverBudget={isOverPagu}
                    size="sm"
                  />

                  {isOverPagu && (
                    <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-white/90 px-3 py-2 text-xs text-red-700">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        Nominal melebihi sisa pagu sebesar{" "}
                        <span className="font-bold tabular-nums">
                          {formatRupiah(parsedAmount - availableRemaining)}
                        </span>
                        . Kurangi nominal atau ajukan Revisi Anggaran terlebih
                        dahulu.
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="tx-date"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Tanggal Transaksi
                  </label>
                  <Input
                    id="tx-date"
                    type="date"
                    required
                    value={transactionDate}
                    onChange={(e) => setTransactionDate(e.target.value)}
                  />
                </div>

                <div>
                  <label
                    htmlFor="tx-amount"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Nominal Pengeluaran (Rp)
                  </label>
                  <Input
                    id="tx-amount"
                    type="text"
                    inputMode="numeric"
                    required
                    value={amountRaw}
                    onChange={(e) => {
                      setAmountRaw(e.target.value.replace(/[^\d]/g, ""));
                      setLocalError(null);
                    }}
                    placeholder="Contoh: 150000"
                  />
                  <div className="mt-1 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 tabular-nums">
                      {parsedAmount > 0
                        ? formatRupiah(parsedAmount)
                        : "Bilangan bulat Rupiah tanpa desimal"}
                    </span>
                    {selectedItem && availableRemaining > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setAmountRaw(String(Math.trunc(availableRemaining)))
                        }
                        className="font-medium text-sky-700 hover:underline"
                      >
                        Pakai sisa penuh
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="tx-desc"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Deskripsi Pengeluaran (Min. 3 karakter)
                </label>
                <textarea
                  id="tx-desc"
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Pembelian snack box 100 kotak untuk kajian pekan ke-2 (Nota KW-012)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Tip: cantumkan nomor kuitansi/nota langsung di deskripsi bila
                  diperlukan untuk arsip.
                </p>
              </div>

              <div>
                <label
                  htmlFor="tx-receipt-url"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  URL Bukti Nota / Kuitansi (Opsional)
                </label>
                <Input
                  id="tx-receipt-url"
                  type="url"
                  value={receiptUrl}
                  onChange={(e) => setReceiptUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                />
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saveMutation.isPending || hasNoBudgetItems || isOverPagu}
            className="group/btn relative h-10 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-5 text-sm font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700 disabled:opacity-50"
          >
            {saveMutation.isPending
              ? "Menyimpan..."
              : isEditing
                ? "Simpan Perubahan"
                : "Simpan Pengeluaran"}
            <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            <span className="absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-linear-to-r from-transparent via-indigo-400 to-transparent opacity-0 blur-xs transition duration-500 group-hover/btn:opacity-100" />
          </button>
        </div>
      </motion.form>
    </div>
  );
}
