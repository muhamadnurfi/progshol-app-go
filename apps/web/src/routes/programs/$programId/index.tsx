import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Building2,
  Calendar,
  ClipboardCheck,
  FileDiff,
  Gavel,
  Lock,
  Pencil,
  Send,
  Trash2,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { ApprovalDecisionModal } from "../../../components/approvals/ApprovalDecisionModal";
import { DecisionBadge } from "../../../components/approvals/DecisionBadge";
import { BudgetDiffView } from "../../../components/budget-revisions/BudgetDiffView";
import { BudgetRevisionDecisionModal } from "../../../components/budget-revisions/BudgetRevisionDecisionModal";
import { BudgetRevisionFormModal } from "../../../components/budget-revisions/BudgetRevisionFormModal";
import { BudgetRevisionReviewModal } from "../../../components/budget-revisions/BudgetRevisionReviewModal";
import {
  deltaColorClass,
  formatDeltaRupiah,
  RevisionStatusBadge,
} from "../../../components/budget-revisions/RevisionStatusBadge";
import { BudgetReviewModal } from "../../../components/finance/BudgetReviewModal";
import { ReviewStatusBadge } from "../../../components/finance/ReviewStatusBadge";
import { ProgramStatusBadge } from "../../../components/programs/ProgramStatusBadge";
import { AnimatedTabs } from "../../../components/ui/animated-tabs";
import {
  approvalsApi,
  type AuthUser,
  type BudgetRevision,
  budgetRevisionsApi,
  financeApi,
  programsApi,
} from "../../../lib/api";
import {
  cn,
  formatDateID,
  formatDateTimeID,
  formatRupiah,
} from "../../../lib/utils";
import { ProgramRealizationSection } from "../../../components/finance/ProgramRealizationSection";
import { ProgramMonitoringSection } from "#/components/monitoring/ProgramMonitoringSection";
import { ConfirmDialog } from "#/components/ui/confirm-dialog";

export const Route = createFileRoute("/programs/$programId/")({
  component: ProgramDetailPage,
});

type DetailTab =
  | "overview"
  | "team"
  | "budget"
  | "realizations"
  | "monitoring"
  | "revisions"
  | "reviews";

function ProgramDetailPage() {
  const { programId } = Route.useParams();

  return (
    <AppShell
      title="Detail Program Amal Solih"
      subtitle="Tinjau informasi program, struktur pelaksana, rincian anggaran, revisi, serta riwayat keputusan dan review"
    >
      {(user) => <ProgramDetailContent user={user} programId={programId} />}
    </AppShell>
  );
}

function ProgramDetailContent({
  user,
  programId,
}: {
  user: AuthUser;
  programId: string;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showDecisionModal, setShowDecisionModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showRevisionFormModal, setShowRevisionFormModal] = useState(false);
  const [revisionReviewTarget, setRevisionReviewTarget] =
    useState<BudgetRevision | null>(null);
  const [revisionDecisionTarget, setRevisionDecisionTarget] =
    useState<BudgetRevision | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [deleteRevisionTarget, setDeleteRevisionTarget] =
    useState<BudgetRevision | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["programs", "detail", programId],
    queryFn: () => programsApi.getById(programId),
  });

  const { data: approvalsRes, isLoading: loadingApprovals } = useQuery({
    queryKey: ["approvals", "program", programId],
    queryFn: () => approvalsApi.listByProgram(programId),
    enabled: Boolean(data?.data),
  });

  const { data: reviewsRes, isLoading: loadingReviews } = useQuery({
    queryKey: ["finance", "reviews", "program", programId],
    queryFn: () => financeApi.listByProgram(programId),
    enabled: Boolean(data?.data),
  });

  const { data: revisionsRes, isLoading: loadingRevisions } = useQuery({
    queryKey: ["budget-revisions", "program", programId],
    queryFn: () => budgetRevisionsApi.listByProgram(programId),
    enabled: Boolean(data?.data),
  });

  const { data: budgetSummaryRes } = useQuery({
    queryKey: ["finance", "program-summary", programId],
    queryFn: () => financeApi.getProgramSummary(programId),
    enabled: Boolean(data?.data),
  });

  const submitMutation = useMutation({
    mutationFn: () => programsApi.submit(programId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
      queryClient.invalidateQueries({ queryKey: ["finance"] });
      setShowSubmitModal(false);
      setFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => {
      setShowSubmitModal(false);
      setFeedback({ type: "error", text: err.message });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => programsApi.remove(programId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      navigate({ to: "/programs" });
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  const archiveMutation = useMutation({
    mutationFn: (nextArchived: boolean) =>
      programsApi.setArchive(programId, nextArchived),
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

  const deleteRevisionMutation = useMutation({
    mutationFn: (revisionId: string) => budgetRevisionsApi.remove(revisionId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["budget-revisions"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      setFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Memuat detail Program Amal Solih...
      </div>
    );
  }

  if (isError || !data?.data) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          {error instanceof Error
            ? error.message
            : "Program Amal Solih tidak ditemukan."}
        </div>
        <Link
          to="/programs"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke daftar program
        </Link>
      </div>
    );
  }

  const program = data.data;
  const approvals = approvalsRes?.data ?? [];
  const reviews = reviewsRes?.data ?? [];
  const revisions = revisionsRes?.data ?? [];
  const latestApproval = approvals[0] ?? null;
  const latestReview = reviews[0] ?? null;
  const pendingRevision = revisions.find((r) => r.status === "pending") ?? null;
  const budgetSummary = budgetSummaryRes?.data ?? null;

  const isAdmin = user.role.code === "admin";
  const isWorkYearActive = program.work_year.is_active;
  const isProgramWritable = !program.is_archived && isWorkYearActive;

  const canMutateProgram =
    isAdmin ||
    (user.role.code === "divisi" && user.division_id === program.division_id) ||
    (user.role.code === "keimaman" && program.created_by === user.id);

  const canMutateRevision =
    isAdmin ||
    (user.role.code === "divisi" && user.division_id === program.division_id);

  const canEditOrSubmit =
    canMutateProgram &&
    isProgramWritable &&
    (program.status === "draft" || program.status === "revision");
  const canDelete =
    canMutateProgram && isProgramWritable && program.status === "draft";

  const canProposeRevision =
    canMutateRevision &&
    isProgramWritable &&
    (program.status === "approved" || program.status === "in_progress") &&
    !pendingRevision;

  const isSelfProgramCreator = program.created_by === user.id;
  const canDecide =
    (user.role.code === "keimaman" || isAdmin) &&
    isProgramWritable &&
    program.status === "submitted" &&
    !isSelfProgramCreator;

  const canReviewBudget =
    (user.role.code === "keuangan" || isAdmin) &&
    isProgramWritable &&
    (program.status === "submitted" ||
      program.status === "revision" ||
      program.status === "approved" ||
      program.status === "in_progress");

  const canReviewRevision =
    (user.role.code === "keuangan" || isAdmin) && isProgramWritable;
  const canDecideRevisionFor = (rev: BudgetRevision) =>
    (user.role.code === "keimaman" || isAdmin) &&
    isProgramWritable &&
    rev.requested_by !== user.id;

  const attachProgramRef = (rev: BudgetRevision): BudgetRevision => ({
    ...rev,
    program: rev.program ?? program,
  });

  const confirmDeleteRevision = (rev: BudgetRevision) => {
    setDeleteRevisionTarget(rev);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/programs"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Daftar Program
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {canEditOrSubmit && (
            <Link
              to="/programs/$programId/edit"
              params={{ programId: program.id }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <Pencil className="h-4 w-4" />
              Edit Program
            </Link>
          )}

          {canDelete && (
            <button
              type="button"
              disabled={deleteMutation.isPending}
              onClick={() => setDeleteDialogOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Hapus Draft
            </button>
          )}

          {canEditOrSubmit && (
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="group/btn relative inline-flex items-center gap-1.5 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700"
            >
              <Send className="h-4 w-4" />
              Ajukan ke Keimaman
              <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            </button>
          )}

          {canProposeRevision && (
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setShowRevisionFormModal(true);
              }}
              className="group/btn relative inline-flex items-center gap-1.5 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700"
            >
              <FileDiff className="h-4 w-4" />
              Ajukan Revisi Anggaran
              <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            </button>
          )}

          {canReviewBudget && (
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setShowReviewModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 shadow-xs hover:bg-slate-100"
            >
              <ClipboardCheck className="h-4 w-4" />
              Review Anggaran
            </button>
          )}

          {canDecide && (
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setShowDecisionModal(true);
              }}
              className="group/btn relative inline-flex items-center gap-1.5 rounded-lg bg-linear-to-br from-emerald-700 to-emerald-800 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:from-emerald-600 hover:to-emerald-700"
            >
              <Gavel className="size-4" />
              Putuskan Program
              <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-emerald-300 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            </button>
          )}

          {program.status === "submitted" &&
            (user.role.code === "keimaman" || isAdmin) &&
            isProgramWritable &&
            isSelfProgramCreator && (
              <span
                title="BR-06: Pembuat program tidak dapat memutuskan pengajuannya sendiri"
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
              >
                <Lock className="size-3.5" />
                Pengajuan Sendiri (BR-06)
              </span>
            )}

          {isAdmin && (
            <button
              type="button"
              disabled={archiveMutation.isPending}
              onClick={() => setArchiveDialogOpen(true)}
              className={
                program.is_archived
                  ? "inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                  : "inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-sm font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
              }
            >
              {program.is_archived ? (
                <>
                  <ArchiveRestore className="size-4" />
                  Buka Arsip
                </>
              ) : (
                <>
                  <Archive className="size-4" />
                  Arsipkan
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {program.is_archived && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Archive className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">
              Program Amal Solih Berstatus Diarsipkan (Read-Only)
            </p>
            <p className="mt-0.5 text-xs opacity-90">
              Seluruh aksi perubahan program, persetujuan, revisi anggaran,
              realisasi, progres, dan evaluasi dikunci selama program berada di
              arsip.
            </p>
          </div>
        </div>
      )}

      {!isWorkYearActive && (
        <div className="flex items-start gap-3 rounded-2xl border border-slate-300 bg-slate-100 p-4 text-sm text-slate-800">
          <Lock className="mt-0.5 size-5 shrink-0 text-slate-500" />
          <div>
            <p className="font-semibold">
              Tahun Amal Solih {program.work_year.year} Bersifat Read-Only
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Periode ini bukan Tahun Amal Solih aktif sehingga seluruh aksi
              mutasi data dikunci secara default sesuai ketentuan PRD.
            </p>
          </div>
        </div>
      )}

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

      {/* Header Kartu Program */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                {program.code}
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                Tahun Amal Solih {program.work_year.year}
              </span>
              <ProgramStatusBadge status={program.status} />
              {program.is_archived && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  <Archive className="size-3" />
                  Diarsipkan
                </span>
              )}
              {!isWorkYearActive && (
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  <Lock className="size-3" />
                  Tahun Read-Only
                </span>
              )}
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">
              {program.name}
            </h2>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-right">
            <p className="text-xs font-medium text-slate-500">Total Anggaran</p>
            <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
              {formatRupiah(program.total_budget)}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-2.5 text-slate-700">
            <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <p className="text-xs text-slate-400">Divisi PJ</p>
              <p className="font-medium">{program.division.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-slate-700">
            <UserCheck className="h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <p className="text-xs text-slate-400">PIC Utama</p>
              <p className="font-medium">{program.pic.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-slate-700">
            <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <p className="text-xs text-slate-400">Jadwal Pelaksanaan</p>
              <p className="font-medium">
                {formatDateID(program.start_date)} –{" "}
                {formatDateID(program.end_date)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-slate-700">
            <Wallet className="h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <p className="text-xs text-slate-400">Tanggal Diajukan</p>
              <p className="font-medium">
                {program.submitted_at
                  ? formatDateID(program.submitted_at)
                  : "Belum diajukan"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Banner Revisi Anggaran Pending */}
      {pendingRevision && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-start gap-3">
            <FileDiff className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">
                Revisi Anggaran #{pendingRevision.revision_number} sedang
                menunggu keputusan Keimaman
              </p>
              <p className="mt-0.5 text-xs opacity-90">
                Usulan: {formatRupiah(pendingRevision.proposed_total)} (
                <span className="font-semibold">
                  {formatDeltaRupiah(pendingRevision.delta)}
                </span>
                ) • Diajukan {pendingRevision.requester.name}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("revisions")}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100/70"
            >
              Lihat Diff
            </button>

            {canReviewRevision && (
              <button
                type="button"
                onClick={() =>
                  setRevisionReviewTarget(attachProgramRef(pendingRevision))
                }
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100/70"
              >
                Review Keuangan
              </button>
            )}

            {canDecideRevisionFor(pendingRevision) && (
              <button
                type="button"
                onClick={() =>
                  setRevisionDecisionTarget(attachProgramRef(pendingRevision))
                }
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                Putuskan Revisi
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sorotan Catatan Revisi / Penolakan dari Keimaman */}
      {(program.status === "revision" || program.status === "rejected") &&
        latestApproval && (
          <div
            className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
              program.status === "revision"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-red-200 bg-red-50 text-red-900"
            }`}
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">
                  {program.status === "revision"
                    ? "Catatan Revisi dari Keimaman"
                    : "Alasan Penolakan dari Keimaman"}
                </span>
                <span className="text-xs opacity-75">
                  ({latestApproval.approver.name} •{" "}
                  {formatDateTimeID(latestApproval.decided_at)})
                </span>
              </div>
              <p>{latestApproval.notes || "-"}</p>
            </div>
          </div>
        )}

      {/* Aceternity Animated Tabs */}
      <AnimatedTabs
        layoutId="program-detail-tabs"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { key: "overview", label: "Ringkasan Program" },
          {
            key: "team",
            label: `Tim & Divisi (${program.members.length})`,
          },
          {
            key: "budget",
            label: `Rincian Anggaran (${program.budgets.length})`,
          },
          {
            key: "realizations",
            label: `Realisasi (${budgetSummary?.transaction_count ?? 0})`,
          },
          {
            key: "monitoring",
            label: `Progres & Evaluasi (${program.progress_percent}%)`,
          },
          {
            key: "revisions",
            label: `Revisi Anggaran (${revisions.length})`,
          },
          {
            key: "reviews",
            label: `Review & Keputusan (${approvals.length + reviews.length})`,
          },
        ]}
      />

      {activeTab === "overview" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-xs font-semibold text-slate-500 uppercase">
              Deskripsi Program
            </h3>
            <p className="mt-2 whitespace-pre-line text-sm text-slate-800">
              {program.description}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-xs font-semibold text-slate-500 uppercase">
              Tujuan Pelaksanaan
            </h3>
            <p className="mt-2 whitespace-pre-line text-sm text-slate-800">
              {program.objective}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-xs font-semibold text-slate-500 uppercase">
              Sasaran / Peserta
            </h3>
            <p className="mt-2 text-sm text-slate-800">
              {program.target_audience}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-xs font-semibold text-slate-500 uppercase">
              Output yang Diharapkan
            </h3>
            <p className="mt-2 text-sm text-slate-800">
              {program.expected_output}
            </p>
          </div>
        </div>
      )}

      {activeTab === "team" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Building2 className="h-4 w-4 text-slate-400" />
              Divisi Pendukung
            </h3>
            {program.supporting_divisions.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                Tidak ada divisi pendukung.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {program.supporting_divisions.map((sd) => (
                  <span
                    key={sd.id}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700"
                  >
                    {sd.division.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Users className="h-4 w-4 text-slate-400" />
              Anggota Pelaksana
            </h3>
            {program.members.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                Belum ada anggota pelaksana terdaftar selain PIC Utama.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-200">
                {program.members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        {m.member_name}
                      </p>
                      {m.user && (
                        <p className="text-xs text-slate-500">{m.user.email}</p>
                      )}
                    </div>
                    <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700">
                      {m.role_in_program || "Anggota"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "budget" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Komponen Anggaran</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Harga Satuan</th>
                  <th className="px-4 py-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {program.budgets.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Program ini tidak memiliki komponen anggaran (Rp 0).
                    </td>
                  </tr>
                ) : (
                  program.budgets.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {b.item_name}
                        </p>
                        {b.description && (
                          <p className="text-xs text-slate-500">
                            {b.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-slate-700 tabular-nums">
                        {b.quantity} {b.unit}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-slate-700 tabular-nums">
                        {formatRupiah(b.unit_price)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                        {formatRupiah(b.total_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50">
                <tr>
                  <td
                    colSpan={3}
                    className="px-4 py-3.5 text-right text-xs font-semibold text-slate-600 uppercase"
                  >
                    Total Anggaran Program
                  </td>
                  <td className="px-4 py-3.5 text-right text-base font-bold text-slate-900 tabular-nums">
                    {formatRupiah(program.total_budget)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {activeTab === "realizations" && (
        <ProgramRealizationSection
          user={user}
          program={program}
          onFeedback={setFeedback}
        />
      )}

      {activeTab === "monitoring" && (
        <ProgramMonitoringSection
          user={user}
          program={program}
          totalSpent={budgetSummary?.total_spent}
          onFeedback={setFeedback}
        />
      )}

      {activeTab === "revisions" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Riwayat Revisi Anggaran Program Amal Solih
              </h3>
              <p className="text-xs text-slate-500">
                Perubahan anggaran hanya dapat diajukan saat status Disetujui
                atau Berjalan dan satu revisi aktif pada satu waktu.
              </p>
            </div>
            {canProposeRevision && (
              <button
                type="button"
                onClick={() => {
                  setFeedback(null);
                  setShowRevisionFormModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <FileDiff className="h-3.5 w-3.5" />
                Ajukan Revisi Baru
              </button>
            )}
          </div>

          {loadingRevisions ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Memuat riwayat revisi anggaran...
            </div>
          ) : revisions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Belum ada pengajuan revisi anggaran untuk Program Amal Solih ini.
            </div>
          ) : (
            <div className="space-y-4">
              {revisions.map((rev) => {
                const revReviews = rev.reviews ?? [];
                const revApprovals = rev.approvals ?? [];
                const isPending = rev.status === "pending";

                return (
                  <article
                    key={rev.id}
                    className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800">
                            Revisi #{rev.revision_number}
                          </span>
                          <RevisionStatusBadge status={rev.status} />
                          <span
                            className={cn(
                              "text-xs font-semibold tabular-nums",
                              deltaColorClass(rev.delta),
                            )}
                          >
                            {formatDeltaRupiah(rev.delta)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          Diajukan oleh{" "}
                          <span className="font-medium text-slate-700">
                            {rev.requester.name}
                          </span>{" "}
                          • {formatDateTimeID(rev.requested_at)}
                        </p>
                      </div>

                      {isPending && (
                        <div className="flex flex-wrap items-center gap-2">
                          {canMutateRevision && isProgramWritable && (
                            <button
                              type="button"
                              disabled={deleteRevisionMutation.isPending}
                              onClick={() => confirmDeleteRevision(rev)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              <Trash2 className="size-3.5" />
                              Hapus
                            </button>
                          )}
                          {canReviewRevision && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevisionReviewTarget(attachProgramRef(rev))
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                            >
                              <ClipboardCheck className="size-3.5" />
                              Review Keuangan
                            </button>
                          )}
                          {canDecideRevisionFor(rev) && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevisionDecisionTarget(attachProgramRef(rev))
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-linear-to-br from-emerald-700 to-emerald-800 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:from-emerald-600 hover:to-emerald-700"
                            >
                              <Gavel className="size-3.5" />
                              Putuskan Revisi
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">
                        Alasan Revisi:
                      </span>{" "}
                      {rev.reason}
                    </div>

                    <BudgetDiffView
                      previousItems={rev.previous_items}
                      proposedItems={rev.proposed_items}
                      previousTotal={rev.previous_total}
                      proposedTotal={rev.proposed_total}
                    />

                    {(revApprovals.length > 0 || revReviews.length > 0) && (
                      <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 md:grid-cols-2">
                        <div className="space-y-2">
                          <p className="text-[11px] font-semibold text-slate-500 uppercase">
                            Keputusan Keimaman ({revApprovals.length})
                          </p>
                          {revApprovals.length === 0 ? (
                            <p className="text-xs text-slate-400">
                              Belum ada keputusan.
                            </p>
                          ) : (
                            revApprovals.map((a) => (
                              <div
                                key={a.id}
                                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <DecisionBadge decision={a.decision} />
                                  <span className="text-[11px] text-slate-400">
                                    {formatDateTimeID(a.decided_at)}
                                  </span>
                                </div>
                                <p className="mt-1.5 text-slate-700">
                                  {a.notes || "Tanpa catatan tambahan."}
                                </p>
                                <p className="mt-1 text-[11px] text-slate-400">
                                  Oleh {a.approver.name}
                                </p>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="space-y-2">
                          <p className="text-[11px] font-semibold text-slate-500 uppercase">
                            Review Keuangan Opsional ({revReviews.length})
                          </p>
                          {revReviews.length === 0 ? (
                            <p className="text-xs text-slate-400">
                              Belum ada review Keuangan.
                            </p>
                          ) : (
                            revReviews.map((r) => (
                              <div
                                key={r.id}
                                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <ReviewStatusBadge status={r.status} />
                                  <span className="text-[11px] text-slate-400">
                                    {formatDateTimeID(r.reviewed_at)}
                                  </span>
                                </div>
                                <p className="mt-1.5 text-slate-700">
                                  {r.notes}
                                </p>
                                {r.recommendations && (
                                  <p className="mt-1 text-slate-500">
                                    <span className="font-medium text-slate-700">
                                      Rekomendasi:
                                    </span>{" "}
                                    {r.recommendations}
                                  </p>
                                )}
                                <p className="mt-1 text-[11px] text-slate-400">
                                  Oleh {r.reviewer.name}
                                </p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "reviews" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Gavel className="h-4 w-4 text-slate-400" />
                Riwayat Keputusan Keimaman
              </h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {approvals.length}
              </span>
            </div>

            {loadingApprovals ? (
              <p className="text-sm text-slate-500">
                Memuat riwayat keputusan...
              </p>
            ) : approvals.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-400">
                Belum ada keputusan Keimaman untuk Program Amal Solih ini.
              </p>
            ) : (
              <div className="space-y-3">
                {approvals.map((entry) => (
                  <article
                    key={entry.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <DecisionBadge decision={entry.decision} />
                      <span className="text-[11px] text-slate-400">
                        {formatDateTimeID(entry.decided_at)}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm text-slate-700">
                      {entry.notes || "Tanpa catatan tambahan."}
                    </p>
                    <p className="mt-2 text-xs text-slate-500">
                      Oleh{" "}
                      <span className="font-medium text-slate-700">
                        {entry.approver.name}
                      </span>{" "}
                      ({entry.approver.role.name})
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ClipboardCheck className="h-4 w-4 text-slate-400" />
                Riwayat Pemeriksaan Keuangan
              </h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {reviews.length}
              </span>
            </div>

            {loadingReviews ? (
              <p className="text-sm text-slate-500">
                Memuat riwayat pemeriksaan...
              </p>
            ) : reviews.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-400">
                Belum ada catatan pemeriksaan anggaran dari tim Keuangan.
              </p>
            ) : (
              <div className="space-y-3">
                {reviews.map((entry) => (
                  <article
                    key={entry.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <ReviewStatusBadge status={entry.status} />
                      <span className="text-[11px] text-slate-400">
                        {formatDateTimeID(entry.reviewed_at)}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm text-slate-700">
                      {entry.notes}
                    </p>
                    {entry.recommendations && (
                      <div className="mt-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                        <span className="font-semibold text-slate-700">
                          Rekomendasi:
                        </span>{" "}
                        {entry.recommendations}
                      </div>
                    )}
                    <p className="mt-2 text-xs text-slate-500">
                      Oleh{" "}
                      <span className="font-medium text-slate-700">
                        {entry.reviewer.name}
                      </span>{" "}
                      ({entry.reviewer.role.name})
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal Konfirmasi Submit Program */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Ajukan Program Amal Solih?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Program <span className="font-semibold">{program.name}</span>{" "}
              dengan total anggaran{" "}
              <span className="font-semibold">
                {formatRupiah(program.total_budget)}
              </span>{" "}
              akan dikirim ke Keimaman untuk ditinjau. Selama berstatus{" "}
              <span className="font-medium">Diajukan</span>, data tidak dapat
              diedit.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitMutation.isPending}
                onClick={() => submitMutation.mutate()}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {submitMutation.isPending
                  ? "Mengajukan..."
                  : "Ya, Ajukan Sekarang"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDecisionModal && (
        <ApprovalDecisionModal
          key={program.id}
          program={program}
          latestReview={latestReview}
          onClose={() => setShowDecisionModal(false)}
          onSuccess={(message) => {
            setShowDecisionModal(false);
            setActiveTab("reviews");
            setFeedback({ type: "success", text: message });
          }}
        />
      )}

      {showReviewModal && (
        <BudgetReviewModal
          key={program.id}
          program={program}
          onClose={() => setShowReviewModal(false)}
          onSuccess={(message) => {
            setShowReviewModal(false);
            setActiveTab("reviews");
            setFeedback({ type: "success", text: message });
          }}
        />
      )}

      {/* Modal Form Pengajuan Revisi Anggaran */}
      {showRevisionFormModal && (
        <BudgetRevisionFormModal
          key={program.id}
          program={program}
          onClose={() => setShowRevisionFormModal(false)}
          onSuccess={(message) => {
            setShowRevisionFormModal(false);
            setActiveTab("revisions");
            setFeedback({ type: "success", text: message });
          }}
        />
      )}

      {/* Modal Review Keuangan Opsional untuk Revisi */}
      {revisionReviewTarget && (
        <BudgetRevisionReviewModal
          key={revisionReviewTarget.id}
          revision={revisionReviewTarget}
          onClose={() => setRevisionReviewTarget(null)}
          onSuccess={(message) => {
            setRevisionReviewTarget(null);
            setActiveTab("revisions");
            setFeedback({ type: "success", text: message });
          }}
        />
      )}

      {/* Modal Keputusan Keimaman untuk Revisi */}
      {revisionDecisionTarget && (
        <BudgetRevisionDecisionModal
          key={revisionDecisionTarget.id}
          revision={revisionDecisionTarget}
          latestReview={revisionDecisionTarget.reviews?.[0] ?? null}
          onClose={() => setRevisionDecisionTarget(null)}
          onSuccess={(message) => {
            setRevisionDecisionTarget(null);
            setActiveTab("revisions");
            setFeedback({ type: "success", text: message });
          }}
        />
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        variant="danger"
        title="Hapus Draft Program Amal Solih?"
        description="Draft Program Amal Solih ini akan dihapus permanen beserta seluruh rincian anggaran dan tim pelaksananya."
        details={[
          { label: "Kode", value: program.code },
          { label: "Nama Program", value: program.name, highlight: true },
        ]}
        warningText="Aksi ini tidak dapat dibatalkan. Gunakan fitur Arsipkan jika ingin menyimpan riwayat program."
        confirmLabel="Ya, Hapus Draft"
        loadingLabel="Menghapus..."
        isLoading={deleteMutation.isPending}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeleteDialogOpen(false);
        }}
        onConfirm={() => {
          deleteMutation.mutate(undefined, {
            onSettled: () => setDeleteDialogOpen(false),
          });
        }}
      />

      <ConfirmDialog
        open={archiveDialogOpen}
        variant={program.is_archived ? "default" : "warning"}
        title={
          program.is_archived
            ? "Buka Kembali Arsip Program Amal Solih?"
            : "Arsipkan Program Amal Solih?"
        }
        description={
          program.is_archived
            ? "Program akan dikembalikan ke daftar aktif dan tampil kembali pada monitoring serta ringkasan dashboard."
            : "Program yang diarsipkan akan disembunyikan dari daftar aktif dan dikunci dari perubahan operasional."
        }
        details={[
          { label: "Kode", value: program.code },
          { label: "Nama Program", value: program.name, highlight: true },
          { label: "Divisi", value: program.division.name },
        ]}
        warningText={
          program.is_archived
            ? "Aktivitas pembukaan arsip akan dicatat di Audit Trail."
            : "Data historis tetap tersimpan aman dan aktivitas pengarsipan akan dicatat di Audit Trail."
        }
        confirmLabel={program.is_archived ? "Ya, Buka Arsip" : "Ya, Arsipkan"}
        loadingLabel="Memproses..."
        isLoading={archiveMutation.isPending}
        onCancel={() => {
          if (!archiveMutation.isPending) setArchiveDialogOpen(false);
        }}
        onConfirm={() => {
          archiveMutation.mutate(!program.is_archived, {
            onSettled: () => setArchiveDialogOpen(false),
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteRevisionTarget)}
        variant="danger"
        title="Hapus Pengajuan Revisi Anggaran?"
        description="Pengajuan revisi anggaran yang masih menunggu keputusan ini akan dihapus."
        details={
          deleteRevisionTarget
            ? [
                {
                  label: "Nomor Revisi",
                  value: `Revisi #${deleteRevisionTarget.revision_number}`,
                  highlight: true,
                },
                {
                  label: "Alasan",
                  value: deleteRevisionTarget.reason,
                },
              ]
            : undefined
        }
        warningText="Aksi ini tidak dapat dibatalkan. Anda perlu mengajukan revisi baru jika masih diperlukan."
        confirmLabel="Ya, Hapus Revisi"
        loadingLabel="Menghapus..."
        isLoading={deleteRevisionMutation.isPending}
        onCancel={() => {
          if (!deleteRevisionMutation.isPending) setDeleteRevisionTarget(null);
        }}
        onConfirm={() => {
          if (deleteRevisionTarget) {
            deleteRevisionMutation.mutate(deleteRevisionTarget.id, {
              onSettled: () => setDeleteRevisionTarget(null),
            });
          }
        }}
      />
    </div>
  );
}
