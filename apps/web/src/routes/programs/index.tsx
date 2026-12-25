import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Archive,
  ArchiveRestore,
  Calendar,
  Eye,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { AppShell } from "../../components/AppShell";
import {
  PROGRAM_STATUS_OPTIONS,
  ProgramStatusBadge,
} from "../../components/programs/ProgramStatusBadge";
import { Input } from "../../components/ui/input";
import { type AuthUser, type Program, programsApi } from "../../lib/api";
import { formatDateID, formatRupiah } from "../../lib/utils";
import { ConfirmDialog } from "#/components/ui/confirm-dialog";

export const Route = createFileRoute("/programs/")({
  component: ProgramsListPage,
});

function ProgramsListPage() {
  return (
    <AppShell
      title="Program Amal Solih"
      subtitle="Daftar rencana, pengajuan, dan rincian anggaran Program Amal Solih per Tahun Amal Solih"
    >
      {(user) => <ProgramsListContent user={user} />}
    </AppShell>
  );
}

function ProgramsListContent({ user }: { user: AuthUser }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [workYearId, setWorkYearId] = useState("");
  const [divisionId, setDivisionId] = useState("");
  const [status, setStatus] = useState("");
  const [archivedFilter, setArchivedFilter] = useState<
    "false" | "true" | "all"
  >("false");
  const [hoveredStat, setHoveredStat] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Program | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<{
    program: Program;
    nextArchived: boolean;
  } | null>(null);

  const isAdmin = user.role.code === "admin";
  const canCreate =
    user.role.code === "admin" ||
    user.role.code === "divisi" ||
    user.role.code === "keimaman";

  const { data: refsRes } = useQuery({
    queryKey: ["programs", "references"],
    queryFn: programsApi.getReferences,
  });

  const { data: programsRes, isLoading } = useQuery({
    queryKey: [
      "programs",
      { workYearId, divisionId, status, search, archivedFilter },
    ],
    queryFn: () =>
      programsApi.list({
        work_year_id: workYearId || undefined,
        division_id: divisionId || undefined,
        status: status || undefined,
        search: search || undefined,
        archived: archivedFilter,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => programsApi.remove(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      setFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, is_archived }: { id: string; is_archived: boolean }) =>
      programsApi.setArchive(id, is_archived),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
      queryClient.invalidateQueries({ queryKey: ["finance"] });
      queryClient.invalidateQueries({ queryKey: ["monitoring"] });
      queryClient.invalidateQueries({ queryKey: ["budget-revisions"] });
      setFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  const programs = programsRes?.data ?? [];

  const summary = useMemo(() => {
    const totalBudget = programs.reduce((acc, p) => acc + p.total_budget, 0);
    const draftCount = programs.filter(
      (p) => p.status === "draft" || p.status === "revision",
    ).length;
    const submittedCount = programs.filter(
      (p) => p.status === "submitted",
    ).length;
    return {
      totalCount: programs.length,
      totalBudget,
      draftCount,
      submittedCount,
    };
  }, [programs]);

  const canMutate = (p: Program) =>
    user.role.code === "admin" ||
    (user.role.code === "divisi" && user.division_id === p.division_id) ||
    (user.role.code === "keimaman" && p.created_by === user.id);

  const statCards = [
    {
      label: "Total Program Tampil",
      value: `${summary.totalCount} Program`,
      sub: `${summary.draftCount} draft / revisi`,
    },
    {
      label: "Menunggu Persetujuan",
      value: `${summary.submittedCount} Program`,
      sub: "Status diajukan ke Keimaman",
    },
    {
      label: "Akumulasi Anggaran",
      value: formatRupiah(summary.totalBudget),
      sub: "Total dari daftar terfilter",
    },
  ];

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Ringkasan Cepat (Aceternity Hover Card) */}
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
                  layoutId="programsSummaryHover"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.15 } }}
                  exit={{ opacity: 0, transition: { duration: 0.15 } }}
                  className="absolute inset-0 block rounded-2xl bg-slate-200/70"
                />
              )}
            </AnimatePresence>
            <div className="relative z-10 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {card.value}
              </p>
              <p className="mt-0.5 text-xs text-slate-400">{card.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Bar Filter & Tombol Tambah */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-3">
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode atau nama program..."
              className="pl-9"
            />
            <Search className="pointer-events-none absolute top-3 left-3 size-4 text-slate-400" />
          </div>

          <div className="md:col-span-2">
            <select
              value={workYearId}
              onChange={(e) => setWorkYearId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
            >
              <option value="">Semua Tahun</option>
              {(refsRes?.data.work_years ?? []).map((wy) => (
                <option key={wy.id} value={wy.id}>
                  {wy.year} {wy.is_active ? "(Aktif)" : "(Read-Only)"}
                </option>
              ))}
            </select>
          </div>

          {user.role.code !== "divisi" && (
            <div className="md:col-span-2">
              <select
                value={divisionId}
                onChange={(e) => setDivisionId(e.target.value)}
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

          <div className="md:col-span-2">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
            >
              <option value="">Semua Status</option>
              {PROGRAM_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div
            className={
              user.role.code === "divisi" ? "md:col-span-2" : "md:col-span-1"
            }
          >
            <select
              aria-label="Filter arsip program"
              value={archivedFilter}
              onChange={(e) =>
                setArchivedFilter(e.target.value as "false" | "true" | "all")
              }
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm outline-none focus:border-slate-900"
            >
              <option value="false">Aktif</option>
              <option value="true">Arsip</option>
              <option value="all">Semua</option>
            </select>
          </div>

          {canCreate && (
            <div
              className={
                user.role.code === "divisi"
                  ? "flex justify-end md:col-span-3"
                  : "flex justify-end md:col-span-2"
              }
            >
              <Link
                to="/programs/new"
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-4 text-sm font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700"
              >
                <Plus className="size-4" />
                Buat Program
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Tabel Daftar Program */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Kode & Program</th>
                <th className="px-4 py-3">Divisi & PIC</th>
                <th className="px-4 py-3">Jadwal</th>
                <th className="px-4 py-3 text-right">Anggaran</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Memuat daftar Program Amal Solih...
                  </td>
                </tr>
              ) : programs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Belum ada Program Amal Solih yang sesuai filter.
                  </td>
                </tr>
              ) : (
                programs.map((p) => {
                  const isWritable = !p.is_archived && p.work_year.is_active;
                  const editable =
                    canMutate(p) &&
                    isWritable &&
                    (p.status === "draft" || p.status === "revision");
                  const deletable =
                    canMutate(p) && isWritable && p.status === "draft";

                  return (
                    <tr
                      key={p.id}
                      className={
                        p.is_archived
                          ? "bg-slate-50/70 hover:bg-slate-100/70"
                          : "hover:bg-slate-50/80"
                      }
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600 tabular-nums">
                            {p.code}
                          </span>
                          <span className="text-xs text-slate-400 tabular-nums">
                            {p.work_year.year}
                          </span>
                          {!p.work_year.is_active && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              <Lock className="size-2.5" />
                              Read-Only
                            </span>
                          )}
                          {p.is_archived && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              <Archive className="size-2.5" />
                              Diarsipkan
                            </span>
                          )}
                        </div>
                        <Link
                          to="/programs/$programId"
                          params={{ programId: p.id }}
                          className="mt-1 block font-semibold text-slate-900 hover:text-sky-700"
                        >
                          {p.name}
                        </Link>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-800">
                          {p.division.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          PIC: {p.pic.name}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="size-3.5 text-slate-400" />
                          {formatDateID(p.start_date)} –{" "}
                          {formatDateID(p.end_date)}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Wallet className="size-3.5 text-slate-400" />
                          {formatRupiah(p.total_budget)}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <ProgramStatusBadge status={p.status} />
                      </td>

                      <td className="space-x-1.5 px-4 py-3.5 text-right whitespace-nowrap">
                        <Link
                          to="/programs/$programId"
                          params={{ programId: p.id }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="size-3.5" />
                          Detail
                        </Link>

                        {editable && (
                          <Link
                            to="/programs/$programId/edit"
                            params={{ programId: p.id }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </Link>
                        )}

                        {deletable && (
                          <button
                            type="button"
                            disabled={deleteMutation.isPending}
                            onClick={() => setDeleteTarget(p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="size-3.5" />
                            Hapus
                          </button>
                        )}

                        {isAdmin && (
                          <button
                            type="button"
                            disabled={archiveMutation.isPending}
                            onClick={() =>
                              setArchiveTarget({
                                program: p,
                                nextArchived: !p.is_archived,
                              })
                            }
                            className={
                              p.is_archived
                                ? "inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                                : "inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                            }
                          >
                            {p.is_archived ? (
                              <>
                                <ArchiveRestore className="size-3.5" />
                                Buka Arsip
                              </>
                            ) : (
                              <>
                                <Archive className="size-3.5" />
                                Arsipkan
                              </>
                            )}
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        variant="danger"
        title="Hapus Draft Program Amal Solih?"
        description="Draft Program Amal Solih berikut akan dihapus permanen beserta seluruh rincian anggaran dan tim pelaksananya."
        details={
          deleteTarget
            ? [
                { label: "Kode", value: deleteTarget.code },
                {
                  label: "Nama Program",
                  value: deleteTarget.name,
                  highlight: true,
                },
              ]
            : undefined
        }
        warningText="Aksi ini tidak dapat dibatalkan. Gunakan fitur Arsipkan jika ingin menyimpan riwayat program."
        confirmLabel="Ya, Hapus Draft"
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

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        variant={archiveTarget?.nextArchived ? "warning" : "default"}
        title={
          archiveTarget?.nextArchived
            ? "Arsipkan Program Amal Solih?"
            : "Buka Kembali Arsip Program Amal Solih?"
        }
        description={
          archiveTarget?.nextArchived
            ? "Program yang diarsipkan akan dipindahkan dari daftar aktif dan dikunci dari seluruh perubahan operasional."
            : "Program akan dikembalikan ke daftar aktif dan tampil kembali pada monitoring serta ringkasan dashboard."
        }
        details={
          archiveTarget
            ? [
                { label: "Kode", value: archiveTarget.program.code },
                {
                  label: "Nama Program",
                  value: archiveTarget.program.name,
                  highlight: true,
                },
                {
                  label: "Divisi",
                  value: archiveTarget.program.division.name,
                },
              ]
            : undefined
        }
        warningText={
          archiveTarget?.nextArchived
            ? "Data historis tetap tersimpan aman dan aktivitas pengarsipan akan dicatat di Audit Trail."
            : "Aktivitas pembukaan arsip akan dicatat di Audit Trail."
        }
        confirmLabel={
          archiveTarget?.nextArchived ? "Ya, Arsipkan" : "Ya, Buka Arsip"
        }
        loadingLabel="Memproses..."
        isLoading={archiveMutation.isPending}
        onCancel={() => {
          if (!archiveMutation.isPending) setArchiveTarget(null);
        }}
        onConfirm={() => {
          if (archiveTarget) {
            archiveMutation.mutate(
              {
                id: archiveTarget.program.id,
                is_archived: archiveTarget.nextArchived,
              },
              {
                onSettled: () => setArchiveTarget(null),
              },
            );
          }
        }}
      />
    </div>
  );
}
