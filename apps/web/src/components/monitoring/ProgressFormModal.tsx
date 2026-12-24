import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useState } from "react";
import { monitoringApi, type ProgramStatus } from "../../lib/api";
import { cn } from "../../lib/utils";
import { Input } from "../ui/input";
import { ProgressBar } from "./MonitoringBadges";

interface ProgressFormModalProps {
  programId: string;
  programCode?: string;
  programName?: string;
  currentStatus: ProgramStatus;
  currentPercent: number;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const PRESET_PERCENTS = [0, 25, 50, 75, 100];

function getNowDateTimeLocalInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

function toRFC3339FromLocal(localValue: string): string | undefined {
  if (!localValue.trim()) return undefined;
  const parsed = new Date(localValue);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
}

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

export function ProgressFormModal({
  programId,
  programCode,
  programName,
  currentStatus,
  currentPercent,
  onClose,
  onSuccess,
}: ProgressFormModalProps) {
  const queryClient = useQueryClient();
  const [percent, setPercent] = useState<number>(
    Math.min(100, Math.max(0, currentPercent)),
  );
  const [recordedAtLocal, setRecordedAtLocal] = useState(
    getNowDateTimeLocalInput(),
  );
  const [progressNote, setProgressNote] = useState("");
  const [obstacles, setObstacles] = useState("");
  const [documentationUrl, setDocumentationUrl] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: () =>
      monitoringApi.createProgress(programId, {
        progress_percent: percent,
        progress_note: progressNote.trim(),
        obstacles: obstacles.trim() || undefined,
        documentation_url: documentationUrl.trim() || undefined,
        recorded_at: toRFC3339FromLocal(recordedAtLocal),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["monitoring"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      queryClient.invalidateQueries({ queryKey: ["finance"] });
      onSuccess(res.message);
    },
    onError: (err: Error) => {
      setLocalError(err.message);
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
      setLocalError(
        "Persentase progres harus bilangan bulat antara 0 sampai 100.",
      );
      return;
    }
    if ([...progressNote.trim()].length < 5) {
      setLocalError("Catatan progres wajib diisi minimal 5 karakter.");
      return;
    }
    if (!isValidOptionalURL(documentationUrl)) {
      setLocalError(
        "URL dokumentasi harus diawali http:// atau https:// yang valid.",
      );
      return;
    }

    createMutation.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <motion.form
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        onSubmit={handleSubmit}
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            {programCode && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                {programCode}
              </span>
            )}
            <h3 className="mt-1 text-lg font-bold text-slate-900">
              Catat Progres Pelaksanaan
            </h3>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {programName ?? "Program Amal Solih"} • Saat ini {currentPercent}%
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal catat progres"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {localError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {localError}
            </div>
          )}

          {/* Persentase Progres */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="prog-percent-input"
                className="text-xs font-semibold text-slate-700"
              >
                Persentase Capaian (0–100%)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="prog-percent-input"
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  required
                  value={percent}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    setPercent(
                      Number.isNaN(n) ? 0 : Math.max(0, Math.min(100, n)),
                    );
                  }}
                  className="h-8 w-20 rounded-lg border border-slate-300 bg-white px-2.5 text-right text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-slate-900"
                />
                <span className="text-xs font-semibold text-slate-500">%</span>
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={100}
              step={1}
              aria-label="Slider persentase progres"
              value={percent}
              onChange={(e) => setPercent(Number.parseInt(e.target.value, 10))}
              className="h-2 w-full cursor-pointer accent-slate-900"
            />

            <ProgressBar percent={percent} size="md" showLabel={false} />

            <div className="flex flex-wrap gap-1.5">
              {PRESET_PERCENTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPercent(preset)}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-xs font-medium transition tabular-nums",
                    percent === preset
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
                  )}
                >
                  {preset}%
                </button>
              ))}
            </div>
          </div>

          {/* Info Transisi Status Otomatis */}
          {percent === 100 ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs text-teal-900">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <span>
                Menyimpan progres <strong>100%</strong> akan otomatis mengubah
                status Program Amal Solih menjadi <strong>Selesai</strong> dan
                membuka tahap Evaluasi Akhir. Pastikan tidak ada revisi anggaran
                yang masih menunggu keputusan Keimaman.
              </span>
            </div>
          ) : currentStatus === "approved" && percent > 0 ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span>
                Status Program Amal Solih akan otomatis beralih dari{" "}
                <strong>Disetujui</strong> menjadi <strong>Berjalan</strong>.
              </span>
            </div>
          ) : percent < currentPercent ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>
                Persentase lebih rendah dari capaian saat ini ({currentPercent}
                %). Bila ini laporan susulan (tanggal lebih lama), persentase
                program tetap mengikuti catatan bertanggal paling baru.
              </span>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="prog-recorded-date"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Tanggal Pencatatan Progres
            </label>
            <Input
              id="prog-recorded-date"
              type="datetime-local"
              required
              value={recordedAtLocal}
              onChange={(e) => setRecordedAtLocal(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="prog-note"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Catatan Perkembangan (Wajib, min. 5 karakter)
            </label>
            <textarea
              id="prog-note"
              rows={3}
              required
              value={progressNote}
              onChange={(e) => setProgressNote(e.target.value)}
              placeholder="Uraikan progres kegiatan yang telah dicapai pada periode ini..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="prog-obstacles"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Kendala di Lapangan (Opsional)
            </label>
            <textarea
              id="prog-obstacles"
              rows={2}
              value={obstacles}
              onChange={(e) => setObstacles(e.target.value)}
              placeholder="Catat hambatan teknis, jadwal, atau koordinasi jika ada..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="prog-doc-url"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              URL Dokumentasi (Opsional)
            </label>
            <Input
              id="prog-doc-url"
              type="url"
              value={documentationUrl}
              onChange={(e) => setDocumentationUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
            />
          </div>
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
            disabled={createMutation.isPending}
            className="group/btn relative h-10 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-5 text-sm font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700 disabled:opacity-50"
          >
            {createMutation.isPending ? "Menyimpan..." : "Simpan Progres"}
            <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            <span className="absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-linear-to-r from-transparent via-indigo-400 to-transparent opacity-0 blur-xs transition duration-500 group-hover/btn:opacity-100" />
          </button>
        </div>
      </motion.form>
    </div>
  );
}
