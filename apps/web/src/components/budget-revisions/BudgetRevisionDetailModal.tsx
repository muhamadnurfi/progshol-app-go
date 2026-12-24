import { Link } from "@tanstack/react-router";
import { ClipboardCheck, ExternalLink, Gavel, Trash2, X } from "lucide-react";
import { motion } from "motion/react";
import type { BudgetRevision } from "../../lib/api";
import { formatDateTimeID } from "../../lib/utils";
import { DecisionBadge } from "../approvals/DecisionBadge";
import { ReviewStatusBadge } from "../finance/ReviewStatusBadge";
import { BudgetDiffView } from "./BudgetDiffView";
import { RevisionStatusBadge } from "./RevisionStatusBadge";

interface BudgetRevisionDetailModalProps {
  revision: BudgetRevision;
  canReview: boolean;
  canDecide: boolean;
  canDelete: boolean;
  isDeleting?: boolean;
  onClose: () => void;
  onOpenReview: () => void;
  onOpenDecision: () => void;
  onDelete: () => void;
}

export function BudgetRevisionDetailModal({
  revision,
  canReview,
  canDecide,
  canDelete,
  isDeleting = false,
  onClose,
  onOpenReview,
  onOpenDecision,
  onDelete,
}: BudgetRevisionDetailModalProps) {
  const reviews = revision.reviews ?? [];
  const approvals = revision.approvals ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {revision.program && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                  {revision.program.code}
                </span>
              )}
              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                Revisi #{revision.revision_number}
              </span>
              <RevisionStatusBadge status={revision.status} />
            </div>
            <h3 className="mt-1.5 text-lg font-bold text-slate-900">
              {revision.program?.name ?? "Detail Revisi Anggaran"}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {revision.program?.division?.name ?? "-"} • Diajukan oleh{" "}
              {revision.requester.name} pada{" "}
              {formatDateTimeID(revision.requested_at)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail revisi anggaran"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <p className="text-xs font-semibold text-slate-500 uppercase">
              Alasan Pengajuan Revisi
            </p>
            <p className="mt-1 whitespace-pre-line text-slate-800">
              {revision.reason}
            </p>
          </div>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900">
              Perbandingan Anggaran (Sebelum vs Sesudah)
            </h4>
            <BudgetDiffView
              previousItems={revision.previous_items}
              proposedItems={revision.proposed_items}
              previousTotal={revision.previous_total}
              proposedTotal={revision.proposed_total}
            />
          </section>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Keputusan Keimaman */}
            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 uppercase">
                  <Gavel className="h-3.5 w-3.5 text-slate-400" />
                  Keputusan Keimaman
                </h4>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {approvals.length}
                </span>
              </div>

              {approvals.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Belum ada keputusan Keimaman untuk revisi ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {approvals.map((a) => (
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
                        Oleh {a.approver.name} ({a.approver.role.name})
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Review Keuangan Opsional */}
            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 uppercase">
                  <ClipboardCheck className="h-3.5 w-3.5 text-slate-400" />
                  Review Keuangan (Opsional)
                </h4>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {reviews.length}
                </span>
              </div>

              {reviews.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Belum ada catatan pemeriksaan Keuangan untuk revisi ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {reviews.map((r) => (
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
                      <p className="mt-1.5 text-slate-700">{r.notes}</p>
                      {r.recommendations && (
                        <p className="mt-1 text-slate-500">
                          <span className="font-medium text-slate-700">
                            Rekomendasi:
                          </span>{" "}
                          {r.recommendations}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-slate-400">
                        Oleh {r.reviewer.name} ({r.reviewer.role.name})
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <Link
            to="/programs/$programId"
            params={{ programId: revision.program_id }}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Buka Detail Program
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {canDelete && (
              <button
                type="button"
                disabled={isDeleting}
                onClick={onDelete}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Pengajuan
              </button>
            )}

            {canReview && (
              <button
                type="button"
                onClick={onOpenReview}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Review Keuangan
              </button>
            )}

            {canDecide && (
              <button
                type="button"
                onClick={onOpenDecision}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-linear-to-br from-emerald-700 to-emerald-800 px-3.5 text-xs font-medium text-white shadow-xs hover:from-emerald-600 hover:to-emerald-700"
              >
                <Gavel className="h-3.5 w-3.5" />
                Putuskan Revisi
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
