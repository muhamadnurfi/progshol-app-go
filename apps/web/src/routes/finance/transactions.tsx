import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ExternalLink,
  Eye,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { AppShell } from "../../components/AppShell";
import { TransactionFormModal } from "../../components/finance/TransactionFormModal";
import {
  formatPercentID,
  UtilizationBar,
} from "../../components/finance/UtilizationBar";
import { ProgramStatusBadge } from "../../components/programs/ProgramStatusBadge";
import { AnimatedTabs } from "../../components/ui/animated-tabs";
import { Input } from "../../components/ui/input";
import { type BudgetTransaction, financeApi, programsApi } from "../../lib/api";
import { cn, formatDateID, formatRupiah } from "../../lib/utils";
import { ConfirmDialog } from "#/components/ui/confirm-dialog";

export const Route = createFileRoute("/finance/transactions")({
  component: FinanceTransactionsPage,
});

type TransactionsTab = "overview" | "ledger";

function safeHref(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  return null;
}

function FinanceTransactionsPage() {
  return (
    <AppShell
      title="Realisasi Keuangan"
      subtitle="Pantau ringkasan serapan anggaran lintas Program Amal Solih dan kelola buku besar transaksi pengeluaran"
      allowedRoles={["keuangan", "admin"]}
    >
      {() => <FinanceTransactionsContent />}
    </AppShell>
  );
}

function FinanceTransactionsContent() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TransactionsTab>("overview");
  const [hoveredStat, setHoveredStat] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Filter tab Ringkasan Serapan
  const [ovSearch, setOvSearch] = useState("");
  const [ovWorkYear, setOvWorkYear] = useState("");
  const [ovDivision, setOvDivision] = useState("");
  const [ovStatus, setOvStatus] = useState("");

  // Filter tab Buku Besar Transaksi
  const [lgSearch, setLgSearch] = useState("");
  const [lgWorkYear, setLgWorkYear] = useState("");
  const [lgDivision, setLgDivision] = useState("");
  const [lgProgramId, setLgProgramId] = useState("");
  const [lgBudgetItemId, setLgBudgetItemId] = useState("");
  const [lgStartDate, setLgStartDate] = useState("");
  const [lgEndDate, setLgEndDate] = useState("");

  // State modal Catat / Edit
  const [createTarget, setCreateTarget] = useState<{
    programId: string;
    programCode: string;
    programName: string;
  } | null>(null);
  const [editingTx, setEditingTx] = useState<BudgetTransaction | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean;
    tx: BudgetTransaction | null;
  }>({ open: false, tx: null });

  const { data: refsRes } = useQuery({
    queryKey: ["programs", "references"],
    queryFn: programsApi.getReferences,
  });

  const { data: allOverviewForFilterRes } = useQuery({
    queryKey: ["finance", "realizations", "overview-options"],
    queryFn: () => financeApi.listRealizationOverview({}),
  });

  const { data: overviewRes, isLoading: loadingOverview } = useQuery({
    queryKey: [
      "finance",
      "realizations",
      "overview",
      { ovSearch, ovWorkYear, ovDivision, ovStatus },
    ],
    queryFn: () =>
      financeApi.listRealizationOverview({
        search: ovSearch || undefined,
        work_year_id: ovWorkYear || undefined,
        division_id: ovDivision || undefined,
        status: ovStatus || undefined,
      }),
  });

  const { data: selectedProgramSummaryRes } = useQuery({
    queryKey: ["finance", "program-summary", lgProgramId],
    queryFn: () => financeApi.getProgramSummary(lgProgramId),
    enabled: Boolean(lgProgramId),
  });

  const { data: ledgerRes, isLoading: loadingLedger } = useQuery({
    queryKey: [
      "finance",
      "transactions",
      "ledger",
      {
        lgSearch,
        lgWorkYear,
        lgDivision,
        lgProgramId,
        lgBudgetItemId,
        lgStartDate,
        lgEndDate,
      },
    ],
    queryFn: () =>
      financeApi.listAllTransactions({
        search: lgSearch || undefined,
        work_year_id: lgWorkYear || undefined,
        division_id: lgDivision || undefined,
        program_id: lgProgramId || undefined,
        budget_item_id: lgBudgetItemId || undefined,
        start_date: lgStartDate || undefined,
        end_date: lgEndDate || undefined,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (txId: string) => financeApi.deleteTransaction(txId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["finance"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      queryClient.invalidateQueries({ queryKey: ["budget-revisions"] });
      setDeleteDialog((prev) => ({ ...prev, open: false }));
      setFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => {
      setDeleteDialog((prev) => ({ ...prev, open: false }));
      setFeedback({ type: "error", text: err.message });
    },
  });

  const overviewItems = overviewRes?.data ?? [];
  const overviewMeta = overviewRes?.meta;
  const ledgerItems = ledgerRes?.data ?? [];
  const ledgerMeta = ledgerRes?.meta;
  const programFilterOptions = allOverviewForFilterRes?.data ?? [];
  const budgetItemFilterOptions = selectedProgramSummaryRes?.data.items ?? [];

  const statCards = [
    {
      label: "Total Pagu Program",
      value: formatRupiah(overviewMeta?.grand_total_budget ?? 0),
      sub: `${overviewMeta?.total_programs ?? 0} Program Amal Solih tampil`,
      valueClass: "text-slate-900",
    },
    {
      label: "Total Terealisasi",
      value: formatRupiah(overviewMeta?.grand_total_spent ?? 0),
      sub: `${overviewMeta?.total_transactions ?? 0} transaksi tercatat`,
      valueClass: "text-sky-700",
    },
    {
      label: "Sisa Pagu Keseluruhan",
      value: formatRupiah(overviewMeta?.grand_total_remain ?? 0),
      sub:
        (overviewMeta?.grand_total_remain ?? 0) < 0
          ? "Melebihi pagu!"
          : "Tersedia untuk realisasi",
      valueClass:
        (overviewMeta?.grand_total_remain ?? 0) < 0
          ? "text-red-700"
          : "text-emerald-700",
    },
    {
      label: "Rata-rata Serapan",
      value: formatPercentID(overviewMeta?.utilization_percent ?? 0),
      sub: "Rasio realisasi terhadap pagu",
      valueClass: "text-slate-900",
    },
  ];

  const isWritableStatus = (status?: string) =>
    status === "approved" || status === "in_progress";

  const confirmDelete = (tx: BudgetTransaction) => {
    setFeedback(null);
    setDeleteDialog({ open: true, tx });
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={cn(
            "flex items-center justify-between rounded-xl border px-4 py-3 text-sm",
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700",
          )}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium underline opacity-80 hover:opacity-100"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Ringkasan Lintas Program (Aceternity Hover Cards) */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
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
                  layoutId="financeTransactionsSummaryHover"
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

      {/* Animated Tabs */}
      <AnimatedTabs
        layoutId="finance-transactions-tabs"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            key: "overview",
            label: `Ringkasan Serapan (${overviewItems.length})`,
          },
          {
            key: "ledger",
            label: `Buku Besar Transaksi (${ledgerItems.length})`,
          },
        ]}
      />

      {/* TAB 1: RINGKASAN SERAPAN PROGRAM */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Input
                  type="search"
                  value={ovSearch}
                  onChange={(e) => setOvSearch(e.target.value)}
                  placeholder="Cari kode atau nama Program Amal Solih..."
                  className="pl-9"
                />
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>

              <div className="md:col-span-3">
                <select
                  value={ovWorkYear}
                  onChange={(e) => setOvWorkYear(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                >
                  <option value="">Semua Tahun Amal Solih</option>
                  {(refsRes?.data.work_years ?? []).map((wy) => (
                    <option key={wy.id} value={wy.id}>
                      {wy.year} {wy.is_active ? "(Aktif)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={ovDivision}
                  onChange={(e) => setOvDivision(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                >
                  <option value="">Semua Divisi</option>
                  {(refsRes?.data.divisions ?? []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={ovStatus}
                  onChange={(e) => setOvStatus(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                >
                  <option value="">Semua Status</option>
                  <option value="approved">Disetujui</option>
                  <option value="in_progress">Berjalan</option>
                  <option value="completed">Selesai</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Program Amal Solih</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Pagu</th>
                    <th className="px-4 py-3 text-right">Terealisasi</th>
                    <th className="px-4 py-3 text-right">Sisa Pagu</th>
                    <th className="w-44 px-4 py-3">Serapan</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loadingOverview ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Memuat ringkasan serapan anggaran...
                      </td>
                    </tr>
                  ) : overviewItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Belum ada Program Amal Solih berstatus Disetujui,
                        Berjalan, atau Selesai yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    overviewItems.map((item) => {
                      const canAddTx =
                        item.work_year_is_active &&
                        isWritableStatus(item.program_status);
                      return (
                        <tr
                          key={item.program_id}
                          className="hover:bg-slate-50/80"
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                                {item.program_code}
                              </span>
                              <span className="text-xs text-slate-400">
                                {item.work_year}
                              </span>
                            </div>
                            <Link
                              to="/programs/$programId"
                              params={{ programId: item.program_id }}
                              className="mt-1 block font-semibold text-slate-900 hover:text-sky-700"
                            >
                              {item.program_name}
                            </Link>
                            <p className="text-xs text-slate-500">
                              {item.division_name} • PIC: {item.pic_name}
                            </p>
                          </td>

                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <ProgramStatusBadge status={item.program_status} />
                            <p className="mt-1 text-[11px] text-slate-400">
                              {item.transaction_count} transaksi
                            </p>
                          </td>

                          <td className="px-4 py-3.5 text-right whitespace-nowrap text-slate-700 tabular-nums">
                            {formatRupiah(item.total_budget)}
                          </td>

                          <td className="px-4 py-3.5 text-right font-medium whitespace-nowrap text-sky-700 tabular-nums">
                            {formatRupiah(item.total_spent)}
                          </td>

                          <td
                            className={cn(
                              "px-4 py-3.5 text-right font-semibold whitespace-nowrap tabular-nums",
                              item.is_over_budget
                                ? "text-red-700"
                                : item.total_remaining === 0
                                  ? "text-slate-500"
                                  : "text-emerald-700",
                            )}
                          >
                            {formatRupiah(item.total_remaining)}
                          </td>

                          <td className="px-4 py-3.5">
                            <UtilizationBar
                              percent={item.utilization_percent}
                              isOverBudget={item.is_over_budget}
                            />
                          </td>

                          <td className="space-x-1.5 px-4 py-3.5 text-right whitespace-nowrap">
                            <Link
                              to="/programs/$programId"
                              params={{ programId: item.program_id }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Detail
                            </Link>
                            {!item.work_year_is_active && (
                              <span
                                title="Tahun Amal Solih ini berstatus arsip/read-only"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2 py-1.5 text-xs font-medium text-slate-500"
                              >
                                <Lock className="size-3" />
                                Read-Only
                              </span>
                            )}
                            {canAddTx && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFeedback(null);
                                  setEditingTx(null);
                                  setCreateTarget({
                                    programId: item.program_id,
                                    programCode: item.program_code,
                                    programName: item.program_name,
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:from-slate-800 hover:to-slate-700"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Catat
                              </button>
                            )}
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
      )}

      {/* TAB 2: BUKU BESAR TRANSAKSI */}
      {activeTab === "ledger" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Input
                  type="search"
                  value={lgSearch}
                  onChange={(e) => setLgSearch(e.target.value)}
                  placeholder="Cari deskripsi, program, atau komponen..."
                  className="pl-9"
                />
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>

              <div className="md:col-span-2">
                <select
                  value={lgWorkYear}
                  onChange={(e) => setLgWorkYear(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                >
                  <option value="">Semua Tahun</option>
                  {(refsRes?.data.work_years ?? []).map((wy) => (
                    <option key={wy.id} value={wy.id}>
                      {wy.year} {wy.is_active ? "(Aktif)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={lgDivision}
                  onChange={(e) => setLgDivision(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                >
                  <option value="">Semua Divisi</option>
                  {(refsRes?.data.divisions ?? []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={lgProgramId}
                  onChange={(e) => {
                    setLgProgramId(e.target.value);
                    setLgBudgetItemId("");
                  }}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                >
                  <option value="">Semua Program Amal Solih</option>
                  {programFilterOptions.map((p) => (
                    <option key={p.program_id} value={p.program_id}>
                      {p.program_code} — {p.program_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4">
                <select
                  disabled={!lgProgramId}
                  value={lgBudgetItemId}
                  onChange={(e) => setLgBudgetItemId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">
                    {lgProgramId
                      ? "Semua Komponen Anggaran"
                      : "Pilih program untuk filter komponen"}
                  </option>
                  {budgetItemFilterOptions.map((item) => (
                    <option
                      key={item.budget_item_id}
                      value={item.budget_item_id}
                    >
                      {item.item_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <Input
                  type="date"
                  aria-label="Filter tanggal mulai"
                  value={lgStartDate}
                  onChange={(e) => setLgStartDate(e.target.value)}
                />
              </div>

              <div className="md:col-span-3">
                <Input
                  type="date"
                  aria-label="Filter tanggal selesai"
                  value={lgEndDate}
                  onChange={(e) => setLgEndDate(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-end md:col-span-2">
                <button
                  type="button"
                  onClick={() => {
                    setLgSearch("");
                    setLgWorkYear("");
                    setLgDivision("");
                    setLgProgramId("");
                    setLgBudgetItemId("");
                    setLgStartDate("");
                    setLgEndDate("");
                  }}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Reset Filter
                </button>
              </div>
            </div>
          </div>

          {/* Ringkasan Total Buku Besar Terfilter */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
            <span className="text-xs font-medium text-slate-300">
              Total Buku Besar Terfilter ({ledgerMeta?.total_transactions ?? 0}{" "}
              transaksi)
            </span>
            <span className="text-base font-bold tabular-nums">
              {formatRupiah(ledgerMeta?.total_amount ?? 0)}
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Program Amal Solih</th>
                    <th className="px-4 py-3">Komponen & Deskripsi</th>
                    <th className="px-4 py-3">Bukti Nota</th>
                    <th className="px-4 py-3 text-right">Nominal</th>
                    <th className="px-4 py-3">Pencatat</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loadingLedger ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Memuat buku besar transaksi...
                      </td>
                    </tr>
                  ) : ledgerItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Belum ada transaksi pengeluaran yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    ledgerItems.map((tx) => {
                      const receiptLink = safeHref(tx.receipt_url);
                      const workYearActive = tx.program?.work_year
                        ? tx.program.work_year.is_active
                        : true;
                      const canEditOrDelete =
                        workYearActive && isWritableStatus(tx.program?.status);

                      return (
                        <tr key={tx.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3.5 text-xs whitespace-nowrap text-slate-600 tabular-nums">
                            {formatDateID(tx.transaction_date)}
                          </td>

                          <td className="px-4 py-3.5">
                            {tx.program ? (
                              <>
                                <div className="flex items-center gap-1.5">
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                                    {tx.program.code}
                                  </span>
                                  <span className="text-xs text-slate-400">
                                    {tx.program.work_year?.year}
                                  </span>
                                </div>
                                <Link
                                  to="/programs/$programId"
                                  params={{ programId: tx.program_id }}
                                  className="mt-1 block font-semibold text-slate-900 hover:text-sky-700"
                                >
                                  {tx.program.name}
                                </Link>
                                <p className="text-xs text-slate-500">
                                  {tx.program.division?.name}
                                </p>
                              </>
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </td>

                          <td className="max-w-xs px-4 py-3.5">
                            <span className="inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                              {tx.budget_item?.item_name ?? "Komponen"}
                            </span>
                            <p className="mt-1 text-sm text-slate-800">
                              {tx.description}
                            </p>
                          </td>

                          <td className="px-4 py-3.5 whitespace-nowrap text-xs">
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

                          <td className="px-4 py-3.5 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                            {formatRupiah(tx.amount)}
                          </td>

                          <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                            <p className="font-medium text-slate-800">
                              {tx.recorder.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {tx.recorder.role.name}
                            </p>
                          </td>

                          <td className="space-x-1.5 px-4 py-3.5 text-right whitespace-nowrap">
                            {canEditOrDelete ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFeedback(null);
                                    setCreateTarget(null);
                                    setEditingTx(tx);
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
                              </>
                            ) : (
                              <span className="text-xs text-slate-400">
                                Terkunci
                              </span>
                            )}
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
      )}

      {/* Modal Catat Transaksi dari Ringkasan Serapan */}
      {createTarget && (
        <TransactionFormModal
          key={`create-${createTarget.programId}`}
          programId={createTarget.programId}
          programCode={createTarget.programCode}
          programName={createTarget.programName}
          onClose={() => setCreateTarget(null)}
          onSuccess={(message) => {
            setCreateTarget(null);
            setFeedback({ type: "success", text: message });
          }}
        />
      )}

      {/* Modal Edit Transaksi dari Buku Besar */}
      {editingTx && (
        <TransactionFormModal
          key={`edit-${editingTx.id}`}
          programId={editingTx.program_id}
          programCode={editingTx.program?.code}
          programName={editingTx.program?.name}
          editingTransaction={editingTx}
          onClose={() => setEditingTx(null)}
          onSuccess={(message) => {
            setEditingTx(null);
            setFeedback({ type: "success", text: message });
          }}
        />
      )}

      {/* Dialog Konfirmasi Hapus Transaksi */}
      <ConfirmDialog
        open={deleteDialog.open}
        variant="danger"
        title="Hapus Transaksi Pengeluaran?"
        description="Data transaksi berikut akan dihapus permanen dari buku besar Program Amal Solih."
        details={
          deleteDialog.tx
            ? [
                {
                  label: "Tanggal",
                  value: formatDateID(deleteDialog.tx.transaction_date),
                },
                {
                  label: "Program",
                  value: deleteDialog.tx.program
                    ? `${deleteDialog.tx.program.code} — ${deleteDialog.tx.program.name}`
                    : "-",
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
        warningText="Sisa pagu komponen anggaran akan dikembalikan otomatis sebesar nominal transaksi, dan aksi ini tercatat di audit log."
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
