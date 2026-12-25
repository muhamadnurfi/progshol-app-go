import { useMutation } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { authApi } from "../../lib/api";

interface ChangePasswordModalProps {
  open: boolean;
  userName: string;
  userEmail: string;
  onClose: () => void;
}

function validatePasswordClient(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
): string | null {
  if (!currentPassword || !newPassword || !confirmPassword) {
    return "Semua kolom password wajib diisi.";
  }
  if (newPassword.length < 8) {
    return "Password baru minimal 8 karakter.";
  }
  if (new TextEncoder().encode(newPassword).length > 72) {
    return "Password baru maksimal 72 byte.";
  }
  if (!/\p{L}/u.test(newPassword) || !/\d/.test(newPassword)) {
    return "Password baru harus mengandung kombinasi huruf dan angka.";
  }
  if (newPassword === currentPassword) {
    return "Password baru tidak boleh sama dengan password saat ini.";
  }
  if (newPassword !== confirmPassword) {
    return "Konfirmasi password baru tidak cocok.";
  }
  return null;
}

export function ChangePasswordModal({
  open,
  userName,
  userEmail,
  onClose,
}: ChangePasswordModalProps) {
  const titleId = useId();
  const descId = useId();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: authApi.changePassword,
    onSuccess: (res) => {
      setClientError(null);
      setSuccessMessage(res.message || "Password berhasil diperbarui.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    },
  });

  const handleClose = () => {
    if (mutation.isPending) return;
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setClientError(null);
    setSuccessMessage(null);
    mutation.reset();
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !mutation.isPending) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, mutation.isPending, onClose]);

  useEffect(() => {
    if (!open) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setClientError(null);
      setSuccessMessage(null);
      mutation.reset();
    }
  }, [open, mutation.reset]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);
    mutation.reset();

    const validationErr = validatePasswordClient(
      currentPassword,
      newPassword,
      confirmPassword,
    );
    if (validationErr) {
      setClientError(validationErr);
      return;
    }

    setClientError(null);
    mutation.mutate({
      current_password: currentPassword,
      new_password: newPassword,
      confirm_password: confirmPassword,
    });
  };

  const errorMessage =
    clientError ?? (mutation.isError ? mutation.error.message : null);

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
            onClick={handleClose}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
          />

          {/* Modal Panel */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/15"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-linear-to-r from-transparent via-cyan-500 to-transparent" />

            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 shadow-xs">
                  <KeyRound className="size-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id={titleId}
                    className="text-base font-bold tracking-tight text-slate-900"
                  >
                    Ganti Password
                  </h3>
                  <p
                    id={descId}
                    className="mt-0.5 truncate text-xs text-slate-500"
                  >
                    {userName} • {userEmail}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={mutation.isPending}
                onClick={handleClose}
                aria-label="Tutup dialog ganti password"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleSubmit}>
              <div className="space-y-4 px-6 py-5">
                {successMessage && (
                  <output className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                    <span>{successMessage}</span>
                  </output>
                )}

                {errorMessage && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* Password Saat Ini */}
                <div>
                  <label
                    htmlFor="cp-current"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Password Saat Ini
                  </label>
                  <div className="relative">
                    <input
                      id="cp-current"
                      type={showCurrent ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Masukkan password saat ini"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-10 pl-3 text-sm text-slate-900 outline-none focus:border-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrent((v) => !v)}
                      aria-label={
                        showCurrent
                          ? "Sembunyikan password saat ini"
                          : "Lihat password saat ini"
                      }
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showCurrent ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Password Baru */}
                <div>
                  <label
                    htmlFor="cp-new"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Password Baru
                  </label>
                  <div className="relative">
                    <input
                      id="cp-new"
                      type={showNew ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimal 8 karakter (huruf & angka)"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-10 pl-3 text-sm text-slate-900 outline-none focus:border-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((v) => !v)}
                      aria-label={
                        showNew
                          ? "Sembunyikan password baru"
                          : "Lihat password baru"
                      }
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showNew ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Minimal 8 karakter, mengandung huruf & angka, dan berbeda
                    dari password saat ini.
                  </p>
                </div>

                {/* Konfirmasi Password Baru */}
                <div>
                  <label
                    htmlFor="cp-confirm"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Konfirmasi Password Baru
                  </label>
                  <div className="relative">
                    <input
                      id="cp-confirm"
                      type={showConfirm ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi password baru"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-10 pl-3 text-sm text-slate-900 outline-none focus:border-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={
                        showConfirm
                          ? "Sembunyikan konfirmasi password baru"
                          : "Lihat konfirmasi password baru"
                      }
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showConfirm ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/80 px-6 py-3.5">
                <button
                  type="button"
                  disabled={mutation.isPending}
                  onClick={handleClose}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                >
                  {successMessage ? "Tutup" : "Batal"}
                </button>
                <button
                  type="submit"
                  disabled={mutation.isPending}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-4 text-xs font-semibold text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700 disabled:opacity-60"
                >
                  {mutation.isPending ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    "Simpan Password"
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
