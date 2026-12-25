import { Check, Copy, Globe, Monitor, Shield, User, X } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import type { AuditLogEntry } from "../../lib/api";
import { cn, formatDateTimeID } from "../../lib/utils";

const ACTION_BADGE_MAP: Record<string, { label: string; className: string }> = {
  created: {
    label: "Buat",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  updated: {
    label: "Ubah",
    className: "border-sky-200 bg-sky-50 text-sky-700",
  },
  deleted: {
    label: "Hapus",
    className: "border-rose-200 bg-rose-50 text-rose-700",
  },
  approved: {
    label: "Disetujui",
    className: "border-teal-200 bg-teal-50 text-teal-700",
  },
  rejected: {
    label: "Ditolak",
    className: "border-red-200 bg-red-50 text-red-700",
  },
  submitted: {
    label: "Diajukan",
    className: "border-indigo-200 bg-indigo-50 text-indigo-700",
  },
  status_changed: {
    label: "Transisi Status",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  archived: {
    label: "Diarsipkan",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  unarchived: {
    label: "Dibuka dari Arsip",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  login: {
    label: "Login",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  login_failed: {
    label: "Login Gagal",
    className: "border-rose-200 bg-rose-50 text-rose-700",
  },
  logout: {
    label: "Logout",
    className: "border-slate-200 bg-slate-100 text-slate-700",
  },
  password_changed: {
    label: "Ganti Password",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
};

export function AuditActionBadge({
  action,
  className,
}: {
  action: string;
  className?: string;
}) {
  const parts = action.split(".");
  const suffix = parts[parts.length - 1] ?? action;
  const meta = ACTION_BADGE_MAP[suffix] ?? {
    label: action,
    className: "border-slate-200 bg-slate-100 text-slate-700",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap",
        meta.className,
        className,
      )}
    >
      {action}
    </span>
  );
}

export function formatEntityTypeLabel(entityType: string): string {
  const labels: Record<string, string> = {
    program: "Program Amal Solih",
    program_budget: "Anggaran Program",
    program_approval: "Persetujuan Keimaman",
    budget_review: "Review Keuangan",
    budget_revision: "Revisi Anggaran",
    budget_transaction: "Realisasi Pengeluaran",
    program_progress: "Progres Pelaksanaan",
    program_evaluation: "Evaluasi Akhir",
    user: "Pengguna",
    auth: "Autentikasi",
  };
  return labels[entityType] ?? entityType;
}

function formatJsonBlock(data: unknown): string {
  if (data === null || data === undefined) return "";
  try {
    return JSON.stringify(data, null, 2);
  } catch {
    return String(data);
  }
}

export function AuditDetailModal({
  entry,
  onClose,
}: {
  entry: AuditLogEntry;
  onClose: () => void;
}) {
  const [copiedSide, setCopiedSide] = useState<"before" | "after" | null>(null);

  const beforeStr = formatJsonBlock(entry.before_data);
  const afterStr = formatJsonBlock(entry.after_data);

  const handleCopy = async (side: "before" | "after", text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSide(side);
      setTimeout(() => setCopiedSide(null), 1500);
    } catch {
      // Abaikan jika izin clipboard tidak tersedia
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        {/* Top Accent Line */}
        <div className="h-1 w-full bg-linear-to-r from-emerald-500 via-teal-500 to-slate-800" />

        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <AuditActionBadge action={entry.action} />
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                {formatEntityTypeLabel(entry.entity_type)}
              </span>
              <span className="text-xs text-slate-400">
                {formatDateTimeID(entry.created_at)}
              </span>
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Inspeksi Detail Jejak Audit
            </h3>
            {entry.entity_id && (
              <p className="font-mono text-[11px] text-slate-500 wrap-break-word">
                Entity ID: {entry.entity_id}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal inspeksi audit"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Metadata Aktor & Klien */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <User className="size-3.5 text-slate-400" />
                Pelaku Aksi
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {entry.user?.name ?? "Sistem / Anonim"}
              </p>
              <p className="text-xs text-slate-500">
                {entry.user
                  ? `${entry.user.role.name} • ${entry.user.email}`
                  : "—"}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Globe className="size-3.5 text-slate-400" />
                Alamat IP
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                {entry.ip_address || "—"}
              </p>
              <p className="text-xs text-slate-500">Sumber permintaan HTTP</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Monitor className="size-3.5 text-slate-400" />
                User Agent
              </p>
              <p className="mt-1 line-clamp-2 font-mono text-[11px] text-slate-700 wrap-break-word">
                {entry.user_agent || "—"}
              </p>
            </div>
          </div>

          {/* Payload JSON Before vs After */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100/70 px-3.5 py-2">
                <span className="text-xs font-semibold text-slate-700">
                  Data Sebelum (before_data)
                </span>
                {beforeStr && (
                  <button
                    type="button"
                    onClick={() => handleCopy("before", beforeStr)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                  >
                    {copiedSide === "before" ? (
                      <>
                        <Check className="size-3 text-emerald-600" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="size-3" />
                        Salin
                      </>
                    )}
                  </button>
                )}
              </div>
              {beforeStr ? (
                <pre className="max-h-80 overflow-auto p-3.5 font-mono text-xs leading-relaxed text-slate-800">
                  {beforeStr}
                </pre>
              ) : (
                <div className="flex flex-1 items-center justify-center p-8 text-xs text-slate-400">
                  Tidak ada snapshot sebelum perubahan.
                </div>
              )}
            </div>

            <div className="flex flex-col overflow-hidden rounded-xl border border-emerald-200/80 bg-emerald-50/20">
              <div className="flex items-center justify-between border-b border-emerald-200/70 bg-emerald-50/70 px-3.5 py-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                  <Shield className="size-3.5 text-emerald-600" />
                  Data Sesudah (after_data)
                </span>
                {afterStr && (
                  <button
                    type="button"
                    onClick={() => handleCopy("after", afterStr)}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-50"
                  >
                    {copiedSide === "after" ? (
                      <>
                        <Check className="size-3 text-emerald-600" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="size-3" />
                        Salin
                      </>
                    )}
                  </button>
                )}
              </div>
              {afterStr ? (
                <pre className="max-h-80 overflow-auto p-3.5 font-mono text-xs leading-relaxed text-slate-800">
                  {afterStr}
                </pre>
              ) : (
                <div className="flex flex-1 items-center justify-center p-8 text-xs text-slate-400">
                  Tidak ada snapshot sesudah perubahan.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Tutup
          </button>
        </div>
      </motion.div>
    </div>
  );
}
