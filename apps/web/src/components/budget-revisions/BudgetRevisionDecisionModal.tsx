import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, X, XCircle } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useState } from "react";
import {
  type BudgetRevision,
  type BudgetRevisionDecision,
  budgetRevisionsApi,
  type BudgetReview,
} from "../../lib/api";
import { cn, formatDateTimeID } from "../../lib/utils";
import { ReviewStatusBadge } from "../finance/ReviewStatusBadge";
import { BudgetDiffView } from "./BudgetDiffView";

interface BudgetRevisionDecisionModalProps {
  revision: BudgetRevision;
  latestReview?: BudgetReview | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const DECISION_CHOICES: {
  value: BudgetRevisionDecision;
  label: string;
  desc: string;
  activeClass: string;
  icon: typeof CheckCircle2;
}[] = [
  {
    value: "approved",
    label: "Setujui Revisi",
    desc: "Komponen anggaran program langsung diperbarui otomatis.",
    activeClass: "border-emerald-500 bg-emerald-50 text-emerald-900",
    icon: CheckCircle2,
  },
  {
    value: "rejected",
    label: "Tolak Revisi",
    desc: "Anggaran program tetap menggunakan versi sebelumnya.",
    activeClass: "border-red-500 bg-red-50 text-red-900",
    icon: XCircle,
  },
];

export function BudgetRevisionDecisionModal({
  revision,
  latestReview,
  onClose,
  onSuccess,
}: BudgetRevisionDecisionModalProps) {
  const queryClient = useQueryClient();
  const [decision, setDecision] = useState<BudgetRevisionDecision>("approved");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const resolvedReview = latestReview ?? revision.reviews?.[0] ?? null;
  const needsNotes = decision === "rejected";

  const decideMutation = useMutation({
    mutationFn: () =>
      budgetRevisionsApi.decide(revision.id, {
        decision,
        notes: notes.trim(),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["budget-revisions"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      queryClient.invalidateQueries({ queryKey: ["finance"] });
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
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
        "Catatan wajib diisi minimal 5 karakter untuk penolakan revisi anggaran.",
      );
      return;
    }

    decideMutation.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <motion.form
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        onSubmit={handleSubmit}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {revision.program && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                  {revision.program.code}
                </span>
              )}
              <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                Revisi #{revision.revision_number}
              </span>
            </div>
            <h3 className="mt-1.5 text-lg font-bold text-slate-900">
              Keputusan Keimaman atas Revisi Anggaran
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {revision.program?.name ?? "Program Amal Solih"} • Diajukan{" "}
              {revision.requester.name} (
              {formatDateTimeID(revision.requested_at)})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal keputusan revisi"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Alasan Revisi:</span>{" "}
            {revision.reason}
          </div>

          <BudgetDiffView
            previousItems={revision.previous_items}
            proposedItems={revision.proposed_items}
            previousTotal={revision.previous_total}
            proposedTotal={revision.proposed_total}
            compact
          />

          {/* Konteks Review Keuangan Opsional */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700">
                Review Keuangan Terakhir (Opsional)
              </p>
              {resolvedReview ? (
                <ReviewStatusBadge status={resolvedReview.status} />
              ) : (
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-500">
                  Belum ada review
                </span>
              )}
            </div>
            {resolvedReview ? (
              <div className="mt-2 space-y-1 text-xs text-slate-600">
                <p>{resolvedReview.notes}</p>
                {resolvedReview.recommendations && (
                  <p className="text-slate-500">
                    <span className="font-medium text-slate-700">
                      Rekomendasi:
                    </span>{" "}
                    {resolvedReview.recommendations}
                  </p>
                )}
                <p className="text-[11px] text-slate-400">
                  Oleh {resolvedReview.reviewer.name} •{" "}
                  {formatDateTimeID(resolvedReview.reviewed_at)}
                </p>
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-slate-400">
                Belum ada catatan review Keuangan. Keputusan tetap dapat diambil
                langsung oleh Keimaman.
              </p>
            )}
          </div>

          {localError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {localError}
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-semibold text-slate-700">
              Pilih Keputusan
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                      "rounded-xl border p-3.5 text-left transition",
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
              htmlFor="rev-decision-notes"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Catatan Keputusan{" "}
              {needsNotes ? "(Wajib, min. 5 karakter)" : "(Opsional)"}
            </label>
            <textarea
              id="rev-decision-notes"
              rows={3}
              required={needsNotes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                needsNotes
                  ? "Jelaskan alasan penolakan agar divisi dapat menindaklanjuti..."
                  : "Catatan tambahan untuk divisi pengusul (opsional)..."
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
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
            disabled={decideMutation.isPending}
            className="group/btn relative h-10 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-5 text-sm font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700 disabled:opacity-50"
          >
            {decideMutation.isPending ? "Memproses..." : "Simpan Keputusan"}
            <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            <span className="absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-linear-to-r from-transparent via-indigo-400 to-transparent opacity-0 blur-xs transition duration-500 group-hover/btn:opacity-100" />
          </button>
        </div>
      </motion.form>
    </div>
  );
}
