import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Clock, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useEffect, useState } from "react";
import { Input } from "../components/ui/input";
import { ApiError, authApi } from "../lib/api";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function BottomGradient() {
  return (
    <>
      <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
      <span className="absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-linear-to-r from-transparent via-indigo-400 to-transparent opacity-0 blur-xs transition duration-500 group-hover/btn:opacity-100" />
    </>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [retryCountdown, setRetryCountdown] = useState(0);

  const loginMutation = useMutation({
    mutationFn: authApi.login,
    onSuccess: (data) => {
      setRetryCountdown(0);
      queryClient.setQueryData(["auth", "me"], { user: data.user });
      navigate({ to: "/" });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 429) {
        setRetryCountdown(err.retryAfterSeconds ?? 60);
      }
    },
  });

  useEffect(() => {
    if (retryCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setRetryCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCountdown]);

  const isRateLimited =
    loginMutation.isError &&
    loginMutation.error instanceof ApiError &&
    loginMutation.error.status === 429;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (retryCountdown > 0) return;
    loginMutation.mutate({ identifier: identifier.trim(), password });
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 px-4">
      {/* Aceternity Dot Background */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] bg-size-[20px_20px]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_25%,#f8fafc_80%)]" />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200/80 bg-white/90 p-8 shadow-xl shadow-slate-200/60 backdrop-blur-md"
      >
        <div className="mb-6 flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
            <Sparkles className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Progshol
            </h1>
            <p className="text-xs text-slate-500">
              Sistem Manajemen Program Amal Solih Tahunan
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {loginMutation.isError &&
            (isRateLimited ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900"
              >
                <Clock className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <div className="space-y-1">
                  <p className="font-medium">
                    Terlalu banyak percobaan login.
                  </p>
                  <p className="text-xs text-amber-800">
                    {retryCountdown > 0 ? (
                      <>
                        Silakan tunggu{" "}
                        <span className="font-mono font-semibold tabular-nums">
                          {retryCountdown} detik
                        </span>{" "}
                        sebelum mencoba masuk kembali.
                      </>
                    ) : (
                      "Anda dapat mencoba masuk kembali sekarang."
                    )}
                  </p>
                </div>
              </div>
            ) : (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {loginMutation.error.message}
              </div>
            ))}

          <div>
            <label
              htmlFor="identifier"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Email atau Username
            </label>
            <Input
              id="identifier"
              type="text"
              autoComplete="username"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="nama@progshol.local atau username"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Password
            </label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loginMutation.isPending || retryCountdown > 0}
            className="group/btn relative mt-2 block h-10 w-full rounded-lg bg-linear-to-br from-slate-900 to-slate-800 text-sm font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700 disabled:opacity-50"
          >
            {loginMutation.isPending
              ? "Memproses..."
              : retryCountdown > 0
                ? `Tunggu ${retryCountdown} detik...`
                : "Masuk ke Progshol →"}
            <BottomGradient />
          </button>
        </form>
      </motion.div>
    </main>
  );
}
