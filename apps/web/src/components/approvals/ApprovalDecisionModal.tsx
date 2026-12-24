import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, RotateCcw, X, XCircle } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useState } from "react";
import {
  type ApprovalDecision,
  approvalsApi,
  type BudgetReview,
  type Program,
} from "../../lib/api";
import { cn, formatDateTimeID, formatRupiah } from "../../lib/utils";
import { ReviewStatusBadge } from "../finance/ReviewStatusBadge";

interface ApprovalDecisionModalProps {
  program: Program;
  latestReview?: BudgetReview | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const DECISION_CHOICES: {
  value: ApprovalDecision;
  label: string;
  desc: string;
  activeClass: string;
  icon: typeof CheckCircle2;
}[] = [
  {
    value: "approved",
    label: "Setujui",
    desc: "Program siap dilaksanakan sesuai anggaran.",
    activeClass: "border-emerald-500 bg-emerald-50 text-emerald-900",
    icon: CheckCircle2,
  },
  {
    value: "revision_requested",
    label: "Minta Revisi",
    desc: "Kembalikan ke divisi agar diperbaiki.",
    activeClass: "border-amber-500 bg-amber-50 text-amber-900",
    icon: RotateCcw,
  },
  {
    value: "rejected",
    label: "Tolak",
    desc: "Hentikan pengajuan program ini.",
    activeClass: "border-red-500 bg-red-50 text-red-900",
    icon: XCircle,
  },
];

export function ApprovalDecisionModal({
  program,
  latestReview,
  onClose,
  onSuccess,
}: ApprovalDecisionModalProps) {
  const queryClient = useQueryClient();
  const [decision, setDecision] = useState<ApprovalDecision>("approved");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const needsNotes =
    decision === "revision_requested" || decision === "rejected";

  const decideMutation = useMutation({
    mutationFn: () =>
      approvalsApi.decide(program.id, {
        decision,
        notes: notes.trim(),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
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

    if (needsNotes && [...notes.trim()].length < 5) {
      setLocalError(
        "Catatan wajib diisi minimal 5 karakter untuk permintaan revisi atau penolakan.",
      );
      return;
    }

    decideMutation.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <motion.form
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
              {program.code}
            </span>
            <h3 className="mt-1.5 text-lg font-bold text-slate-900">
              Keputusan Persetujuan Keimaman
            </h3>
            <p className="mt-0.5 text-sm text-slate-600">{program.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal keputusan"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <div>
            <p className="text-slate-500">Divisi Penanggung Jawab</p>
            <p className="mt-0.5 font-semibold text-slate-900">
              {program.division.name}
            </p>
          </div>
          <div className="text-right">
            <p className="text-slate-500">Total Anggaran</p>
            <p className="mt-0.5 text-sm font-bold text-slate-900">
              {formatRupiah(program.total_budget)}
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-700">
              Review Kelayakan Keuangan Terakhir
            </p>
            {latestReview ? (
              <ReviewStatusBadge status={latestReview.status} />
            ) : (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-500">
                Belum ada review
              </span>
            )}
          </div>
          {latestReview ? (
            <div className="mt-2 space-y-1 text-xs text-slate-600">
              <p>{latestReview.notes}</p>
              {latestReview.recommendations && (
                <p className="text-slate-500">
                  <span className="font-medium text-slate-700">
                    Rekomendasi:
                  </span>{" "}
                  {latestReview.recommendations}
                </p>
              )}
              <p className="text-[11px] text-slate-400">
                Oleh {latestReview.reviewer.name} •{" "}
                {formatDateTimeID(latestReview.reviewed_at)}
              </p>
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-slate-400">
              Tim Keuangan belum mencatat pemeriksaan kelayakan anggaran untuk
              Program Amal Solih ini.
            </p>
          )}
        </div>

        {localError && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {localError}
          </div>
        )}

        <div className="mt-5">
          <p className="mb-2 text-xs font-semibold text-slate-700">
            Pilih Keputusan
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {DECISION_CHOICES.map((opt) => {
              const Icon = opt.icon;
              const active = decision === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setDecision(opt.value);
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

        <div className="mt-4">
          <label
            htmlFor="approval-notes"
            className="mb-1 block text-xs font-semibold text-slate-700"
          >
            Catatan Keputusan{" "}
            {needsNotes ? "(Wajib, min. 5 karakter)" : "(Opsional)"}
          </label>
          <textarea
            id="approval-notes"
            rows={3}
            required={needsNotes}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              needsNotes
                ? "Tuliskan alasan atau poin perbaikan yang perlu ditindaklanjuti divisi..."
                : "Catatan tambahan untuk pelaksana (opsional)..."
            }
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
          />
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={decideMutation.isPending}
            className="group/btn relative h-10 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-5 text-sm font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700 disabled:opacity-50"
          >
            {decideMutation.isPending ? "Menyimpan..." : "Simpan Keputusan"}
            <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            <span className="absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-linear-to-r from-transparent via-indigo-400 to-transparent opacity-0 blur-xs transition duration-500 group-hover/btn:opacity-100" />
          </button>
        </div>
      </motion.form>
    </div>
  );
}
