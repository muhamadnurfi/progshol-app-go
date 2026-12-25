import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ClipboardCheck, Eye, Lock, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { BudgetReviewModal } from "../../components/finance/BudgetReviewModal";
import {
  BUDGET_REVIEW_OPTIONS,
  ReviewStatusBadge,
} from "../../components/finance/ReviewStatusBadge";
import { ProgramStatusBadge } from "../../components/programs/ProgramStatusBadge";
import { AnimatedTabs } from "../../components/ui/animated-tabs";
import { Input } from "../../components/ui/input";
import { financeApi, programsApi, type ReviewQueueItem } from "../../lib/api";
import { formatDateTimeID, formatRupiah } from "../../lib/utils";

export const Route = createFileRoute("/finance/reviews")({
  component: FinanceReviewsPage,
});

type ReviewsTab = "queue" | "history";

function FinanceReviewsPage() {
  return (
    <AppShell
      title="Review Kelayakan Anggaran"
      subtitle="Periksa kewajaran biaya Program Amal Solih dan berikan catatan rekomendasi bagi Keimaman"
      allowedRoles={["keuangan", "admin"]}
    >
      {() => <FinanceReviewsContent />}
    </AppShell>
  );
}

function FinanceReviewsContent() {
  const [activeTab, setActiveTab] = useState<ReviewsTab>("queue");
  const [hoveredStat, setHoveredStat] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ReviewQueueItem | null>(
    null,
  );

  // Filter antrean pemeriksaan
  const [queueSearch, setQueueSearch] = useState("");
  const [queueWorkYear, setQueueWorkYear] = useState("");
  const [queueDivision, setQueueDivision] = useState("");
  const [queueStatus, setQueueStatus] = useState("");
  const [queueReviewed, setQueueReviewed] = useState<"" | "true" | "false">("");

  // Filter riwayat pemeriksaan
  const [historyStatus, setHistoryStatus] = useState("");
  const [historyWorkYear, setHistoryWorkYear] = useState("");
  const [historyDivision, setHistoryDivision] = useState("");

  const { data: refsRes } = useQuery({
    queryKey: ["programs", "references"],
    queryFn: programsApi.getReferences,
  });

  const { data: queueRes, isLoading: loadingQueue } = useQuery({
    queryKey: [
      "finance",
      "reviews",
      "queue",
      { queueSearch, queueWorkYear, queueDivision, queueStatus, queueReviewed },
    ],
    queryFn: () =>
      financeApi.listQueue({
        search: queueSearch || undefined,
        work_year_id: queueWorkYear || undefined,
        division_id: queueDivision || undefined,
        status: queueStatus || undefined,
        reviewed: queueReviewed || undefined,
      }),
  });

  const { data: historyRes, isLoading: loadingHistory } = useQuery({
    queryKey: [
      "finance",
      "reviews",
      "history",
      { historyStatus, historyWorkYear, historyDivision },
    ],
    queryFn: () =>
      financeApi.listHistory({
        status: historyStatus || undefined,
        work_year_id: historyWorkYear || undefined,
        division_id: historyDivision || undefined,
      }),
  });

  const queueItems = queueRes?.data ?? [];
  const historyItems = historyRes?.data ?? [];

  const summary = useMemo(() => {
    const unreviewed = queueItems.filter(
      (item) => item.review_count === 0,
    ).length;
    const feasible = queueItems.filter(
      (item) => item.latest_review?.status === "feasible",
    ).length;
    const clarification = queueItems.filter(
      (item) => item.latest_review?.status === "needs_clarification",
    ).length;
    return {
      totalQueue: queueItems.length,
      unreviewed,
      feasible,
      clarification,
    };
  }, [queueItems]);

  const statCards = [
    {
      label: "Antrean Pemeriksaan",
      value: `${summary.totalQueue} Program`,
      sub: "Status Diajukan s.d. Berjalan",
    },
    {
      label: "Belum Direview",
      value: `${summary.unreviewed} Program`,
      sub: "Perlu pemeriksaan awal",
    },
    {
      label: "Terakhir: Layak",
      value: `${summary.feasible} Program`,
      sub: "Rincian dinilai wajar",
    },
    {
      label: "Perlu Klarifikasi",
      value: `${summary.clarification} Program`,
      sub: "Butuh konfirmasi lanjutan",
    },
  ];

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium text-emerald-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Ringkasan Keuangan (Aceternity Hover Cards) */}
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
                  layoutId="financeReviewsSummaryHover"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.15 } }}
                  exit={{ opacity: 0, transition: { duration: 0.15 } }}
                  className="absolute inset-0 block rounded-2xl bg-slate-200/70"
                />
              )}
            </AnimatePresence>
            <div className="relative z-10 h-full rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {card.value}
              </p>
              <p className="mt-0.5 text-xs text-slate-400">{card.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Aceternity Animated Tabs */}
      <AnimatedTabs
        layoutId="finance-reviews-tabs"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { key: "queue", label: `Antrean Pemeriksaan (${queueItems.length})` },
          {
            key: "history",
            label: `Riwayat Pemeriksaan (${historyItems.length})`,
          },
        ]}
      />

      {activeTab === "queue" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Input
                  type="search"
                  value={queueSearch}
                  onChange={(e) => setQueueSearch(e.target.value)}
                  placeholder="Cari kode atau nama Program Amal Solih..."
                  className="pl-9"
                />
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>

              <div className="md:col-span-2">
                <select
                  value={queueWorkYear}
                  onChange={(e) => setQueueWorkYear(e.target.value)}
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

              <div className="md:col-span-2">
                <select
                  value={queueDivision}
                  onChange={(e) => setQueueDivision(e.target.value)}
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
                  value={queueStatus}
                  onChange={(e) => setQueueStatus(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                >
                  <option value="">Semua Status</option>
                  <option value="submitted">Diajukan</option>
                  <option value="revision">Perlu Revisi</option>
                  <option value="approved">Disetujui</option>
                  <option value="in_progress">Berjalan</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={queueReviewed}
                  onChange={(e) =>
                    setQueueReviewed(e.target.value as "" | "true" | "false")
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
                    <th className="px-4 py-3">Kode & Program</th>
                    <th className="px-4 py-3">Divisi & Status</th>
                    <th className="px-4 py-3 text-right">Anggaran</th>
                    <th className="px-4 py-3">Review Terakhir</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loadingQueue ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Memuat antrean pemeriksaan anggaran...
                      </td>
                    </tr>
                  ) : queueItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Tidak ada Program Amal Solih yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    queueItems.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                              {item.code}
                            </span>
                            <span className="text-xs text-slate-400">
                              {item.work_year.year}
                            </span>
                          </div>
                          <Link
                            to="/programs/$programId"
                            params={{ programId: item.id }}
                            className="mt-1 block font-semibold text-slate-900 hover:text-sky-700"
                          >
                            {item.name}
                          </Link>
                          <p className="mt-0.5 text-xs text-slate-500">
                            PIC: {item.pic.name}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <p className="mb-1 font-medium text-slate-800">
                            {item.division.name}
                          </p>
                          <ProgramStatusBadge status={item.status} />
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <p className="font-semibold text-slate-900">
                            {formatRupiah(item.total_budget)}
                          </p>
                          <p className="text-xs text-slate-500">
                            {item.budget_item_count} komponen
                          </p>
                        </td>

                        <td className="max-w-xs px-4 py-3.5">
                          {item.latest_review ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <ReviewStatusBadge
                                  status={item.latest_review.status}
                                />
                                <span className="text-[11px] text-slate-400">
                                  ({item.review_count} catatan)
                                </span>
                              </div>
                              <p className="line-clamp-2 text-xs text-slate-600">
                                {item.latest_review.notes}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {formatDateTimeID(
                                  item.latest_review.reviewed_at,
                                )}
                              </p>
                            </div>
                          ) : (
                            <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-500">
                              Belum direview
                            </span>
                          )}
                        </td>

                        <td className="space-x-1.5 px-4 py-3.5 text-right whitespace-nowrap">
                          <Link
                            to="/programs/$programId"
                            params={{ programId: item.id }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="size-3.5" />
                            Detail
                          </Link>
                          {!item.work_year.is_active ? (
                            <span
                              title="Tahun Amal Solih ini berstatus arsip/read-only"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-500"
                            >
                              <Lock className="size-3.5" />
                              Read-Only
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setFeedback(null);
                                setReviewTarget(item);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:from-slate-800 hover:to-slate-700"
                            >
                              <ClipboardCheck className="size-3.5" />
                              Periksa
                            </button>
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

      {activeTab === "history" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <select
                value={historyStatus}
                onChange={(e) => setHistoryStatus(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
              >
                <option value="">Semua Hasil Review</option>
                {BUDGET_REVIEW_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                value={historyWorkYear}
                onChange={(e) => setHistoryWorkYear(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
              >
                <option value="">Semua Tahun Amal Solih</option>
                {(refsRes?.data.work_years ?? []).map((wy) => (
                  <option key={wy.id} value={wy.id}>
                    {wy.year} {wy.is_active ? "(Aktif)" : ""}
                  </option>
                ))}
              </select>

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
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Waktu Review</th>
                    <th className="px-4 py-3">Program Amal Solih</th>
                    <th className="px-4 py-3 text-right">Anggaran</th>
                    <th className="px-4 py-3">Hasil</th>
                    <th className="px-4 py-3">Catatan & Pemeriksa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loadingHistory ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Memuat riwayat pemeriksaan...
                      </td>
                    </tr>
                  ) : historyItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Belum ada riwayat pemeriksaan kelayakan anggaran.
                      </td>
                    </tr>
                  ) : (
                    historyItems.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                          {formatDateTimeID(entry.reviewed_at)}
                        </td>

                        <td className="px-4 py-3.5">
                          {entry.program ? (
                            <>
                              <div className="flex items-center gap-2">
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                                  {entry.program.code}
                                </span>
                                <span className="text-xs text-slate-400">
                                  {entry.program.work_year?.year}
                                </span>
                              </div>
                              <Link
                                to="/programs/$programId"
                                params={{ programId: entry.program_id }}
                                className="mt-1 block font-semibold text-slate-900 hover:text-sky-700"
                              >
                                {entry.program.name}
                              </Link>
                              <p className="text-xs text-slate-500">
                                {entry.program.division?.name}
                              </p>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right font-semibold whitespace-nowrap text-slate-900">
                          {entry.program
                            ? formatRupiah(entry.program.total_budget)
                            : "-"}
                        </td>

                        <td className="px-4 py-3.5">
                          <ReviewStatusBadge status={entry.status} />
                        </td>

                        <td className="max-w-sm px-4 py-3.5">
                          <p className="text-xs text-slate-700">
                            {entry.notes}
                          </p>
                          {entry.recommendations && (
                            <p className="mt-1 text-xs text-slate-500">
                              <span className="font-medium text-slate-700">
                                Rekomendasi:
                              </span>{" "}
                              {entry.recommendations}
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-slate-400">
                            Oleh {entry.reviewer.name} (
                            {entry.reviewer.role.name})
                          </p>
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

      {reviewTarget && (
        <BudgetReviewModal
          key={reviewTarget.id}
          program={reviewTarget}
          onClose={() => setReviewTarget(null)}
          onSuccess={(message) => {
            setReviewTarget(null);
            setFeedback(message);
          }}
        />
      )}
    </div>
  );
}
