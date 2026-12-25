import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  Search,
  ShieldAlert,
} from "lucide-react";
import { useState } from "react";
import { AppShell } from "../components/AppShell";
import {
  AuditActionBadge,
  AuditDetailModal,
  formatEntityTypeLabel,
} from "../components/dashboard/AuditDetailModal";
import { Input } from "../components/ui/input";
import { type AuditLogEntry, auditLogsApi, type AuthUser } from "../lib/api";
import { formatDateTimeID } from "../lib/utils";

export const Route = createFileRoute("/audit-logs")({
  component: AuditLogsPage,
});

function AuditLogsPage() {
  return (
    <AppShell
      title="Audit Trail"
      subtitle="Riwayat perubahan data, persetujuan, revisi anggaran, dan transaksi sistem"
    >
      {(user) => <AuditLogsContent user={user} />}
    </AppShell>
  );
}

function AuditLogsContent({ user }: { user: AuthUser }) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(
    null,
  );

  const hasAccess = user.role.code === "admin";

  const {
    data: logsRes,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: [
      "audit-logs",
      { page, limit, search, action, entityType, startDate, endDate },
    ],
    queryFn: () =>
      auditLogsApi.list({
        page,
        limit,
        search: search || undefined,
        action: action || undefined,
        entity_type: entityType || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      }),
    enabled: hasAccess,
  });

  if (!hasAccess) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-amber-50/70 p-8 text-center">
        <ShieldAlert className="mx-auto size-10 text-amber-600" />
        <h3 className="mt-3 text-base font-bold text-slate-900">
          Akses Terbatas
        </h3>
        <p className="mt-1 text-xs text-slate-600">
          Halaman Audit Trail hanya dapat diakses oleh role{" "}
          <strong>Admin</strong>.
        </p>
      </div>
    );
  }

  const logs = logsRes?.data ?? [];
  const meta = logsRes?.meta;
  const filterOptions = logsRes?.filters;

  const hasActiveFilter = Boolean(
    search || action || entityType || startDate || endDate,
  );

  const handleResetFilters = () => {
    setSearch("");
    setAction("");
    setEntityType("");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari aksi, entitas, ID, atau nama pengguna..."
              className="pl-9"
            />
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter Aksi"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
            >
              <option value="">Semua Aksi</option>
              {(filterOptions?.actions ?? []).map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter Jenis Entitas"
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
            >
              <option value="">Semua Entitas</option>
              {(filterOptions?.entity_types ?? []).map((et) => (
                <option key={et} value={et}>
                  {formatEntityTypeLabel(et)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                aria-label="Tanggal Mulai"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-slate-900"
              />
              <input
                type="date"
                aria-label="Tanggal Akhir"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-slate-900"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span className="tabular-nums">
            Menampilkan <strong>{logs.length}</strong> dari{" "}
            <strong>{meta?.total ?? 0}</strong> catatan audit
          </span>
          <div className="flex items-center gap-2">
            <select
              aria-label="Jumlah baris per halaman"
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-700 outline-none focus:border-slate-900"
            >
              <option value={20}>20 / halaman</option>
              <option value={50}>50 / halaman</option>
              <option value={100}>100 / halaman</option>
            </select>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="size-3" />
                Reset Filter
              </button>
            )}
          </div>
        </div>
      </div>

      {isError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Gagal memuat Audit Trail:{" "}
          {error instanceof Error ? error.message : "Terjadi kesalahan server."}
        </div>
      )}

      {/* Tabel Audit Trail */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">Pengguna</th>
                <th className="px-4 py-3">Aksi</th>
                <th className="px-4 py-3">Entitas & ID</th>
                <th className="px-4 py-3">IP</th>
                <th className="px-4 py-3 text-right">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Memuat catatan audit...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Tidak ada catatan audit yang sesuai filter.
                  </td>
                </tr>
              ) : (
                logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 align-top font-mono text-xs whitespace-nowrap text-slate-600">
                      {formatDateTimeID(entry.created_at)}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="text-xs font-semibold text-slate-900">
                        {entry.user?.name ?? "Sistem"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {entry.user?.role.name ?? "—"}
                      </p>
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <AuditActionBadge action={entry.action} />
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="text-xs font-medium text-slate-800">
                        {formatEntityTypeLabel(entry.entity_type)}
                      </p>
                      {entry.entity_id && (
                        <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                          {entry.entity_id.slice(0, 8)}…
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top font-mono text-xs whitespace-nowrap text-slate-500">
                      {entry.ip_address || "—"}
                    </td>
                    <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedEntry(entry)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Eye className="size-3.5" />
                        Inspeksi
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {meta && meta.total_pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
            <span className="tabular-nums">
              Halaman <strong>{meta.page}</strong> dari{" "}
              <strong>{meta.total_pages}</strong>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronLeft className="size-3.5" />
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={meta.page >= meta.total_pages}
                onClick={() =>
                  setPage((p) => Math.min(meta.total_pages, p + 1))
                }
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                Berikutnya
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {selectedEntry && (
        <AuditDetailModal
          entry={selectedEntry}
          onClose={() => setSelectedEntry(null)}
        />
      )}
    </div>
  );
}
