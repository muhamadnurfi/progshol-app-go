import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "../components/AppShell";

export const Route = createFileRoute("/dashboard")({
  component: DashboardPage,
});

function DashboardPage() {
  return (
    <AppShell
      title="Dashboard Progshol"
      subtitle="Ringkasan akun dan akses modul program amal solih tahunan"
    >
      {(user) => (
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <dt className="text-xs font-medium text-slate-500">Email</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {user.email}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <dt className="text-xs font-medium text-slate-500">Role</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {user.role.name} ({user.role.code})
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <dt className="text-xs font-medium text-slate-500">Divisi</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {user.division?.name ?? "Lintas Divisi (Admin)"}
            </dd>
          </div>
        </dl>
      )}
    </AppShell>
  );
}
