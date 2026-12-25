import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ExternalLink,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import {
  type AuthUser,
  type BudgetTransaction,
  financeApi,
  type Program,
} from "../../lib/api";
import { cn, formatDateID, formatRupiah } from "../../lib/utils";
import { Input } from "../ui/input";
import { TransactionFormModal } from "./TransactionFormModal";
import { UtilizationBar } from "./UtilizationBar";
import { ConfirmDialog } from "../ui/confirm-dialog";

interface ProgramRealizationSectionProps {
  user: AuthUser;
  program: Program;
  onFeedback: (feedback: { type: "success" | "error"; text: string }) => void;
}

function safeHref(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  return null;
}

export function ProgramRealizationSection({
  user,
  program,
  onFeedback,
}: ProgramRealizationSectionProps) {
  const queryClient = useQueryClient();
  const [hoveredStat, setHoveredStat] = useState<number | null>(null);

  const [filterItemId, setFilterItemId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [search, setSearch] = useState("");

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [defaultBudgetItemId, setDefaultBudgetItemId] = useState<
    string | undefined
  >(undefined);
  const [editingTx, setEditingTx] = useState<BudgetTransaction | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean;
    tx: BudgetTransaction | null;
  }>({ open: false, tx: null });

  const isFinanceOrAdmin =
    user.role.code === "keuangan" || user.role.code === "admin";
  const isWritableStatus =
    !program.is_archived &&
    program.work_year.is_active &&
    (program.status === "approved" || program.status === "in_progress");
  const canWrite = isFinanceOrAdmin && isWritableStatus;

  const { data: txRes, isLoading } = useQuery({
    queryKey: [
      "finance",
      "program-transactions",
      program.id,
      { filterItemId, startDate, endDate, search },
    ],
    queryFn: () =>
      financeApi.listProgramTransactions(program.id, {
        budget_item_id: filterItemId || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        search: search || undefined,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (txId: string) => financeApi.deleteTransaction(txId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["finance"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      queryClient.invalidateQueries({ queryKey: ["budget-revisions"] });
      setDeleteDialog((prev) => ({ ...prev, open: false }));
      onFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => {
      setDeleteDialog((prev) => ({ ...prev, open: false }));
      onFeedback({ type: "error", text: err.message });
    },
  });

  const summary = txRes?.summary ?? null;
  const transactions = txRes?.data ?? [];

  const statCards = [
    {
      label: "Total Pagu Anggaran",
      value: formatRupiah(summary?.total_budget ?? program.total_budget),
      sub: `${summary?.items.length ?? program.budgets.length} komponen anggaran`,
      valueClass: "text-slate-900",
    },
    {
      label: "Sudah Terealisasi",
      value: formatRupiah(summary?.total_spent ?? 0),
      sub: `${summary?.transaction_count ?? 0} transaksi tercatat`,
      valueClass: "text-sky-700",
    },
    {
      label: "Sisa Pagu Tersedia",
      value: formatRupiah(summary?.total_remaining ?? program.total_budget),
      sub: summary?.is_over_budget ? "Melebihi pagu!" : "Saldo aman dipakai",
      valueClass: summary?.is_over_budget ? "text-red-700" : "text-emerald-700",
    },
  ];

  const openCreateModal = (itemId?: string) => {
    setDefaultBudgetItemId(itemId);
    setEditingTx(null);
    setShowCreateModal(true);
  };

  const confirmDelete = (tx: BudgetTransaction) => {
    setDeleteDialog({ open: true, tx });
  };

  return (
    <div className="space-y-5">
      {/* Header & Aksi */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Realisasi & Sisa Pagu Anggaran
          </h3>
          <p className="text-xs text-slate-500">
            {!program.work_year.is_active
              ? `Tahun Amal Solih ${program.work_year.year} berstatus arsip/read-only sehingga pencatatan realisasi dikunci.`
              : isWritableStatus
                ? "Pengeluaran dicatat oleh Keuangan per komponen anggaran dan dibatasi sesuai sisa pagu."
                : "Pencatatan transaksi hanya aktif saat Program Amal Solih berstatus Disetujui atau Berjalan."}
          </p>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={() => openCreateModal(undefined)}
            className="group/btn relative inline-flex items-center gap-1.5 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Catat Pengeluaran
            <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
          </button>
        )}
      </div>

      {/* Kartu Ringkasan (Aceternity Hover Cards) */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {statCards.map((card, idx) => (
          <div
            key={card.label}
            onMouseEnter={() => setHoveredStat(idx)}
            onMouseLeave={() => setHoveredStat(null)}
            className="relative p-1.5"
          >
            <AnimatePresence>
              {hoveredStat === idx && (
                <motion.span
                  layoutId="programRealizationStatHover"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.15 } }}
                  exit={{ opacity: 0, transition: { duration: 0.15 } }}
                  className="absolute inset-0 block rounded-2xl bg-slate-200/70"
                />
              )}
            </AnimatePresence>
            <div className="relative z-10 h-full rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <p
                className={cn(
                  "mt-1 text-lg font-bold tabular-nums",
                  card.valueClass,
                )}
              >
                {card.value}
              </p>
              <p className="mt-0.5 text-xs text-slate-400">{card.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Bar Serapan Total Program */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-medium text-slate-600">
            Persentase Serapan Total Program
          </span>
          <span className="text-slate-500 tabular-nums">
            {formatRupiah(summary?.total_spent ?? 0)} /{" "}
            {formatRupiah(summary?.total_budget ?? program.total_budget)}
          </span>
        </div>
        <UtilizationBar
          percent={summary?.utilization_percent ?? 0}
          isOverBudget={summary?.is_over_budget ?? false}
          size="md"
        />
      </div>

      {/* Tabel Sisa Pagu per Komponen Anggaran */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3">
          <h4 className="text-xs font-semibold text-slate-700 uppercase">
            Serapan per Komponen Anggaran
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Komponen</th>
                <th className="px-4 py-3 text-right">Pagu</th>
                <th className="px-4 py-3 text-right">Terealisasi</th>
                <th className="px-4 py-3 text-right">Sisa Pagu</th>
                <th className="w-48 px-4 py-3">Serapan</th>
                {canWrite && <th className="px-4 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {!summary || summary.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={canWrite ? 6 : 5}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    {isLoading
                      ? "Memuat ringkasan komponen anggaran..."
                      : "Belum ada komponen anggaran pada Program Amal Solih ini."}
                  </td>
                </tr>
              ) : (
                summary.items.map((item) => (
                  <tr
                    key={item.budget_item_id}
                    className="hover:bg-slate-50/80"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {item.item_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.quantity} {item.unit} ×{" "}
                        {formatRupiah(item.unit_price)} •{" "}
                        {item.transaction_count} transaksi
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap text-slate-700 tabular-nums">
                      {formatRupiah(item.budget_amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium whitespace-nowrap text-sky-700 tabular-nums">
                      {formatRupiah(item.spent_amount)}
                    </td>
                    <td
                      className={cn(
                        "px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums",
                        item.is_over_budget
                          ? "text-red-700"
                          : item.remaining_amount === 0
                            ? "text-slate-500"
                            : "text-emerald-700",
                      )}
                    >
                      {formatRupiah(item.remaining_amount)}
                    </td>
                    <td className="px-4 py-3">
                      <UtilizationBar
                        percent={item.utilization_percent}
                        isOverBudget={item.is_over_budget}
                      />
                    </td>
                    {canWrite && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={item.remaining_amount <= 0}
                          onClick={() => openCreateModal(item.budget_item_id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="h-3 w-3" />
                          Catat
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filter Daftar Transaksi */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari deskripsi pengeluaran..."
              className="pl-9"
            />
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>

          <div className="md:col-span-4">
            <select
              value={filterItemId}
              onChange={(e) => setFilterItemId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
            >
              <option value="">Semua Komponen Anggaran</option>
              {(summary?.items ?? []).map((item) => (
                <option key={item.budget_item_id} value={item.budget_item_id}>
                  {item.item_name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <Input
              type="date"
              aria-label="Filter tanggal mulai"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div className="md:col-span-2">
            <Input
              type="date"
              aria-label="Filter tanggal selesai"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Tabel Riwayat Transaksi Pengeluaran */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 uppercase">
            <Receipt className="h-3.5 w-3.5 text-slate-400" />
            Riwayat Transaksi ({transactions.length})
          </h4>
          {(filterItemId || startDate || endDate || search) && (
            <button
              type="button"
              onClick={() => {
                setFilterItemId("");
                setStartDate("");
                setEndDate("");
                setSearch("");
              }}
              className="text-xs font-medium text-sky-700 hover:underline"
            >
              Reset filter
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Komponen & Deskripsi</th>
                <th className="px-4 py-3">Bukti Nota</th>
                <th className="px-4 py-3 text-right">Nominal</th>
                <th className="px-4 py-3">Pencatat</th>
                {canWrite && <th className="px-4 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={canWrite ? 6 : 5}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Memuat riwayat transaksi pengeluaran...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={canWrite ? 6 : 5}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Belum ada transaksi pengeluaran yang sesuai filter.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => {
                  const receiptLink = safeHref(tx.receipt_url);
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-slate-600 tabular-nums">
                        {formatDateID(tx.transaction_date)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                          {tx.budget_item?.item_name ?? "Komponen"}
                        </span>
                        <p className="mt-1 text-sm text-slate-800">
                          {tx.description}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs">
                        {receiptLink ? (
                          <a
                            href={receiptLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-1 font-medium text-sky-700 hover:bg-sky-100"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Lihat Nota
                          </a>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                        {formatRupiah(tx.amount)}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-slate-600">
                        <p className="font-medium text-slate-800">
                          {tx.recorder.name}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {tx.recorder.role.name}
                        </p>
                      </td>
                      {canWrite && (
                        <td className="space-x-1.5 px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTx(tx);
                              setShowCreateModal(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={deleteMutation.isPending}
                            onClick={() => confirmDelete(tx)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            Hapus
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Catat / Edit Pengeluaran */}
      {showCreateModal && (
        <TransactionFormModal
          key={editingTx?.id ?? `new-${defaultBudgetItemId ?? "default"}`}
          programId={program.id}
          programCode={program.code}
          programName={program.name}
          initialSummary={summary ?? undefined}
          defaultBudgetItemId={defaultBudgetItemId}
          editingTransaction={editingTx}
          onClose={() => {
            setShowCreateModal(false);
            setEditingTx(null);
          }}
          onSuccess={(message) => {
            setShowCreateModal(false);
            setEditingTx(null);
            onFeedback({ type: "success", text: message });
          }}
        />
      )}

      <ConfirmDialog
        open={deleteDialog.open}
        variant="danger"
        title="Hapus Transaksi Pengeluaran?"
        description="Data transaksi berikut akan dihapus permanen dari realisasi Program Amal Solih."
        details={
          deleteDialog.tx
            ? [
                {
                  label: "Tanggal",
                  value: formatDateID(deleteDialog.tx.transaction_date),
                },
                {
                  label: "Komponen",
                  value: deleteDialog.tx.budget_item?.item_name ?? "-",
                },
                {
                  label: "Deskripsi",
                  value: deleteDialog.tx.description,
                },
                {
                  label: "Nominal",
                  value: formatRupiah(deleteDialog.tx.amount),
                  highlight: true,
                },
              ]
            : undefined
        }
        warningText="Sisa pagu komponen anggaran akan dikembalikan otomatis dan tercatat di audit log."
        confirmLabel="Ya, Hapus Transaksi"
        loadingLabel="Menghapus..."
        isLoading={deleteMutation.isPending}
        onCancel={() => {
          if (!deleteMutation.isPending) {
            setDeleteDialog((prev) => ({ ...prev, open: false }));
          }
        }}
        onConfirm={() => {
          if (deleteDialog.tx) {
            deleteMutation.mutate(deleteDialog.tx.id);
          }
        }}
      />
    </div>
  );
}
