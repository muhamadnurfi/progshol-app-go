import { AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useId } from "react";
import { cn } from "../../lib/utils";

export interface ConfirmDialogDetail {
  label: string;
  value: ReactNode;
  highlight?: boolean;
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  warningText?: string;
  details?: ConfirmDialogDetail[];
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning" | "default";
  isLoading?: boolean;
  loadingLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

const VARIANT_STYLES = {
  danger: {
    topLine: "via-rose-500",
    dotPattern: "bg-[radial-gradient(#fecdd3_1px,transparent_1px)]",
    glowCircle: "bg-rose-400/20",
    iconWrap: "border-rose-200 bg-rose-50 text-rose-600",
    warningBox: "border-rose-200/80 bg-rose-50/70 text-rose-800",
    confirmBtn:
      "bg-linear-to-br from-rose-600 to-red-700 hover:from-rose-500 hover:to-red-600 text-white",
    bottomGlowA: "via-rose-200",
    bottomGlowB: "via-amber-200",
    Icon: Trash2,
  },
  warning: {
    topLine: "via-amber-500",
    dotPattern: "bg-[radial-gradient(#fde68a_1px,transparent_1px)]",
    glowCircle: "bg-amber-400/20",
    iconWrap: "border-amber-200 bg-amber-50 text-amber-700",
    warningBox: "border-amber-200/80 bg-amber-50/70 text-amber-900",
    confirmBtn:
      "bg-linear-to-br from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white",
    bottomGlowA: "via-amber-200",
    bottomGlowB: "via-yellow-200",
    Icon: AlertTriangle,
  },
  default: {
    topLine: "via-cyan-500",
    dotPattern: "bg-[radial-gradient(#cbd5e1_1px,transparent_1px)]",
    glowCircle: "bg-cyan-400/20",
    iconWrap: "border-slate-200 bg-slate-100 text-slate-700",
    warningBox: "border-slate-200 bg-slate-50 text-slate-700",
    confirmBtn:
      "bg-linear-to-br from-slate-900 to-slate-800 hover:from-slate-800 hover:to-slate-700 text-white",
    bottomGlowA: "via-cyan-400",
    bottomGlowB: "via-indigo-400",
    Icon: AlertTriangle,
  },
} as const;

export function ConfirmDialog({
  open,
  title,
  description,
  warningText,
  details,
  confirmLabel = "Ya, Lanjutkan",
  cancelLabel = "Batal",
  variant = "danger",
  isLoading = false,
  loadingLabel = "Memproses...",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const style = VARIANT_STYLES[variant];
  const Icon = style.Icon;

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isLoading) {
        onCancel();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, isLoading, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => {
              if (!isLoading) onCancel();
            }}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
          />

          {/* Panel Alert */}
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/15"
          >
            {/* Garis gradasi atas */}
            <div
              className={cn(
                "pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-linear-to-r from-transparent to-transparent",
                style.topLine,
              )}
            />

            {/* Header dengan dot background & spotlight glow */}
            <div className="relative overflow-hidden px-6 pt-6 pb-4">
              <div
                className={cn(
                  "pointer-events-none absolute inset-0 bg-size-[16px_16px] opacity-60",
                  style.dotPattern,
                )}
              />
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_25%,white_82%)]" />
              <div
                className={cn(
                  "pointer-events-none absolute -top-8 left-6 size-28 rounded-full blur-2xl",
                  style.glowCircle,
                )}
              />

              <div className="relative z-10 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-xl border shadow-xs",
                      style.iconWrap,
                    )}
                  >
                    <Icon className="size-5" />
                  </div>
                  <div>
                    <h3
                      id={titleId}
                      className="text-base font-bold tracking-tight text-slate-900"
                    >
                      {title}
                    </h3>
                    <p
                      id={descId}
                      className="mt-1 text-xs leading-relaxed text-slate-600"
                    >
                      {description}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={onCancel}
                  aria-label="Tutup dialog konfirmasi"
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/80 hover:text-slate-700 disabled:opacity-40"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {/* Rincian Data & Catatan */}
            {(details?.length || warningText) && (
              <div className="space-y-3 px-6 pb-5">
                {details && details.length > 0 && (
                  <dl className="divide-y divide-slate-200/70 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 text-xs">
                    {details.map((row) => (
                      <div
                        key={row.label}
                        className="flex items-start justify-between gap-4 py-2.5"
                      >
                        <dt className="shrink-0 text-slate-500">{row.label}</dt>
                        <dd
                          className={cn(
                            "text-right wrap-break-word",
                            row.highlight
                              ? "text-sm font-bold text-slate-900 tabular-nums"
                              : "font-medium text-slate-800",
                          )}
                        >
                          {row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}

                {warningText && (
                  <div
                    className={cn(
                      "flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed",
                      style.warningBox,
                    )}
                  >
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    <span>{warningText}</span>
                  </div>
                )}
              </div>
            )}

            {/* Footer Aksi */}
            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/80 px-6 py-3.5">
              <button
                type="button"
                disabled={isLoading}
                onClick={onCancel}
                className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                {cancelLabel}
              </button>

              <button
                type="button"
                disabled={isLoading}
                onClick={onConfirm}
                className={cn(
                  "group/btn relative inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold shadow-xs transition disabled:opacity-60",
                  style.confirmBtn,
                )}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    {loadingLabel}
                  </>
                ) : (
                  confirmLabel
                )}
                <span
                  className={cn(
                    "absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100",
                    style.bottomGlowA,
                  )}
                />
                <span
                  className={cn(
                    "absolute inset-x-8 -bottom-px mx-auto block h-px w-1/2 bg-linear-to-r from-transparent to-transparent opacity-0 blur-xs transition duration-500 group-hover/btn:opacity-100",
                    style.bottomGlowB,
                  )}
                />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
