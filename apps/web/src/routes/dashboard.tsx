import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { authApi } from "../lib/api";

export const Route = createFileRoute("/dashboard")({
  component: DashboardPage,
});

function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: authApi.me,
    retry: false,
  });

  useEffect(() => {
    if (isError) {
      navigate({ to: "/login" });
    }
  }, [isError, navigate]);

  const logoutMutation = useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ["auth", "me"] });
      navigate({ to: "/login" });
    },
  });

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        Memuat sesi...
      </div>
    );
  }

  if (!data?.user) return null;

  const { user } = data;

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Dashboard Progshol
            </h1>
            <p className="text-sm text-slate-500">
              Selamat datang, {user.name}
            </p>
          </div>
          <button
            type="button"
            onClick={() => logoutMutation.mutate()}
            disabled={logoutMutation.isPending}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Keluar
          </button>
        </div>

        <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-lg bg-slate-50 p-4">
            <dt className="text-xs font-medium text-slate-500">Email</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {user.email}
            </dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-4">
            <dt className="text-xs font-medium text-slate-500">Role</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {user.role.name} ({user.role.code})
            </dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-4">
            <dt className="text-xs font-medium text-slate-500">Divisi</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {user.division?.name ?? "Lintas Divisi (Admin)"}
            </dd>
          </div>
        </dl>
      </div>
    </main>
  );
}
