import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Building2,
  ClipboardCheck,
  History,
  Layers,
  Wallet,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { AppShell } from "../components/AppShell";
import {
  AuditActionBadge,
  AuditDetailModal,
  formatEntityTypeLabel,
} from "../components/dashboard/AuditDetailModal";
import { ProgressBar } from "../components/monitoring/MonitoringBadges";
import { ProgramStatusBadge } from "../components/programs/ProgramStatusBadge";
import {
  type AuditLogEntry,
  type AuthUser,
  dashboardApi,
  type PriorityQueueType,
  type ProgramStatus,
  programsApi,
} from "../lib/api";
import { cn, formatDateTimeID, formatRupiah } from "../lib/utils";

export const Route = createFileRoute("/")({
  component: ExecutiveDashboardPage,
});

const STATUS_BAR_COLOR: Record<
  ProgramStatus,
  { label: string; bar: string; dot: string }
> = {
  draft: { label: "Draft", bar: "bg-slate-400", dot: "bg-slate-400" },
  submitted: { label: "Diajukan", bar: "bg-sky-500", dot: "bg-sky-500" },
  revision: { label: "Revisi", bar: "bg-amber-500", dot: "bg-amber-500" },
  approved: {
    label: "Disetujui",
    bar: "bg-emerald-500",
    dot: "bg-emerald-500",
  },
  in_progress: {
    label: "Berjalan",
    bar: "bg-indigo-500",
    dot: "bg-indigo-500",
  },
  completed: { label: "Selesai", bar: "bg-teal-500", dot: "bg-teal-500" },
  rejected: { label: "Ditolak", bar: "bg-rose-500", dot: "bg-rose-500" },
};

const QUEUE_TYPE_BADGE: Record<
  PriorityQueueType,
  { label: string; className: string }
> = {
  program_approval: {
    label: "Persetujuan",
    className: "border-sky-200 bg-sky-50 text-sky-700",
  },
  budget_revision: {
    label: "Revisi Anggaran",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  program_evaluation: {
    label: "Evaluasi Akhir",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  program_revision: {
    label: "Perbaikan Usulan",
    className: "border-rose-200 bg-rose-50 text-rose-700",
  },
};

function ExecutiveDashboardPage() {
  return (
    <AppShell
      title="Dashboard Eksekutif"
      subtitle="Ringkasan kinerja, serapan anggaran, dan status Program Amal Solih"
    >
      {(user) => <ExecutiveDashboardContent user={user} />}
    </AppShell>
  );
}

function ExecutiveDashboardContent({ user }: { user: AuthUser }) {
  // "" = default Tahun Amal Solih aktif dari backend, "all" = lintas semua tahun
  const [workYearId, setWorkYearId] = useState("");
  const [divisionId, setDivisionId] = useState("");
  const [hoveredKpi, setHoveredKpi] = useState<number | null>(null);
  const [selectedAudit, setSelectedAudit] = useState<AuditLogEntry | null>(
    null,
  );

  const canSeeAudit = user.role.code === "admin";

  const { data: refsRes } = useQuery({
    queryKey: ["programs", "references"],
    queryFn: programsApi.getReferences,
  });

  const {
    data: execRes,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["dashboard", "executive", { workYearId, divisionId }],
    queryFn: () =>
      dashboardApi.getExecutive({
        work_year_id: workYearId || undefined,
        division_id:
          user.role.code === "divisi" ? undefined : divisionId || undefined,
      }),
  });

  const dashboard = execRes?.data;
  const kpis = dashboard?.kpis;
  const statusDist = dashboard?.status_distribution ?? [];
  const divisionSummaries = dashboard?.division_summaries ?? [];
  const priorityQueue = dashboard?.priority_queue ?? [];
  const recentActivities = dashboard?.recent_activities ?? [];

  const totalStatusCount = statusDist.reduce((acc, s) => acc + s.count, 0);
  const maxDivisionBudget = Math.max(
    1,
    ...divisionSummaries.map((d) => Math.max(d.total_budget, d.total_spent)),
  );

  const activeYearText =
    workYearId === "all"
      ? "Semua Tahun Amal Solih"
      : dashboard?.selected_work_year
        ? `Tahun Amal Solih ${dashboard.selected_work_year.year}${dashboard.selected_work_year.is_active ? " (Aktif)" : ""}`
        : "Tahun Amal Solih Aktif";

  const kpiCards = [
    {
      label: "Total Program Amal Solih",
      value: `${kpis?.total_programs ?? 0} Program`,
      sub: `${kpis?.active_programs ?? 0} aktif • ${kpis?.completed_programs ?? 0} selesai • ${kpis?.pending_approval_count ?? 0} menunggu`,
      icon: Layers,
      valueClass: "text-slate-900",
      iconClass: "bg-slate-100 text-slate-700",
    },
    {
      label: "Total Pagu Anggaran",
      value: formatRupiah(kpis?.total_budget ?? 0),
      sub: `Sisa pagu ${formatRupiah(kpis?.total_remaining ?? 0)}`,
      icon: Wallet,
      valueClass: "text-slate-900",
      iconClass: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Realisasi Pengeluaran",
      value: formatRupiah(kpis?.total_spent ?? 0),
      sub: `${(kpis?.utilization_percent ?? 0).toLocaleString("id-ID", { maximumFractionDigits: 1 })}% terserap • ${kpis?.pending_revision_count ?? 0} revisi pending`,
      icon: ClipboardCheck,
      valueClass:
        (kpis?.utilization_percent ?? 0) > 90
          ? "text-amber-700"
          : "text-emerald-700",
      iconClass: "bg-teal-50 text-teal-700",
    },
    {
      label: "Rata-rata Progres Pelaksanaan",
      value: `${(kpis?.avg_progress_percent ?? 0).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`,
      sub: `${kpis?.evaluated_count ?? 0} selesai dievaluasi • ${kpis?.pending_evaluation_count ?? 0} menunggu`,
      icon: Activity,
      valueClass: "text-indigo-700",
      iconClass: "bg-indigo-50 text-indigo-700",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Filter Bar dengan aksen dot-grid halus */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] bg-size-[18px_18px] opacity-35 mask-[radial-gradient(ellipse_60%_80%_at_90%_20%,#000_25%,transparent_100%)]"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                {activeYearText}
              </span>
              {user.role.code === "divisi" && user.division && (
                <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  Cakupan: {user.division.name}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Data diagregasi langsung dari pagu aktif, buku besar realisasi,
              progres lapangan, dan evaluasi akhir.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter Tahun Amal Solih"
              value={workYearId}
              onChange={(e) => setWorkYearId(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-slate-900"
            >
              <option value="">Tahun Aktif (Otomatis)</option>
              <option value="all">Semua Tahun Amal Solih</option>
              {(refsRes?.data.work_years ?? []).map((wy) => (
                <option key={wy.id} value={wy.id}>
                  Tahun {wy.year} {wy.is_active ? "(Aktif)" : ""}
                </option>
              ))}
            </select>

            {user.role.code !== "divisi" && (
              <select
                aria-label="Filter Divisi"
                value={divisionId}
                onChange={(e) => setDivisionId(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-slate-900"
              >
                <option value="">Semua Divisi</option>
                {(refsRes?.data.divisions ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}

            <Link
              to="/programs"
              className="group/btn relative inline-flex h-9 items-center gap-1.5 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-3.5 text-xs font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700"
            >
              Kelola Program
              <ArrowRight className="size-3.5" />
              <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-emerald-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            </Link>
          </div>
        </div>
      </div>

      {isError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Gagal memuat Dashboard Eksekutif:{" "}
          {error instanceof Error ? error.message : "Terjadi kesalahan server."}
        </div>
      )}

      {/* Row 1: 4 Aceternity Hover KPI Cards */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              onMouseEnter={() => setHoveredKpi(idx)}
              onMouseLeave={() => setHoveredKpi(null)}
              className="relative p-1.5"
            >
              <AnimatePresence>
                {hoveredKpi === idx && (
                  <motion.span
                    layoutId="executiveKpiHover"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, transition: { duration: 0.15 } }}
                    exit={{ opacity: 0, transition: { duration: 0.15 } }}
                    className="absolute inset-0 block rounded-2xl bg-slate-200/70"
                  />
                )}
              </AnimatePresence>
              <div className="relative z-10 flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500">
                    {card.label}
                  </p>
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-lg",
                      card.iconClass,
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                </div>
                <div className="mt-2.5">
                  <p
                    className={cn(
                      "font-mono text-lg font-bold tracking-tight tabular-nums",
                      card.valueClass,
                    )}
                  >
                    {isLoading ? "—" : card.value}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">{card.sub}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Row 2: Serapan per Divisi (7 cols) & Distribusi Status (5 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Building2 className="size-4 text-slate-400" />
                Serapan Anggaran & Progres per Divisi
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Perbandingan pagu terhadap realisasi aktual dan rata-rata
                progres tiap divisi.
              </p>
            </div>
            <Link
              to="/monitoring"
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              Lihat Monitoring →
            </Link>
          </div>

          {isLoading ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Memuat ringkasan per divisi...
            </p>
          ) : divisionSummaries.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-xs text-slate-400">
              Belum ada data Program Amal Solih pada filter yang dipilih.
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {divisionSummaries.map((div) => {
                const budgetWidthPct = Math.max(
                  4,
                  Math.round((div.total_budget / maxDivisionBudget) * 100),
                );
                const spentWidthPct =
                  div.total_budget > 0
                    ? Math.min(
                        100,
                        Math.round((div.total_spent / div.total_budget) * 100),
                      )
                    : 0;

                return (
                  <div
                    key={div.division_id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {div.division_name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {div.program_count} program ({div.active_count} aktif
                          • {div.completed_count} selesai)
                        </p>
                      </div>
                      <div className="text-right font-mono text-xs tabular-nums">
                        <span className="font-semibold text-slate-900">
                          {formatRupiah(div.total_spent)}
                        </span>
                        <span className="text-slate-400">
                          {" "}
                          / {formatRupiah(div.total_budget)}
                        </span>
                      </div>
                    </div>

                    {/* Bar Pagu vs Terealisasi */}
                    <div className="mt-2.5 space-y-1.5">
                      <div
                        className="h-2.5 overflow-hidden rounded-full bg-slate-200/80"
                        style={{ width: `${budgetWidthPct}%` }}
                      >
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${spentWidthPct}%` }}
                          transition={{ duration: 0.5, ease: "easeOut" }}
                          className={cn(
                            "h-full rounded-full",
                            div.utilization_percent > 95
                              ? "bg-linear-to-r from-amber-500 to-rose-500"
                              : "bg-linear-to-r from-emerald-600 to-teal-500",
                          )}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="tabular-nums">
                          Serapan:{" "}
                          <strong className="text-slate-700">
                            {div.utilization_percent.toLocaleString("id-ID", {
                              maximumFractionDigits: 1,
                            })}
                            %
                          </strong>
                        </span>
                        <div className="flex items-center gap-2">
                          <span>Progres rata-rata:</span>
                          <div className="w-24">
                            <ProgressBar percent={div.avg_progress_percent} />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Distribusi Status Program
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Sebaran seluruh Program Amal Solih berdasarkan tahapan tata kelola.
          </p>

          {isLoading ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Memuat distribusi status...
            </p>
          ) : totalStatusCount === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-xs text-slate-400">
              Belum ada program untuk ditampilkan.
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              {/* Stacked Proportion Bar */}
              <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
                {statusDist
                  .filter((s) => s.count > 0)
                  .map((s) => {
                    const widthPct = (s.count / totalStatusCount) * 100;
                    const meta = STATUS_BAR_COLOR[s.status];
                    return (
                      <motion.div
                        key={s.status}
                        initial={{ width: 0 }}
                        animate={{ width: `${widthPct}%` }}
                        transition={{ duration: 0.45, ease: "easeOut" }}
                        title={`${meta.label}: ${s.count} program`}
                        className={cn("h-full", meta.bar)}
                      />
                    );
                  })}
              </div>

              {/* Detail per Status */}
              <div className="space-y-2.5">
                {statusDist.map((s) => {
                  const pct =
                    totalStatusCount > 0
                      ? Math.round((s.count / totalStatusCount) * 100)
                      : 0;
                  const meta = STATUS_BAR_COLOR[s.status];
                  return (
                    <div
                      key={s.status}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={cn("size-2.5 rounded-full", meta.dot)}
                        />
                        <ProgramStatusBadge status={s.status} />
                      </div>
                      <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                        <span className="font-semibold text-slate-900">
                          {s.count}
                        </span>
                        <span className="w-9 text-right text-slate-400">
                          {pct}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Antrean Prioritas & Aktivitas Audit Terbaru */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          className={cn(
            "rounded-2xl border border-slate-200 bg-white p-5 shadow-xs",
            canSeeAudit ? "lg:col-span-7" : "lg:col-span-12",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Antrean Prioritas Tindak Lanjut
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Item yang memerlukan persetujuan, perbaikan usulan, keputusan
                revisi, atau evaluasi akhir.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700 tabular-nums">
              {priorityQueue.length} item
            </span>
          </div>

          {isLoading ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Memuat antrean prioritas...
            </p>
          ) : priorityQueue.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-emerald-200 bg-emerald-50/40 px-4 py-8 text-center text-xs text-emerald-800">
              Tidak ada antrean mendesak saat ini. Semua proses berjalan lancar.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Program Amal Solih</th>
                    <th className="px-3 py-2.5">Tindak Lanjut</th>
                    <th className="px-3 py-2.5 text-right">Nominal</th>
                    <th className="px-3 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {priorityQueue.map((item) => {
                    const badge = QUEUE_TYPE_BADGE[item.type];
                    return (
                      <tr
                        key={`${item.type}-${item.entity_id}`}
                        className="hover:bg-slate-50/80"
                      >
                        <td className="px-3 py-3 align-top">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                            {item.program_code}
                          </span>
                          <p className="mt-1 font-semibold text-slate-900">
                            {item.program_name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.division_name}
                          </p>
                        </td>
                        <td className="px-3 py-3 align-top whitespace-nowrap">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
                              badge.className,
                            )}
                          >
                            {badge.label}
                          </span>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {item.status_label}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-right align-top font-mono text-xs font-semibold whitespace-nowrap text-slate-800 tabular-nums">
                          {item.amount > 0 ? formatRupiah(item.amount) : "—"}
                        </td>
                        <td className="px-3 py-3 text-right align-top whitespace-nowrap">
                          <Link
                            to="/programs/$programId"
                            params={{ programId: item.program_id }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Tinjau
                            <ArrowRight className="size-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {canSeeAudit && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <History className="size-4 text-slate-400" />
                  Aktivitas Audit Terbaru
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Klik entri untuk melihat detail perubahan data.
                </p>
              </div>
              <Link
                to="/audit-logs"
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Semua Log →
              </Link>
            </div>

            {isLoading ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Memuat jejak audit...
              </p>
            ) : recentActivities.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-400">
                Belum ada catatan aktivitas audit.
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {recentActivities.map((log) => (
                  <button
                    key={log.id}
                    type="button"
                    onClick={() => setSelectedAudit(log)}
                    className="w-full rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-left transition hover:border-slate-300 hover:bg-slate-50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <AuditActionBadge action={log.action} />
                      <span className="font-mono text-[11px] text-slate-400">
                        {formatDateTimeID(log.created_at)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-slate-800">
                      {log.user?.name ?? "Sistem"}{" "}
                      <span className="font-normal text-slate-500">
                        pada {formatEntityTypeLabel(log.entity_type)}
                      </span>
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {selectedAudit && (
        <AuditDetailModal
          entry={selectedAudit}
          onClose={() => setSelectedAudit(null)}
        />
      )}
    </div>
  );
}
