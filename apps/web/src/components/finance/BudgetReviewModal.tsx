import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, FileText, X } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useState } from "react";
import {
  type BudgetReviewStatus,
  financeApi,
  type Program,
} from "../../lib/api";
import { cn, formatRupiah } from "../../lib/utils";

interface BudgetReviewModalProps {
  program: Program;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const REVIEW_CHOICES: {
  value: BudgetReviewStatus;
  label: string;
  desc: string;
  activeClass: string;
  icon: typeof CheckCircle2;
}[] = [
  {
    value: "feasible",
    label: "Layak",
    desc: "Anggaran wajar dan sesuai pagu.",
    activeClass: "border-emerald-500 bg-emerald-50 text-emerald-900",
    icon: CheckCircle2,
  },
  {
    value: "needs_clarification",
    label: "Perlu Klarifikasi",
    desc: "Ada komponen yang perlu konfirmasi.",
    activeClass: "border-amber-500 bg-amber-50 text-amber-900",
    icon: AlertTriangle,
  },
  {
    value: "noted",
    label: "Catatan",
    desc: "Masukan administratif tambahan.",
    activeClass: "border-sky-500 bg-sky-50 text-sky-900",
    icon: FileText,
  },
];

export function BudgetReviewModal({
  program,
  onClose,
  onSuccess,
}: BudgetReviewModalProps) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<BudgetReviewStatus>("feasible");
  const [notes, setNotes] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const reviewMutation = useMutation({
    mutationFn: () =>
      financeApi.createReview(program.id, {
        status,
        notes: notes.trim(),
        recommendations: recommendations.trim() || undefined,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["finance"] });
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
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

    if ([...notes.trim()].length < 5) {
      setLocalError("Catatan pemeriksaan wajib minimal 5 karakter.");
      return;
    }

    reviewMutation.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <motion.form
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
              {program.code}
            </span>
            <h3 className="mt-1.5 text-lg font-bold text-slate-900">
              Pemeriksaan Kelayakan Anggaran
            </h3>
            <p className="mt-0.5 text-sm text-slate-600">
              {program.name} • {program.division.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal review anggaran"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Ringkasan Rincian Anggaran */}
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
          <div className="max-h-44 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Komponen</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Harga</th>
                  <th className="px-3 py-2 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {program.budgets.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-3 py-4 text-center text-slate-400"
                    >
                      Tidak ada komponen anggaran (Rp 0).
                    </td>
                  </tr>
                ) : (
                  program.budgets.map((b) => (
                    <tr key={b.id}>
                      <td className="px-3 py-2 font-medium text-slate-800">
                        {b.item_name}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap text-slate-600">
                        {b.quantity} {b.unit}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap text-slate-600">
                        {formatRupiah(b.unit_price)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold whitespace-nowrap text-slate-900">
                        {formatRupiah(b.total_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-900 px-3.5 py-2.5 text-white">
            <span className="text-xs font-medium text-slate-300">
              Total Estimasi Anggaran ({program.budgets.length} item)
            </span>
            <span className="text-sm font-bold">
              {formatRupiah(program.total_budget)}
            </span>
          </div>
        </div>

        <p className="mt-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
          Catatan ini bersifat rekomendasi bagi Keimaman dan tidak mengubah
          status Program Amal Solih.
        </p>

        {localError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {localError}
          </div>
        )}

        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-slate-700">
            Status Kelayakan
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {REVIEW_CHOICES.map((opt) => {
              const Icon = opt.icon;
              const active = status === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatus(opt.value)}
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

        <div className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="finance-review-notes"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Catatan Pemeriksaan (Wajib, min. 5 karakter)
            </label>
            <textarea
              id="finance-review-notes"
              rows={3}
              required
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Tuliskan hasil verifikasi kewajaran biaya dan kecocokan dengan pagu..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="finance-review-rec"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Rekomendasi (Opsional)
            </label>
            <textarea
              id="finance-review-rec"
              rows={2}
              value={recommendations}
              onChange={(e) => setRecommendations(e.target.value)}
              placeholder="Contoh: Lampirkan kuitansi asli saat realisasi pencairan dana..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
            />
          </div>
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
            disabled={reviewMutation.isPending}
            className="group/btn relative h-10 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-5 text-sm font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700 disabled:opacity-50"
          >
            {reviewMutation.isPending
              ? "Menyimpan..."
              : "Simpan Catatan Review"}
            <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            <span className="absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-linear-to-r from-transparent via-indigo-400 to-transparent opacity-0 blur-xs transition duration-500 group-hover/btn:opacity-100" />
          </button>
        </div>
      </motion.form>
    </div>
  );
}
