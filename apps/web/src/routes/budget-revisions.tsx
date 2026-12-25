import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ClipboardCheck,
  Eye,
  Gavel,
  Lock,
  Search,
  Trash2,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { AppShell } from "../components/AppShell";
import { DiffSummaryPills } from "../components/budget-revisions/BudgetDiffView";
import { BudgetRevisionDecisionModal } from "../components/budget-revisions/BudgetRevisionDecisionModal";
import { BudgetRevisionDetailModal } from "../components/budget-revisions/BudgetRevisionDetailModal";
import { BudgetRevisionReviewModal } from "../components/budget-revisions/BudgetRevisionReviewModal";
import {
  deltaColorClass,
  formatDeltaRupiah,
  REVISION_STATUS_OPTIONS,
  RevisionStatusBadge,
} from "../components/budget-revisions/RevisionStatusBadge";
import { ReviewStatusBadge } from "../components/finance/ReviewStatusBadge";
import { AnimatedTabs } from "../components/ui/animated-tabs";
import { Input } from "../components/ui/input";
import {
  type AuthUser,
  type BudgetRevision,
  budgetRevisionsApi,
  type PendingRevisionItem,
  programsApi,
} from "../lib/api";
import { cn, formatDateTimeID, formatRupiah } from "../lib/utils";
import { ConfirmDialog } from "#/components/ui/confirm-dialog";

export const Route = createFileRoute("/budget-revisions")({
  component: BudgetRevisionsPage,
});

type RevisionsTab = "pending" | "history";

function BudgetRevisionsPage() {
  return (
    <AppShell
      title="Revisi Anggaran"
      subtitle="Pantau antrean pengajuan perubahan anggaran Program Amal Solih, perbandingan sebelum vs sesudah, dan riwayat keputusan"
    >
      {(user) => <BudgetRevisionsContent user={user} />}
    </AppShell>
  );
}

function BudgetRevisionsContent({ user }: { user: AuthUser }) {
  const queryClient = useQueryClient();
  const canViewPendingQueue = user.role.code !== "divisi";
  const canReviewFinance =
    user.role.code === "keuangan" || user.role.code === "admin";
  const canDecideKeimaman =
    user.role.code === "keimaman" || user.role.code === "admin";

  const [activeTab, setActiveTab] = useState<RevisionsTab>(
    canViewPendingQueue ? "pending" : "history",
  );
  const [hoveredStat, setHoveredStat] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [detailTarget, setDetailTarget] = useState<BudgetRevision | null>(null);
  const [reviewTarget, setReviewTarget] = useState<BudgetRevision | null>(null);
  const [decisionTarget, setDecisionTarget] = useState<BudgetRevision | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<BudgetRevision | null>(null);

  // Filter antrean pending
  const [pendingSearch, setPendingSearch] = useState("");
  const [pendingWorkYear, setPendingWorkYear] = useState("");
  const [pendingDivision, setPendingDivision] = useState("");
  const [pendingReviewed, setPendingReviewed] = useState<"" | "true" | "false">(
    "",
  );

  // Filter riwayat semua revisi
  const [historySearch, setHistorySearch] = useState("");
  const [historyStatus, setHistoryStatus] = useState("");
  const [historyWorkYear, setHistoryWorkYear] = useState("");
  const [historyDivision, setHistoryDivision] = useState("");

  const { data: refsRes } = useQuery({
    queryKey: ["programs", "references"],
    queryFn: programsApi.getReferences,
  });

  const { data: pendingRes, isLoading: loadingPending } = useQuery({
    queryKey: [
      "budget-revisions",
      "pending",
      { pendingSearch, pendingWorkYear, pendingDivision, pendingReviewed },
    ],
    queryFn: () =>
      budgetRevisionsApi.listPending({
        search: pendingSearch || undefined,
        work_year_id: pendingWorkYear || undefined,
        division_id: pendingDivision || undefined,
        reviewed: pendingReviewed || undefined,
      }),
    enabled: canViewPendingQueue,
  });

  const { data: historyRes, isLoading: loadingHistory } = useQuery({
    queryKey: [
      "budget-revisions",
      "list",
      { historySearch, historyStatus, historyWorkYear, historyDivision },
    ],
    queryFn: () =>
      budgetRevisionsApi.list({
        search: historySearch || undefined,
        status: historyStatus || undefined,
        work_year_id: historyWorkYear || undefined,
        division_id:
          user.role.code === "divisi"
            ? undefined
            : historyDivision || undefined,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => budgetRevisionsApi.remove(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["budget-revisions"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      setDetailTarget(null);
      setFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => {
      setFeedback({ type: "error", text: err.message });
    },
  });

  const pendingItems: PendingRevisionItem[] = pendingRes?.data ?? [];
  const historyItems: BudgetRevision[] = historyRes?.data ?? [];

  const isRevisionWorkYearActive = (rev: BudgetRevision) =>
    rev.program?.work_year ? rev.program.work_year.is_active : true;

  const canDeleteRevision = (rev: BudgetRevision) => {
    if (rev.status !== "pending" || !isRevisionWorkYearActive(rev))
      return false;
    if (user.role.code === "admin") return true;
    return (
      user.role.code === "divisi" &&
      Boolean(user.division_id) &&
      rev.program?.division_id === user.division_id
    );
  };

  const canDecideRevisionItem = (rev: BudgetRevision) =>
    canDecideKeimaman &&
    rev.status === "pending" &&
    isRevisionWorkYearActive(rev) &&
    rev.requested_by !== user.id;

  const canReviewRevisionItem = (rev: BudgetRevision) =>
    canReviewFinance &&
    rev.status === "pending" &&
    isRevisionWorkYearActive(rev);

  const summaryCards = useMemo(() => {
    if (canViewPendingQueue) {
      const reviewed = pendingItems.filter(
        (item) => item.review_count > 0,
      ).length;
      const totalDelta = pendingItems.reduce(
        (sum, item) => sum + item.delta,
        0,
      );
      const approvedCount = historyItems.filter(
        (item) => item.status === "approved",
      ).length;
      return [
        {
          label: "Antrean Revisi Pending",
          value: `${pendingItems.length} Revisi`,
          sub: "Urutan FIFO dari pengajuan",
        },
        {
          label: "Sudah Direview Keuangan",
          value: `${reviewed} Revisi`,
          sub: `${pendingItems.length - reviewed} belum direview`,
        },
        {
          label: "Akumulasi Delta Antrean",
          value: formatDeltaRupiah(totalDelta),
          sub: "Total selisih usulan pending",
          valueClass: deltaColorClass(totalDelta),
        },
        {
          label: "Total Disetujui",
          value: `${approvedCount} Revisi`,
          sub: "Dari riwayat revisi terfilter",
        },
      ];
    }

    const pendingOwn = historyItems.filter(
      (r) => r.status === "pending",
    ).length;
    const approvedOwn = historyItems.filter(
      (r) => r.status === "approved",
    ).length;
    const rejectedOwn = historyItems.filter(
      (r) => r.status === "rejected",
    ).length;
    return [
      {
        label: "Total Pengajuan Divisi",
        value: `${historyItems.length} Revisi`,
        sub: "Semua status revisi anggaran",
      },
      {
        label: "Menunggu Keputusan",
        value: `${pendingOwn} Revisi`,
        sub: "Sedang ditinjau Keimaman",
      },
      {
        label: "Disetujui",
        value: `${approvedOwn} Revisi`,
        sub: "Anggaran sudah diperbarui",
      },
      {
        label: "Ditolak",
        value: `${rejectedOwn} Revisi`,
        sub: "Tetap memakai anggaran lama",
      },
    ];
  }, [canViewPendingQueue, pendingItems, historyItems]);

  const confirmDelete = (rev: BudgetRevision) => {
    setDeleteTarget(rev);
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

      {/* Ringkasan (Aceternity Hover Cards) */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((card, idx) => (
          <div
            key={card.label}
            onMouseEnter={() => setHoveredStat(idx)}
            onMouseLeave={() => setHoveredStat(null)}
            className="relative p-1.5"
          >
            <AnimatePresence>
              {hoveredStat === idx && (
                <motion.span
                  layoutId="budgetRevisionsSummaryHover"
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
                  "mt-1 text-lg font-bold text-slate-900 tabular-nums",
                  "valueClass" in card ? card.valueClass : "",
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
      {canViewPendingQueue && (
        <AnimatedTabs
          layoutId="budget-revisions-tabs"
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            {
              key: "pending",
              label: `Antrean Menunggu (${pendingItems.length})`,
            },
            {
              key: "history",
              label: `Semua Riwayat (${historyItems.length})`,
            },
          ]}
        />
      )}

      {/* TAB 1: ANTREAN PENDING */}
      {canViewPendingQueue && activeTab === "pending" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Input
                  type="search"
                  value={pendingSearch}
                  onChange={(e) => setPendingSearch(e.target.value)}
                  placeholder="Cari kode, nama program, atau alasan..."
                  className="pl-9"
                />
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>

              <div className="md:col-span-3">
                <select
                  value={pendingWorkYear}
                  onChange={(e) => setPendingWorkYear(e.target.value)}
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
                  value={pendingDivision}
                  onChange={(e) => setPendingDivision(e.target.value)}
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
                  value={pendingReviewed}
                  onChange={(e) =>
                    setPendingReviewed(e.target.value as "" | "true" | "false")
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                >
                  <option value="">Semua Review</option>
                  <option value="false">Belum Direview</option>
                  <option value="true">Sudah Direview</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Program & Revisi</th>
                    <th className="px-4 py-3">Perubahan Anggaran</th>
                    <th className="px-4 py-3">Review Keuangan</th>
                    <th className="px-4 py-3">Pengaju & Waktu</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loadingPending ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Memuat antrean revisi anggaran...
                      </td>
                    </tr>
                  ) : pendingItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Tidak ada pengajuan revisi anggaran yang menunggu
                        keputusan.
                      </td>
                    </tr>
                  ) : (
                    pendingItems.map((rev) => (
                      <tr key={rev.id} className="hover:bg-slate-50/80">
                        <td className="max-w-xs px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {rev.program && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                                {rev.program.code}
                              </span>
                            )}
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              Revisi #{rev.revision_number}
                            </span>
                          </div>
                          <Link
                            to="/programs/$programId"
                            params={{ programId: rev.program_id }}
                            className="mt-1 block font-semibold text-slate-900 hover:text-sky-700"
                          >
                            {rev.program?.name ?? "-"}
                          </Link>
                          <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                            {rev.reason}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-xs tabular-nums">
                            <span className="text-slate-500">
                              {formatRupiah(rev.previous_total)}
                            </span>
                            <ArrowRight className="h-3 w-3 text-slate-400" />
                            <span className="font-bold text-slate-900">
                              {formatRupiah(rev.proposed_total)}
                            </span>
                          </div>
                          <p
                            className={cn(
                              "mt-0.5 text-xs font-semibold tabular-nums",
                              deltaColorClass(rev.delta),
                            )}
                          >
                            Delta: {formatDeltaRupiah(rev.delta)}
                          </p>
                          <DiffSummaryPills
                            previousItems={rev.previous_items}
                            proposedItems={rev.proposed_items}
                            className="mt-1.5"
                          />
                        </td>

                        <td className="max-w-xs px-4 py-3.5 align-top">
                          {rev.latest_review ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <ReviewStatusBadge
                                  status={rev.latest_review.status}
                                />
                                <span className="text-[11px] text-slate-400">
                                  ({rev.review_count})
                                </span>
                              </div>
                              <p className="line-clamp-2 text-xs text-slate-600">
                                {rev.latest_review.notes}
                              </p>
                            </div>
                          ) : (
                            <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-500">
                              Opsional / belum direview
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top text-xs whitespace-nowrap">
                          <p className="font-medium text-slate-800">
                            {rev.program?.division?.name ?? "-"}
                          </p>
                          <p className="text-slate-500">{rev.requester.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {formatDateTimeID(rev.requested_at)}
                          </p>
                        </td>

                        <td className="space-x-1.5 px-4 py-3.5 text-right align-top whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(rev)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Diff
                          </button>

                          {canReviewRevisionItem(rev) && (
                            <button
                              type="button"
                              onClick={() => {
                                setFeedback(null);
                                setReviewTarget(rev);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                            >
                              <ClipboardCheck className="size-3.5" />
                              Review
                            </button>
                          )}

                          {!isRevisionWorkYearActive(rev) ? (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-500">
                              <Lock className="size-3.5" />
                              Tahun Read-Only
                            </span>
                          ) : canDecideKeimaman &&
                            rev.requested_by === user.id ? (
                            <span
                              title="BR-06: Pengaju revisi tidak dapat memutuskan pengajuannya sendiri"
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800"
                            >
                              <Lock className="size-3.5" />
                              Pengajuan Sendiri
                            </span>
                          ) : (
                            canDecideRevisionItem(rev) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFeedback(null);
                                  setDecisionTarget(rev);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:from-slate-800 hover:to-slate-700"
                              >
                                <Gavel className="size-3.5" />
                                Putuskan
                              </button>
                            )
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SEMUA RIWAYAT */}
      {(!canViewPendingQueue || activeTab === "history") && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div
                className={cn(
                  "relative",
                  user.role.code === "divisi"
                    ? "md:col-span-6"
                    : "md:col-span-4",
                )}
              >
                <Input
                  type="search"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Cari kode, nama program, atau alasan..."
                  className="pl-9"
                />
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>

              <div className="md:col-span-3">
                <select
                  value={historyStatus}
                  onChange={(e) => setHistoryStatus(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                >
                  <option value="">Semua Status</option>
                  {REVISION_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className={
                  user.role.code === "divisi"
                    ? "md:col-span-3"
                    : "md:col-span-2"
                }
              >
                <select
                  value={historyWorkYear}
                  onChange={(e) => setHistoryWorkYear(e.target.value)}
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

              {user.role.code !== "divisi" && (
                <div className="md:col-span-3">
                  <select
                    value={historyDivision}
                    onChange={(e) => setHistoryDivision(e.target.value)}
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
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Waktu & Program</th>
                    <th className="px-4 py-3">Sebelum → Sesudah</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Ringkasan Keputusan</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loadingHistory ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Memuat riwayat revisi anggaran...
                      </td>
                    </tr>
                  ) : historyItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Belum ada pengajuan revisi anggaran yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    historyItems.map((rev) => {
                      const latestApproval = rev.approvals?.[0] ?? null;
                      return (
                        <tr key={rev.id} className="hover:bg-slate-50/80">
                          <td className="max-w-xs px-4 py-3.5 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {rev.program && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                                  {rev.program.code}
                                </span>
                              )}
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                                Revisi #{rev.revision_number}
                              </span>
                            </div>
                            <Link
                              to="/programs/$programId"
                              params={{ programId: rev.program_id }}
                              className="mt-1 block font-semibold text-slate-900 hover:text-sky-700"
                            >
                              {rev.program?.name ?? "-"}
                            </Link>
                            <p className="text-[11px] text-slate-400">
                              {rev.program?.division?.name ?? "-"} •{" "}
                              {formatDateTimeID(rev.requested_at)}
                            </p>
                          </td>

                          <td className="px-4 py-3.5 align-top whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-xs tabular-nums">
                              <span className="text-slate-500">
                                {formatRupiah(rev.previous_total)}
                              </span>
                              <ArrowRight className="h-3 w-3 text-slate-400" />
                              <span className="font-bold text-slate-900">
                                {formatRupiah(rev.proposed_total)}
                              </span>
                            </div>
                            <p
                              className={cn(
                                "mt-0.5 text-xs font-semibold tabular-nums",
                                deltaColorClass(rev.delta),
                              )}
                            >
                              {formatDeltaRupiah(rev.delta)}
                            </p>
                            <DiffSummaryPills
                              previousItems={rev.previous_items}
                              proposedItems={rev.proposed_items}
                              className="mt-1.5"
                            />
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <RevisionStatusBadge status={rev.status} />
                          </td>

                          <td className="max-w-xs px-4 py-3.5 align-top text-xs">
                            {latestApproval ? (
                              <>
                                <p className="line-clamp-2 text-slate-700">
                                  {latestApproval.notes ||
                                    "Tanpa catatan tambahan."}
                                </p>
                                <p className="mt-1 text-[11px] text-slate-400">
                                  Oleh {latestApproval.approver.name} •{" "}
                                  {formatDateTimeID(latestApproval.decided_at)}
                                </p>
                              </>
                            ) : (
                              <p className="text-slate-400">
                                Menunggu keputusan Keimaman
                              </p>
                            )}
                          </td>

                          <td className="space-x-1.5 px-4 py-3.5 text-right align-top whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setDetailTarget(rev)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Lihat Diff
                            </button>

                            {canDeleteRevision(rev) && (
                              <button
                                type="button"
                                disabled={deleteMutation.isPending}
                                onClick={() => setDeleteTarget(rev)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Hapus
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

      {/* Modal Detail Diff */}
      {detailTarget && (
        <BudgetRevisionDetailModal
          revision={detailTarget}
          canReview={canReviewRevisionItem(detailTarget)}
          canDecide={canDecideRevisionItem(detailTarget)}
          canDelete={canDeleteRevision(detailTarget)}
          isDeleting={deleteMutation.isPending}
          onClose={() => setDetailTarget(null)}
          onOpenReview={() => {
            const target = detailTarget;
            setDetailTarget(null);
            setReviewTarget(target);
          }}
          onOpenDecision={() => {
            const target = detailTarget;
            setDetailTarget(null);
            setDecisionTarget(target);
          }}
          onDelete={() => confirmDelete(detailTarget)}
        />
      )}

      {/* Modal Review Keuangan Opsional */}
      {reviewTarget && (
        <BudgetRevisionReviewModal
          key={reviewTarget.id}
          revision={reviewTarget}
          onClose={() => setReviewTarget(null)}
          onSuccess={(message) => {
            setReviewTarget(null);
            setFeedback({ type: "success", text: message });
          }}
        />
      )}

      {/* Modal Keputusan Keimaman */}
      {decisionTarget && (
        <BudgetRevisionDecisionModal
          key={decisionTarget.id}
          revision={decisionTarget}
          latestReview={
            "latest_review" in decisionTarget
              ? (decisionTarget as PendingRevisionItem).latest_review
              : decisionTarget.reviews?.[0]
          }
          onClose={() => setDecisionTarget(null)}
          onSuccess={(message) => {
            setDecisionTarget(null);
            setFeedback({ type: "success", text: message });
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        variant="danger"
        title="Hapus Pengajuan Revisi Anggaran?"
        description="Pengajuan revisi anggaran berikut akan dihapus dari antrean keputusan Keimaman."
        details={
          deleteTarget
            ? [
                {
                  label: "Program",
                  value: deleteTarget.program?.name ?? deleteTarget.program_id,
                  highlight: true,
                },
                {
                  label: "Nomor Revisi",
                  value: `Revisi #${deleteTarget.revision_number}`,
                },
                {
                  label: "Alasan",
                  value: deleteTarget.reason,
                },
              ]
            : undefined
        }
        warningText="Aksi ini tidak dapat dibatalkan. Anda perlu mengajukan revisi baru jika masih diperlukan."
        confirmLabel="Ya, Hapus Revisi"
        loadingLabel="Menghapus..."
        isLoading={deleteMutation.isPending}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (deleteTarget) {
            deleteMutation.mutate(deleteTarget.id, {
              onSettled: () => setDeleteTarget(null),
            });
          }
        }}
      />
    </div>
  );
}
