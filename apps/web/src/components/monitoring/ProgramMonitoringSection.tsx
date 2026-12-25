import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Award,
  CheckCircle2,
  ClipboardEdit,
  ExternalLink,
  Lock,
  Plus,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import {
  type AuthUser,
  monitoringApi,
  type Program,
  type ProgramProgress,
} from "../../lib/api";
import { formatDateTimeID, formatRupiah } from "../../lib/utils";
import { ProgramStatusBadge } from "../programs/ProgramStatusBadge";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { EvaluationFormModal } from "./EvaluationFormModal";
import {
  EvaluationStatusBadge,
  ProgressBar,
  safeExternalHref,
} from "./MonitoringBadges";
import { ProgressFormModal } from "./ProgressFormModal";

interface ProgramMonitoringSectionProps {
  user: AuthUser;
  program: Program;
  totalSpent?: number;
  onFeedback: (feedback: { type: "success" | "error"; text: string }) => void;
}

export function ProgramMonitoringSection({
  user,
  program,
  totalSpent,
  onFeedback,
}: ProgramMonitoringSectionProps) {
  const queryClient = useQueryClient();
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [showEvalModal, setShowEvalModal] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean;
    entry: ProgramProgress | null;
  }>({ open: false, entry: null });

  const { data: progressRes, isLoading: loadingProgress } = useQuery({
    queryKey: ["monitoring", "progress", program.id],
    queryFn: () => monitoringApi.listProgramProgress(program.id),
  });

  const { data: evalRes, isLoading: loadingEval } = useQuery({
    queryKey: ["monitoring", "evaluation", program.id],
    queryFn: () => monitoringApi.getProgramEvaluation(program.id),
  });

  const deleteProgressMutation = useMutation({
    mutationFn: (progressId: string) =>
      monitoringApi.deleteProgress(progressId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["monitoring"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      setDeleteDialog((prev) => ({ ...prev, open: false }));
      onFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => {
      setDeleteDialog((prev) => ({ ...prev, open: false }));
      onFeedback({ type: "error", text: err.message });
    },
  });

  const entries = progressRes?.data ?? [];
  const meta = progressRes?.meta;
  const evaluation = evalRes?.data ?? null;

  const isWritableContext =
    !program.is_archived && program.work_year.is_active;

  const canMutateProgram =
    user.role.code === "admin" ||
    (user.role.code === "divisi" && user.division_id === program.division_id);

  const currentStatus = meta?.program_status ?? program.status;
  const currentPercent = meta?.progress_percent ?? program.progress_percent;

  const canAddProgress =
    canMutateProgram &&
    isWritableContext &&
    (currentStatus === "approved" || currentStatus === "in_progress");

  const progressLocked = Boolean(meta?.progress_locked);
  const canDeleteProgress =
    canMutateProgram &&
    isWritableContext &&
    !progressLocked &&
    (currentStatus === "approved" ||
      currentStatus === "in_progress" ||
      currentStatus === "completed");

  const canEvaluate =
    (user.role.code === "keimaman" ||
      user.role.code === "admin" ||
      (user.role.code === "divisi" &&
        user.division_id === program.division_id)) &&
    isWritableContext &&
    currentStatus === "completed";

  const evalDocLink = safeExternalHref(evaluation?.documentation_url);

  return (
    <div className="space-y-6">
      {/* Bagian 1: Ringkasan & Riwayat Progres Pelaksanaan */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Activity className="h-4 w-4 text-slate-400" />
                Progres Pelaksanaan Program Amal Solih
              </h3>
              <ProgramStatusBadge status={currentStatus} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {currentStatus === "approved" || currentStatus === "in_progress"
                ? "Catat capaian berkala (0–100%). Status otomatis menjadi Berjalan saat > 0% dan Selesai saat 100%."
                : currentStatus === "completed"
                  ? "Program Amal Solih telah selesai dilaksanakan (100%)."
                  : "Pencatatan progres mulai aktif setelah Program Amal Solih berstatus Disetujui."}
            </p>
          </div>

          {canAddProgress && (
            <button
              type="button"
              onClick={() => setShowProgressModal(true)}
              className="group/btn relative inline-flex items-center gap-1.5 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Catat Progres
              <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            </button>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600">
              Capaian Pelaksanaan Terkini ({entries.length} laporan)
            </span>
            {progressLocked && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <Lock className="size-3" />
                Terkunci (evaluasi selesai)
              </span>
            )}
          </div>
          <ProgressBar percent={currentPercent} size="md" />
        </div>

        {loadingProgress ? (
          <p className="py-6 text-center text-sm text-slate-500">
            Memuat riwayat progres pelaksanaan...
          </p>
        ) : entries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-400">
            Belum ada laporan progres pelaksanaan yang tercatat.
          </div>
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => {
              const docLink = safeExternalHref(entry.documentation_url);
              return (
                <article
                  key={entry.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-800 tabular-nums">
                        {entry.progress_percent}%
                      </span>
                      <span className="text-xs font-medium text-slate-700">
                        {formatDateTimeID(entry.recorded_at)}
                      </span>
                      <span className="text-xs text-slate-400">
                        • Oleh {entry.recorder.name} ({entry.recorder.role.name}
                        )
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {docLink && (
                        <a
                          href={docLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-1 text-xs font-medium text-sky-700 hover:bg-sky-100"
                        >
                          <ExternalLink className="size-3" />
                          Dokumentasi
                        </a>
                      )}
                      {canDeleteProgress && (
                        <button
                          type="button"
                          onClick={() => setDeleteDialog({ open: true, entry })}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="size-3" />
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="mt-2.5 whitespace-pre-line text-sm text-slate-800">
                    {entry.progress_note}
                  </p>

                  {entry.obstacles && (
                    <div className="mt-2.5 rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                      <span className="font-semibold">Kendala:</span>{" "}
                      {entry.obstacles}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Bagian 2: Evaluasi Akhir Program Amal Solih */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Award className="h-4 w-4 text-slate-400" />
                Evaluasi Akhir Program Amal Solih
              </h3>
              <EvaluationStatusBadge
                status={evaluation?.status ?? "not_evaluated"}
              />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {!program.work_year.is_active
                ? `Tahun Amal Solih ${program.work_year.year} bersifat read-only sehingga evaluasi akhir tidak dapat diubah.`
                : "Evaluasi akhir diisi oleh divisi penanggung jawab (atau Keimaman/Admin) setelah Program Amal Solih mencapai 100% (berstatus Selesai)."}
            </p>
          </div>

          {canEvaluate && (
            <button
              type="button"
              onClick={() => setShowEvalModal(true)}
              className="group/btn relative inline-flex items-center gap-1.5 rounded-lg bg-linear-to-br from-emerald-700 to-emerald-800 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:from-emerald-600 hover:to-emerald-700"
            >
              <ClipboardEdit className="h-3.5 w-3.5" />
              {evaluation ? "Edit Evaluasi Akhir" : "Isi Evaluasi Akhir"}
              <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-emerald-300 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            </button>
          )}
        </div>

        {loadingEval ? (
          <p className="py-6 text-center text-sm text-slate-500">
            Memuat evaluasi akhir...
          </p>
        ) : currentStatus !== "completed" ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center text-xs text-slate-500">
            Tahap Evaluasi Akhir terbuka otomatis setelah progres pelaksanaan
            mencapai <strong>100% (Selesai)</strong>.
          </div>
        ) : !evaluation ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 px-4 py-8 text-center">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-emerald-900">
                Tahap Evaluasi Akhir Sudah Terbuka
              </p>
              <p className="text-xs text-emerald-800/90">
                {canEvaluate
                  ? "Program Amal Solih telah mencapai 100% (Selesai). Silakan isi evaluasi akhir hasil pelaksanaan."
                  : !program.work_year.is_active
                    ? `Program Amal Solih telah selesai, namun Tahun Amal Solih ${program.work_year.year} bersifat read-only.`
                    : "Program Amal Solih telah mencapai 100% (Selesai) dan menunggu pengisian evaluasi akhir oleh divisi penanggung jawab, Keimaman, atau Admin."}
              </p>
            </div>
            {canEvaluate && (
              <button
                type="button"
                onClick={() => setShowEvalModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-linear-to-br from-emerald-700 to-emerald-800 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:from-emerald-600 hover:to-emerald-700"
              >
                <ClipboardEdit className="h-3.5 w-3.5" />
                Isi Evaluasi Akhir Sekarang
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Total Realisasi Tercatat
                </p>
                <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                  {formatRupiah(evaluation.total_realization)}
                </p>
                <p className="text-[11px] text-slate-400">
                  Pagu: {formatRupiah(program.total_budget)}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Evaluator
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {evaluation.evaluator?.name ?? "Belum ditetapkan"}
                </p>
                <p className="text-[11px] text-slate-400">
                  {evaluation.evaluator?.role.name ?? "—"}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Waktu Finalisasi Evaluasi
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {evaluation.evaluated_at
                    ? formatDateTimeID(evaluation.evaluated_at)
                    : "Belum difinalisasi"}
                </p>
                {evalDocLink && (
                  <a
                    href={evalDocLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
                  >
                    <ExternalLink className="size-3" />
                    Buka Laporan Evaluasi
                  </a>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 md:col-span-2">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase">
                  <CheckCircle2 className="size-3.5 text-emerald-600" />
                  Hasil Pelaksanaan
                </h4>
                <p className="mt-1.5 whitespace-pre-line text-sm text-slate-800">
                  {evaluation.execution_result || "—"}
                </p>
              </div>

              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-4">
                <h4 className="text-xs font-semibold text-emerald-800 uppercase">
                  Target yang Tercapai
                </h4>
                <p className="mt-1.5 whitespace-pre-line text-sm text-slate-800">
                  {evaluation.achieved_targets || "—"}
                </p>
              </div>

              <div className="rounded-xl border border-amber-200/70 bg-amber-50/40 p-4">
                <h4 className="text-xs font-semibold text-amber-800 uppercase">
                  Target yang Belum Tercapai
                </h4>
                <p className="mt-1.5 whitespace-pre-line text-sm text-slate-800">
                  {evaluation.unachieved_targets || "Tidak ada catatan."}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h4 className="text-xs font-semibold text-slate-500 uppercase">
                  Kendala Utama
                </h4>
                <p className="mt-1.5 whitespace-pre-line text-sm text-slate-800">
                  {evaluation.obstacles || "Tidak ada catatan kendala."}
                </p>
              </div>

              <div className="rounded-xl border border-sky-200/70 bg-sky-50/40 p-4">
                <h4 className="text-xs font-semibold text-sky-800 uppercase">
                  Saran Perbaikan
                </h4>
                <p className="mt-1.5 whitespace-pre-line text-sm text-slate-800">
                  {evaluation.improvement_suggestions ||
                    "Belum ada saran perbaikan."}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Modal Catat Progres */}
      {showProgressModal && (
        <ProgressFormModal
          key={`prog-${program.id}`}
          programId={program.id}
          programCode={program.code}
          programName={program.name}
          currentStatus={currentStatus}
          currentPercent={currentPercent}
          onClose={() => setShowProgressModal(false)}
          onSuccess={(message) => {
            setShowProgressModal(false);
            onFeedback({ type: "success", text: message });
          }}
        />
      )}

      {/* Modal Evaluasi Akhir */}
      {showEvalModal && (
        <EvaluationFormModal
          key={`eval-${program.id}-${evaluation?.id ?? "new"}`}
          programId={program.id}
          programCode={program.code}
          programName={program.name}
          totalBudget={program.total_budget}
          totalSpent={totalSpent}
          initialEvaluation={evaluation}
          onClose={() => setShowEvalModal(false)}
          onSuccess={(message) => {
            setShowEvalModal(false);
            onFeedback({ type: "success", text: message });
          }}
        />
      )}

      {/* Aceternity ConfirmDialog Hapus Log Progres */}
      <ConfirmDialog
        open={deleteDialog.open}
        variant="danger"
        title="Hapus Log Progres Pelaksanaan?"
        description="Entri progres berikut akan dihapus dan persentase Program Amal Solih akan dihitung ulang otomatis."
        details={
          deleteDialog.entry
            ? [
                {
                  label: "Waktu Catat",
                  value: formatDateTimeID(deleteDialog.entry.recorded_at),
                },
                {
                  label: "Persentase",
                  value: `${deleteDialog.entry.progress_percent}%`,
                  highlight: true,
                },
                {
                  label: "Catatan",
                  value: deleteDialog.entry.progress_note,
                },
              ]
            : undefined
        }
        warningText="Jika log yang dihapus adalah laporan 100%, status Program Amal Solih akan otomatis kembali ke Berjalan atau Disetujui sesuai log tersisa."
        confirmLabel="Ya, Hapus Log"
        loadingLabel="Menghapus..."
        isLoading={deleteProgressMutation.isPending}
        onCancel={() => {
          if (!deleteProgressMutation.isPending) {
            setDeleteDialog((prev) => ({ ...prev, open: false }));
          }
        }}
        onConfirm={() => {
          if (deleteDialog.entry) {
            deleteProgressMutation.mutate(deleteDialog.entry.id);
          }
        }}
      />
    </div>
  );
}
