import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Eye, Gavel, Lock, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { AppShell } from "../components/AppShell";
import { ApprovalDecisionModal } from "../components/approvals/ApprovalDecisionModal";
import {
  APPROVAL_DECISION_OPTIONS,
  DecisionBadge,
} from "../components/approvals/DecisionBadge";
import { ReviewStatusBadge } from "../components/finance/ReviewStatusBadge";
import { AnimatedTabs } from "../components/ui/animated-tabs";
import { Input } from "../components/ui/input";
import {
  approvalsApi,
  type AuthUser,
  type PendingProgramItem,
  programsApi,
} from "../lib/api";
import { formatDateTimeID, formatRupiah } from "../lib/utils";

export const Route = createFileRoute("/approvals")({
  component: ApprovalsPage,
});

type ApprovalsTab = "pending" | "history";

function ApprovalsPage() {
  return (
    <AppShell
      title="Persetujuan Keimaman"
      subtitle="Tinjau antrean pengajuan Program Amal Solih beserta rekomendasi kelayakan anggaran dari Keuangan"
      allowedRoles={["keimaman", "admin"]}
    >
      {(user) => <ApprovalsContent user={user} />}
    </AppShell>
  );
}

function ApprovalsContent({ user }: { user: AuthUser }) {
  const [activeTab, setActiveTab] = useState<ApprovalsTab>("pending");
  const [hoveredStat, setHoveredStat] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [decisionTarget, setDecisionTarget] =
    useState<PendingProgramItem | null>(null);

  // Filter antrean pending
  const [pendingSearch, setPendingSearch] = useState("");
  const [pendingWorkYear, setPendingWorkYear] = useState("");
  const [pendingDivision, setPendingDivision] = useState("");

  // Filter riwayat keputusan
  const [historyDecision, setHistoryDecision] = useState("");
  const [historyWorkYear, setHistoryWorkYear] = useState("");
  const [historyDivision, setHistoryDivision] = useState("");

  const { data: refsRes } = useQuery({
    queryKey: ["programs", "references"],
    queryFn: programsApi.getReferences,
  });

  const { data: pendingRes, isLoading: loadingPending } = useQuery({
    queryKey: [
      "approvals",
      "pending",
      { pendingSearch, pendingWorkYear, pendingDivision },
    ],
    queryFn: () =>
      approvalsApi.listPending({
        search: pendingSearch || undefined,
        work_year_id: pendingWorkYear || undefined,
        division_id: pendingDivision || undefined,
      }),
  });

  const { data: historyRes, isLoading: loadingHistory } = useQuery({
    queryKey: [
      "approvals",
      "history",
      { historyDecision, historyWorkYear, historyDivision },
    ],
    queryFn: () =>
      approvalsApi.listHistory({
        decision: historyDecision || undefined,
        work_year_id: historyWorkYear || undefined,
        division_id: historyDivision || undefined,
      }),
  });

  const pendingItems = pendingRes?.data ?? [];
  const historyItems = historyRes?.data ?? [];

  const summary = useMemo(() => {
    const reviewed = pendingItems.filter(
      (p) => p.budget_review_count > 0,
    ).length;
    const totalBudget = pendingItems.reduce(
      (sum, p) => sum + p.total_budget,
      0,
    );
    return {
      totalPending: pendingItems.length,
      reviewed,
      unreviewed: pendingItems.length - reviewed,
      totalBudget,
    };
  }, [pendingItems]);

  const statCards = [
    {
      label: "Menunggu Keputusan",
      value: `${summary.totalPending} Program`,
      sub: "Urutan FIFO dari waktu diajukan",
    },
    {
      label: "Sudah Direview Keuangan",
      value: `${summary.reviewed} Program`,
      sub: "Siap diputuskan bersama catatan",
    },
    {
      label: "Belum Direview Keuangan",
      value: `${summary.unreviewed} Program`,
      sub: "Menunggu catatan kelayakan",
    },
    {
      label: "Total Anggaran Antrean",
      value: formatRupiah(summary.totalBudget),
      sub: "Akumulasi Program Amal Solih tampil",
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

      {/* Ringkasan Antrean (Aceternity Hover Cards) */}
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
                  layoutId="approvalsSummaryHover"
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
        layoutId="approvals-tabs"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            key: "pending",
            label: `Antrean Menunggu (${pendingItems.length})`,
          },
          {
            key: "history",
            label: `Riwayat Keputusan (${historyItems.length})`,
          },
        ]}
      />

      {activeTab === "pending" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-6">
                <Input
                  type="search"
                  value={pendingSearch}
                  onChange={(e) => setPendingSearch(e.target.value)}
                  placeholder="Cari kode atau nama Program Amal Solih..."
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
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Kode & Program</th>
                    <th className="px-4 py-3">Divisi & Diajukan</th>
                    <th className="px-4 py-3 text-right">Anggaran</th>
                    <th className="px-4 py-3">Review Keuangan</th>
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
                        Memuat antrean persetujuan...
                      </td>
                    </tr>
                  ) : pendingItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Tidak ada Program Amal Solih yang menunggu keputusan.
                      </td>
                    </tr>
                  ) : (
                    pendingItems.map((item) => (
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
                          <p className="font-medium text-slate-800">
                            {item.division.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatDateTimeID(item.submitted_at)}
                          </p>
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
                          {item.latest_budget_review ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <ReviewStatusBadge
                                  status={item.latest_budget_review.status}
                                />
                                <span className="text-[11px] text-slate-400">
                                  ({item.budget_review_count} catatan)
                                </span>
                              </div>
                              <p className="line-clamp-2 text-xs text-slate-600">
                                {item.latest_budget_review.notes}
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
                              Tahun Read-Only
                            </span>
                          ) : item.created_by === user.id ? (
                            <span
                              title="BR-06: Pembuat program tidak dapat menyetujui programnya sendiri"
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800"
                            >
                              <Lock className="size-3.5" />
                              Program Sendiri
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setFeedback(null);
                                setDecisionTarget(item);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:from-slate-800 hover:to-slate-700"
                            >
                              <Gavel className="size-3.5" />
                              Putuskan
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
                value={historyDecision}
                onChange={(e) => setHistoryDecision(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
              >
                <option value="">Semua Keputusan</option>
                {APPROVAL_DECISION_OPTIONS.map((opt) => (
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
                    <th className="px-4 py-3">Waktu Keputusan</th>
                    <th className="px-4 py-3">Program Amal Solih</th>
                    <th className="px-4 py-3 text-right">Anggaran</th>
                    <th className="px-4 py-3">Keputusan</th>
                    <th className="px-4 py-3">Catatan & Pemutus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loadingHistory ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Memuat riwayat keputusan...
                      </td>
                    </tr>
                  ) : historyItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Belum ada riwayat keputusan Keimaman.
                      </td>
                    </tr>
                  ) : (
                    historyItems.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                          {formatDateTimeID(entry.decided_at)}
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
                          <DecisionBadge decision={entry.decision} />
                        </td>

                        <td className="max-w-sm px-4 py-3.5">
                          <p className="text-xs text-slate-700">
                            {entry.notes || "-"}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-400">
                            Oleh {entry.approver.name} (
                            {entry.approver.role.name})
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

      {decisionTarget && (
        <ApprovalDecisionModal
          key={decisionTarget.id}
          program={decisionTarget}
          latestReview={decisionTarget.latest_budget_review}
          onClose={() => setDecisionTarget(null)}
          onSuccess={(message) => {
            setDecisionTarget(null);
            setFeedback(message);
          }}
        />
      )}
    </div>
  );
}
