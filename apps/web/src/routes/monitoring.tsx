import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ClipboardEdit,
  ExternalLink,
  Eye,
  Lock,
  Search,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { AppShell } from "../components/AppShell";
import { EvaluationFormModal } from "../components/monitoring/EvaluationFormModal";
import {
  EVALUATION_STATUS_OPTIONS,
  EvaluationStatusBadge,
  ProgressBar,
  safeExternalHref,
} from "../components/monitoring/MonitoringBadges";
import { ProgressFormModal } from "../components/monitoring/ProgressFormModal";
import { ProgramStatusBadge } from "../components/programs/ProgramStatusBadge";
import { AnimatedTabs } from "../components/ui/animated-tabs";
import { Input } from "../components/ui/input";
import {
  type AuthUser,
  type EvaluationStatus,
  monitoringApi,
  type MonitoringOverviewItem,
  type ProgramEvaluation,
  programsApi,
} from "../lib/api";
import { cn, formatDateID, formatDateTimeID, formatRupiah } from "../lib/utils";

export const Route = createFileRoute("/monitoring")({
  component: MonitoringPage,
});

type MonitoringTab = "overview" | "evaluations";

function MonitoringPage() {
  return (
    <AppShell
      title="Monitoring & Evaluasi"
      subtitle="Pantau progres pelaksanaan Program Amal Solih (0–100%), kendala lapangan, dan evaluasi akhir"
    >
      {(user) => <MonitoringContent user={user} />}
    </AppShell>
  );
}

function MonitoringContent({ user }: { user: AuthUser }) {
  const [activeTab, setActiveTab] = useState<MonitoringTab>("overview");
  const [hoveredStat, setHoveredStat] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Filter tab Monitoring Progres
  const [ovSearch, setOvSearch] = useState("");
  const [ovWorkYear, setOvWorkYear] = useState("");
  const [ovDivision, setOvDivision] = useState("");
  const [ovStatus, setOvStatus] = useState("");
  const [ovEvalStatus, setOvEvalStatus] = useState<EvaluationStatus | "">("");

  // Filter tab Daftar Evaluasi
  const [evSearch, setEvSearch] = useState("");
  const [evWorkYear, setEvWorkYear] = useState("");
  const [evDivision, setEvDivision] = useState("");
  const [evStatus, setEvStatus] = useState<EvaluationStatus | "">("");

  // Target Modal
  const [progressTarget, setProgressTarget] =
    useState<MonitoringOverviewItem | null>(null);
  const [evalTarget, setEvalTarget] = useState<{
    programId: string;
    programCode?: string;
    programName?: string;
    totalBudget?: number;
    totalSpent?: number;
    initialEvaluation?: ProgramEvaluation | null;
  } | null>(null);

  const canEvaluateOverviewItem = (item: MonitoringOverviewItem) => {
    if (item.program_status !== "completed" || !item.work_year_is_active) {
      return false;
    }
    if (user.role.code === "keimaman" || user.role.code === "admin") {
      return true;
    }
    return (
      user.role.code === "divisi" &&
      Boolean(user.division_id) &&
      item.division_id === user.division_id
    );
  };

  const canEvaluateRecord = (ev: ProgramEvaluation) => {
    const wyActive = ev.program?.work_year
      ? ev.program.work_year.is_active
      : true;
    if (!wyActive || ev.program?.is_archived) return false;
    if (user.role.code === "keimaman" || user.role.code === "admin") {
      return true;
    }
    return (
      user.role.code === "divisi" &&
      Boolean(user.division_id) &&
      ev.program?.division_id === user.division_id
    );
  };

  const { data: refsRes } = useQuery({
    queryKey: ["programs", "references"],
    queryFn: programsApi.getReferences,
  });

  const { data: overviewRes, isLoading: loadingOverview } = useQuery({
    queryKey: [
      "monitoring",
      "overview",
      { ovSearch, ovWorkYear, ovDivision, ovStatus, ovEvalStatus },
    ],
    queryFn: () =>
      monitoringApi.listOverview({
        search: ovSearch || undefined,
        work_year_id: ovWorkYear || undefined,
        division_id:
          user.role.code === "divisi" ? undefined : ovDivision || undefined,
        status: ovStatus || undefined,
        evaluation_status: ovEvalStatus || undefined,
      }),
  });

  const { data: evalsRes, isLoading: loadingEvals } = useQuery({
    queryKey: [
      "monitoring",
      "evaluations",
      { evSearch, evWorkYear, evDivision, evStatus },
    ],
    queryFn: () =>
      monitoringApi.listEvaluations({
        search: evSearch || undefined,
        work_year_id: evWorkYear || undefined,
        division_id:
          user.role.code === "divisi" ? undefined : evDivision || undefined,
        status: evStatus || undefined,
      }),
  });

  const overviewItems = overviewRes?.data ?? [];
  const overviewMeta = overviewRes?.meta;
  const evaluations = evalsRes?.data ?? [];

  const canRecordProgressForItem = (item: MonitoringOverviewItem) => {
    const writableStatus =
      item.work_year_is_active &&
      (item.program_status === "approved" ||
        item.program_status === "in_progress");
    if (!writableStatus) return false;
    if (user.role.code === "admin") return true;
    return (
      user.role.code === "divisi" &&
      Boolean(user.division_id) &&
      item.division_id === user.division_id
    );
  };

  const statCards = [
    {
      label: "Program Terpantau",
      value: `${overviewMeta?.total_programs ?? 0} Program`,
      sub: `${overviewMeta?.approved_count ?? 0} disetujui • ${overviewMeta?.in_progress_count ?? 0} berjalan`,
      valueClass: "text-slate-900",
    },
    {
      label: "Rata-rata Progres",
      value: `${(overviewMeta?.avg_progress_percent ?? 0).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`,
      sub: `${overviewMeta?.completed_count ?? 0} program mencapai 100%`,
      valueClass: "text-indigo-700",
    },
    {
      label: "Menunggu Evaluasi",
      value: `${overviewMeta?.pending_eval_count ?? 0} Program`,
      sub: `${overviewMeta?.eval_in_progress ?? 0} sedang dievaluasi`,
      valueClass: "text-amber-700",
    },
    {
      label: "Selesai Dievaluasi",
      value: `${overviewMeta?.evaluated_count ?? 0} Program`,
      sub: "Evaluasi akhir telah difinalisasi",
      valueClass: "text-emerald-700",
    },
  ];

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
                  layoutId="monitoringSummaryHover"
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
        layoutId="monitoring-tabs"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            key: "overview",
            label: `Monitoring Progres (${overviewItems.length})`,
          },
          {
            key: "evaluations",
            label: `Daftar Evaluasi Akhir (${evaluations.length})`,
          },
        ]}
      />

      {/* TAB 1: MONITORING PROGRES */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div
                className={cn(
                  "relative",
                  user.role.code === "divisi"
                    ? "md:col-span-5"
                    : "md:col-span-4",
                )}
              >
                <Input
                  type="search"
                  value={ovSearch}
                  onChange={(e) => setOvSearch(e.target.value)}
                  placeholder="Cari kode atau nama Program Amal Solih..."
                  className="pl-9"
                />
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>

              <div className="md:col-span-2">
                <select
                  value={ovWorkYear}
                  onChange={(e) => setOvWorkYear(e.target.value)}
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
                <div className="md:col-span-2">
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
              )}

              <div
                className={
                  user.role.code === "divisi"
                    ? "md:col-span-2"
                    : "md:col-span-2"
                }
              >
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

              <div
                className={
                  user.role.code === "divisi"
                    ? "md:col-span-3"
                    : "md:col-span-2"
                }
              >
                <select
                  value={ovEvalStatus}
                  onChange={(e) =>
                    setOvEvalStatus(e.target.value as EvaluationStatus | "")
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                >
                  <option value="">Semua Evaluasi</option>
                  {EVALUATION_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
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
                    <th className="px-4 py-3">Program Amal Solih</th>
                    <th className="px-4 py-3">Status & Jadwal</th>
                    <th className="w-48 px-4 py-3">Progres Pelaksanaan</th>
                    <th className="px-4 py-3 text-right">Realisasi Dana</th>
                    <th className="px-4 py-3">Evaluasi Akhir</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loadingOverview ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Memuat data monitoring Program Amal Solih...
                      </td>
                    </tr>
                  ) : overviewItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Belum ada Program Amal Solih berstatus Disetujui,
                        Berjalan, atau Selesai yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    overviewItems.map((item) => {
                      const showProgressBtn = canRecordProgressForItem(item);
                      const showEvalBtn = canEvaluateOverviewItem(item);

                      return (
                        <tr
                          key={item.program_id}
                          className="hover:bg-slate-50/80"
                        >
                          <td className="max-w-xs px-4 py-3.5 align-top">
                            <div className="flex items-center gap-1.5">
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

                          <td className="px-4 py-3.5 align-top whitespace-nowrap">
                            <ProgramStatusBadge status={item.program_status} />
                            <p className="mt-1 text-[11px] text-slate-500">
                              {formatDateID(item.start_date)} –{" "}
                              {formatDateID(item.end_date)}
                            </p>
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <ProgressBar percent={item.progress_percent} />
                            <p className="mt-1 text-[11px] text-slate-500">
                              {item.progress_count} laporan
                              {item.last_recorded_at
                                ? ` • ${formatDateID(item.last_recorded_at)}`
                                : ""}
                            </p>
                            {item.last_obstacles && (
                              <p className="mt-0.5 line-clamp-1 text-[11px] text-amber-700">
                                Kendala: {item.last_obstacles}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3.5 text-right align-top whitespace-nowrap tabular-nums">
                            <p className="font-semibold text-slate-900">
                              {formatRupiah(item.total_spent)}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              dari {formatRupiah(item.total_budget)} (
                              {item.utilization_percent.toLocaleString(
                                "id-ID",
                                {
                                  maximumFractionDigits: 1,
                                },
                              )}
                              %)
                            </p>
                          </td>

                          <td className="px-4 py-3.5 align-top whitespace-nowrap">
                            <EvaluationStatusBadge
                              status={item.evaluation_status}
                            />
                            {item.evaluated_at && (
                              <p className="mt-1 text-[11px] text-slate-400">
                                {formatDateID(item.evaluated_at)}
                              </p>
                            )}
                          </td>

                          <td className="space-x-1.5 px-4 py-3.5 text-right align-top whitespace-nowrap">
                            <Link
                              to="/programs/$programId"
                              params={{ programId: item.program_id }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Eye className="size-3.5" />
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

                            {showProgressBtn && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFeedback(null);
                                  setProgressTarget(item);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:from-slate-800 hover:to-slate-700"
                              >
                                <Activity className="h-3.5 w-3.5" />
                                Catat Progres
                              </button>
                            )}

                            {showEvalBtn && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFeedback(null);
                                  setEvalTarget({
                                    programId: item.program_id,
                                    programCode: item.program_code,
                                    programName: item.program_name,
                                    totalBudget: item.total_budget,
                                    totalSpent: item.total_spent,
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-linear-to-br from-emerald-700 to-emerald-800 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:from-emerald-600 hover:to-emerald-700"
                              >
                                <ClipboardEdit className="h-3.5 w-3.5" />
                                {item.evaluation_status === "not_evaluated"
                                  ? "Evaluasi"
                                  : "Edit Evaluasi"}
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

      {/* TAB 2: DAFTAR EVALUASI AKHIR */}
      {activeTab === "evaluations" && (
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
                  value={evSearch}
                  onChange={(e) => setEvSearch(e.target.value)}
                  placeholder="Cari program, hasil pelaksanaan, atau capaian..."
                  className="pl-9"
                />
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>

              <div className="md:col-span-3">
                <select
                  value={evStatus}
                  onChange={(e) =>
                    setEvStatus(e.target.value as EvaluationStatus | "")
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                >
                  <option value="">Semua Status Evaluasi</option>
                  {EVALUATION_STATUS_OPTIONS.map((opt) => (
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
                  value={evWorkYear}
                  onChange={(e) => setEvWorkYear(e.target.value)}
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
                    value={evDivision}
                    onChange={(e) => setEvDivision(e.target.value)}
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
                    <th className="px-4 py-3">Program Amal Solih</th>
                    <th className="px-4 py-3">Status & Evaluator</th>
                    <th className="px-4 py-3">Hasil & Saran Perbaikan</th>
                    <th className="px-4 py-3 text-right">Total Realisasi</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loadingEvals ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Memuat daftar evaluasi akhir...
                      </td>
                    </tr>
                  ) : evaluations.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Belum ada data evaluasi akhir yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    evaluations.map((ev) => {
                      const docLink = safeExternalHref(ev.documentation_url);
                      return (
                        <tr key={ev.id} className="hover:bg-slate-50/80">
                          <td className="max-w-xs px-4 py-3.5 align-top">
                            {ev.program ? (
                              <>
                                <div className="flex items-center gap-1.5">
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                                    {ev.program.code}
                                  </span>
                                  <span className="text-xs text-slate-400">
                                    {ev.program.work_year?.year}
                                  </span>
                                </div>
                                <Link
                                  to="/programs/$programId"
                                  params={{ programId: ev.program_id }}
                                  className="mt-1 block font-semibold text-slate-900 hover:text-sky-700"
                                >
                                  {ev.program.name}
                                </Link>
                                <p className="text-xs text-slate-500">
                                  {ev.program.division?.name}
                                </p>
                              </>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>

                          <td className="px-4 py-3.5 align-top whitespace-nowrap">
                            <EvaluationStatusBadge status={ev.status} />
                            <p className="mt-1 text-xs font-medium text-slate-700">
                              {ev.evaluator?.name ?? "—"}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {ev.evaluated_at
                                ? formatDateTimeID(ev.evaluated_at)
                                : "Belum difinalisasi"}
                            </p>
                          </td>

                          <td className="max-w-sm px-4 py-3.5 align-top text-xs">
                            <p className="line-clamp-2 font-medium text-slate-800">
                              {ev.execution_result || "—"}
                            </p>
                            {ev.improvement_suggestions && (
                              <p className="mt-1 line-clamp-2 text-slate-500">
                                <span className="font-medium text-slate-700">
                                  Saran:
                                </span>{" "}
                                {ev.improvement_suggestions}
                              </p>
                            )}
                            {docLink && (
                              <a
                                href={docLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 font-medium text-sky-700 hover:underline"
                              >
                                <ExternalLink className="size-3" />
                                Dokumen Evaluasi
                              </a>
                            )}
                          </td>

                          <td className="px-4 py-3.5 text-right align-top font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                            {formatRupiah(ev.total_realization)}
                          </td>

                          <td className="space-x-1.5 px-4 py-3.5 text-right align-top whitespace-nowrap">
                            <Link
                              to="/programs/$programId"
                              params={{ programId: ev.program_id }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Detail
                            </Link>

                            {canEvaluateRecord(ev) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFeedback(null);
                                  setEvalTarget({
                                    programId: ev.program_id,
                                    programCode: ev.program?.code,
                                    programName: ev.program?.name,
                                    totalSpent: ev.total_realization,
                                    initialEvaluation: ev,
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                              >
                                <ClipboardEdit className="size-3.5" />
                                Edit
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

      {/* Modal Catat Progres */}
      {progressTarget && (
        <ProgressFormModal
          key={`ov-prog-${progressTarget.program_id}`}
          programId={progressTarget.program_id}
          programCode={progressTarget.program_code}
          programName={progressTarget.program_name}
          currentStatus={progressTarget.program_status}
          currentPercent={progressTarget.progress_percent}
          onClose={() => setProgressTarget(null)}
          onSuccess={(message) => {
            setProgressTarget(null);
            setFeedback({ type: "success", text: message });
          }}
        />
      )}

      {/* Modal Evaluasi Akhir */}
      {evalTarget && (
        <EvaluationFormModal
          key={`ov-eval-${evalTarget.programId}`}
          programId={evalTarget.programId}
          programCode={evalTarget.programCode}
          programName={evalTarget.programName}
          totalBudget={evalTarget.totalBudget}
          totalSpent={evalTarget.totalSpent}
          initialEvaluation={evalTarget.initialEvaluation}
          onClose={() => setEvalTarget(null)}
          onSuccess={(message) => {
            setEvalTarget(null);
            setFeedback({ type: "success", text: message });
          }}
        />
      )}
    </div>
  );
}
