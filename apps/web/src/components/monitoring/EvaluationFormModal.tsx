import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, FileEdit, Wallet, X } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useEffect, useState } from "react";
import {
  type EvaluationStatus,
  monitoringApi,
  type ProgramEvaluation,
} from "../../lib/api";
import { cn, formatRupiah } from "../../lib/utils";
import { Input } from "../ui/input";

interface EvaluationFormModalProps {
  programId: string;
  programCode?: string;
  programName?: string;
  totalBudget?: number;
  totalSpent?: number;
  initialEvaluation?: ProgramEvaluation | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const EVAL_CHOICES: {
  value: EvaluationStatus;
  label: string;
  desc: string;
  activeClass: string;
  icon: typeof CheckCircle2;
}[] = [
  {
    value: "in_progress",
    label: "Sedang Dievaluasi",
    desc: "Simpan sementara sebagai draft evaluasi.",
    activeClass: "border-amber-500 bg-amber-50 text-amber-900",
    icon: Clock,
  },
  {
    value: "completed",
    label: "Selesai Dievaluasi",
    desc: "Finalisasi evaluasi & kunci log progres.",
    activeClass: "border-emerald-500 bg-emerald-50 text-emerald-900",
    icon: CheckCircle2,
  },
  {
    value: "not_evaluated",
    label: "Belum Dievaluasi",
    desc: "Tandai belum masuk tahap penilaian.",
    activeClass: "border-slate-500 bg-slate-100 text-slate-900",
    icon: FileEdit,
  },
];

function isValidOptionalURL(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      Boolean(parsed.host)
    );
  } catch {
    return false;
  }
}

export function EvaluationFormModal({
  programId,
  programCode,
  programName,
  totalBudget,
  totalSpent,
  initialEvaluation,
  onClose,
  onSuccess,
}: EvaluationFormModalProps) {
  const queryClient = useQueryClient();

  const evalQuery = useQuery({
    queryKey: ["monitoring", "evaluation", programId],
    queryFn: () => monitoringApi.getProgramEvaluation(programId),
    staleTime: 0,
  });

  const existingEvaluation =
    evalQuery.data !== undefined
      ? evalQuery.data.data
      : (initialEvaluation ?? null);

  const [initialized, setInitialized] = useState(Boolean(initialEvaluation));
  const [status, setStatus] = useState<EvaluationStatus>(
    initialEvaluation?.status ?? "completed",
  );
  const [executionResult, setExecutionResult] = useState(
    initialEvaluation?.execution_result ?? "",
  );
  const [achievedTargets, setAchievedTargets] = useState(
    initialEvaluation?.achieved_targets ?? "",
  );
  const [unachievedTargets, setUnachievedTargets] = useState(
    initialEvaluation?.unachieved_targets ?? "",
  );
  const [obstacles, setObstacles] = useState(
    initialEvaluation?.obstacles ?? "",
  );
  const [improvementSuggestions, setImprovementSuggestions] = useState(
    initialEvaluation?.improvement_suggestions ?? "",
  );
  const [documentationUrl, setDocumentationUrl] = useState(
    initialEvaluation?.documentation_url ?? "",
  );
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (initialized || evalQuery.isLoading) return;
    const loaded = evalQuery.data?.data;
    if (loaded) {
      setStatus(loaded.status);
      setExecutionResult(loaded.execution_result ?? "");
      setAchievedTargets(loaded.achieved_targets ?? "");
      setUnachievedTargets(loaded.unachieved_targets ?? "");
      setObstacles(loaded.obstacles ?? "");
      setImprovementSuggestions(loaded.improvement_suggestions ?? "");
      setDocumentationUrl(loaded.documentation_url ?? "");
    }
    setInitialized(true);
  }, [initialized, evalQuery.isLoading, evalQuery.data]);

  const isUpdate = Boolean(existingEvaluation);
  const requiresFinalFields = status === "completed";

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        status,
        execution_result: executionResult.trim(),
        achieved_targets: achievedTargets.trim(),
        unachieved_targets: unachievedTargets.trim(),
        obstacles: obstacles.trim(),
        improvement_suggestions: improvementSuggestions.trim(),
        documentation_url: documentationUrl.trim(),
      };
      if (isUpdate) {
        return monitoringApi.updateEvaluation(programId, payload);
      }
      return monitoringApi.createEvaluation(programId, payload);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["monitoring"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      onSuccess(res.message);
    },
    onError: (err: Error) => {
      setLocalError(err.message);
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (status === "completed") {
      if ([...executionResult.trim()].length < 5) {
        setLocalError(
          "Hasil pelaksanaan wajib diisi minimal 5 karakter saat menyelesaikan evaluasi.",
        );
        return;
      }
      if ([...achievedTargets.trim()].length < 5) {
        setLocalError(
          "Target yang tercapai wajib diisi minimal 5 karakter saat menyelesaikan evaluasi.",
        );
        return;
      }
    } else if (status === "in_progress") {
      const hasAnyNote = Boolean(
        executionResult.trim() ||
        achievedTargets.trim() ||
        unachievedTargets.trim() ||
        obstacles.trim() ||
        improvementSuggestions.trim(),
      );
      if (!hasAnyNote) {
        setLocalError(
          "Isi minimal satu catatan evaluasi saat menyimpan status Sedang Dievaluasi.",
        );
        return;
      }
    }

    if (!isValidOptionalURL(documentationUrl)) {
      setLocalError(
        "URL dokumentasi harus diawali http:// atau https:// yang valid.",
      );
      return;
    }

    saveMutation.mutate();
  };

  const displayRealization =
    totalSpent ?? existingEvaluation?.total_realization ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <motion.form
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        onSubmit={handleSubmit}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            {programCode && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                {programCode}
              </span>
            )}
            <h3 className="mt-1 text-lg font-bold text-slate-900">
              {isUpdate
                ? "Perbarui Evaluasi Akhir"
                : "Buat Evaluasi Akhir Program Amal Solih"}
            </h3>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {programName ?? "Program Amal Solih"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal evaluasi akhir"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {/* Info Sinkronisasi Total Realisasi */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 text-slate-700">
              <Wallet className="size-4 shrink-0 text-slate-400" />
              <div>
                <p className="font-semibold text-slate-800">
                  Total Realisasi Anggaran (Otomatis dari Buku Besar)
                </p>
                <p className="text-[11px] text-slate-500">
                  Nilai <span className="font-mono">total_realization</span>{" "}
                  disinkronkan server saat evaluasi disimpan.
                </p>
              </div>
            </div>
            <div className="text-right tabular-nums">
              <p className="text-sm font-bold text-slate-900">
                {formatRupiah(displayRealization)}
              </p>
              {totalBudget !== undefined && (
                <p className="text-[11px] text-slate-500">
                  dari pagu {formatRupiah(totalBudget)}
                </p>
              )}
            </div>
          </div>

          {localError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {localError}
            </div>
          )}

          {evalQuery.isLoading && !initialized ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Memuat data evaluasi akhir...
            </div>
          ) : (
            <>
              <div>
                <p className="mb-2 text-xs font-semibold text-slate-700">
                  Status Evaluasi
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {EVAL_CHOICES.map((opt) => {
                    const Icon = opt.icon;
                    const active = status === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setStatus(opt.value);
                          setLocalError(null);
                        }}
                        className={cn(
                          "rounded-xl border p-3 text-left transition",
                          active
                            ? opt.activeClass
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                        )}
                      >
                        <Icon className="h-4 w-4" />
                        <p className="mt-1.5 text-xs font-bold">{opt.label}</p>
                        <p className="mt-0.5 text-[11px] leading-snug opacity-80">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="eval-result"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Hasil Pelaksanaan{" "}
                  {requiresFinalFields
                    ? "(Wajib, min. 5 karakter)"
                    : "(Opsional)"}
                </label>
                <textarea
                  id="eval-result"
                  rows={3}
                  required={requiresFinalFields}
                  value={executionResult}
                  onChange={(e) => setExecutionResult(e.target.value)}
                  placeholder="Ringkasan keseluruhan jalannya pelaksanaan Program Amal Solih..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="eval-achieved"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Target yang Tercapai{" "}
                    {requiresFinalFields
                      ? "(Wajib, min. 5 karakter)"
                      : "(Opsional)"}
                  </label>
                  <textarea
                    id="eval-achieved"
                    rows={3}
                    required={requiresFinalFields}
                    value={achievedTargets}
                    onChange={(e) => setAchievedTargets(e.target.value)}
                    placeholder="Output dan capaian positif yang berhasil dipenuhi..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor="eval-unachieved"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Target yang Belum Tercapai (Opsional)
                  </label>
                  <textarea
                    id="eval-unachieved"
                    rows={3}
                    value={unachievedTargets}
                    onChange={(e) => setUnachievedTargets(e.target.value)}
                    placeholder="Bagian rencana yang belum optimal atau tertunda..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="eval-obstacles"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Kendala Utama (Opsional)
                  </label>
                  <textarea
                    id="eval-obstacles"
                    rows={3}
                    value={obstacles}
                    onChange={(e) => setObstacles(e.target.value)}
                    placeholder="Hambatan signifikan selama persiapan hingga pelaksanaan..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor="eval-suggestions"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Saran Perbaikan (Opsional)
                  </label>
                  <textarea
                    id="eval-suggestions"
                    rows={3}
                    value={improvementSuggestions}
                    onChange={(e) => setImprovementSuggestions(e.target.value)}
                    placeholder="Rekomendasi perbaikan untuk Tahun Amal Solih berikutnya..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="eval-doc-url"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  URL Laporan / Dokumentasi Evaluasi (Opsional)
                </label>
                <Input
                  id="eval-doc-url"
                  type="url"
                  value={documentationUrl}
                  onChange={(e) => setDocumentationUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                />
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={
              saveMutation.isPending || (evalQuery.isLoading && !initialized)
            }
            className="group/btn relative h-10 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-5 text-sm font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700 disabled:opacity-50"
          >
            {saveMutation.isPending
              ? "Menyimpan..."
              : isUpdate
                ? "Simpan Perubahan Evaluasi"
                : "Simpan Evaluasi Akhir"}
            <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            <span className="absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-linear-to-r from-transparent via-indigo-400 to-transparent opacity-0 blur-xs transition duration-500 group-hover/btn:opacity-100" />
          </button>
        </div>
      </motion.form>
    </div>
  );
}
