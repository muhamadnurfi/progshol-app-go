import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Building2,
  Calendar,
  Pencil,
  Send,
  Trash2,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { ProgramStatusBadge } from "../../../components/programs/ProgramStatusBadge";
import { AnimatedTabs } from "../../../components/ui/animated-tabs";
import { type AuthUser, programsApi } from "../../../lib/api";
import { formatDateID, formatRupiah } from "../../../lib/utils";

export const Route = createFileRoute("/programs/$programId/")({
  component: ProgramDetailPage,
});

type DetailTab = "overview" | "team" | "budget";

function ProgramDetailPage() {
  const { programId } = Route.useParams();

  return (
    <AppShell
      title="Detail Program Amal Solih"
      subtitle="Tinjau informasi program, struktur pelaksana, dan rincian anggaran sebelum diajukan"
    >
      {(user) => <ProgramDetailContent user={user} programId={programId} />}
    </AppShell>
  );
}

function ProgramDetailContent({
  user,
  programId,
}: {
  user: AuthUser;
  programId: string;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["programs", "detail", programId],
    queryFn: () => programsApi.getById(programId),
  });

  const submitMutation = useMutation({
    mutationFn: () => programsApi.submit(programId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      setShowSubmitModal(false);
      setFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => {
      setShowSubmitModal(false);
      setFeedback({ type: "error", text: err.message });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => programsApi.remove(programId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      navigate({ to: "/programs" });
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Memuat detail Program Amal Solih...
      </div>
    );
  }

  if (isError || !data?.data) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          {error instanceof Error
            ? error.message
            : "Program Amal Solih tidak ditemukan."}
        </div>
        <Link
          to="/programs"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke daftar program
        </Link>
      </div>
    );
  }

  const program = data.data;
  const canMutate =
    user.role.code === "admin" ||
    (user.role.code === "divisi" && user.division_id === program.division_id);
  const canEditOrSubmit =
    canMutate && (program.status === "draft" || program.status === "revision");
  const canDelete = canMutate && program.status === "draft";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/programs"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Daftar Program
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {canEditOrSubmit && (
            <Link
              to="/programs/$programId/edit"
              params={{ programId: program.id }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <Pencil className="h-4 w-4" />
              Edit Program
            </Link>
          )}

          {canDelete && (
            <button
              type="button"
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `Hapus draft "${program.name}" secara permanen?`,
                  )
                ) {
                  deleteMutation.mutate();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Hapus Draft
            </button>
          )}

          {canEditOrSubmit && (
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="group/btn relative inline-flex items-center gap-1.5 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700"
            >
              <Send className="h-4 w-4" />
              Ajukan ke Keimaman
              <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Header Kartu Program */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                {program.code}
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                Tahun Amal Solih {program.work_year.year}
              </span>
              <ProgramStatusBadge status={program.status} />
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">
              {program.name}
            </h2>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-right">
            <p className="text-xs font-medium text-slate-500">Total Anggaran</p>
            <p className="mt-0.5 text-lg font-bold text-slate-900">
              {formatRupiah(program.total_budget)}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-2.5 text-slate-700">
            <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <p className="text-xs text-slate-400">Divisi PJ</p>
              <p className="font-medium">{program.division.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-slate-700">
            <UserCheck className="h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <p className="text-xs text-slate-400">PIC Utama</p>
              <p className="font-medium">{program.pic.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-slate-700">
            <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <p className="text-xs text-slate-400">Jadwal Pelaksanaan</p>
              <p className="font-medium">
                {formatDateID(program.start_date)} –{" "}
                {formatDateID(program.end_date)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-slate-700">
            <Wallet className="h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <p className="text-xs text-slate-400">Tanggal Diajukan</p>
              <p className="font-medium">
                {program.submitted_at
                  ? formatDateID(program.submitted_at)
                  : "Belum diajukan"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Aceternity Animated Tabs */}
      <AnimatedTabs
        layoutId="program-detail-tabs"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { key: "overview", label: "Ringkasan Program" },
          {
            key: "team",
            label: `Tim & Divisi (${program.members.length})`,
          },
          {
            key: "budget",
            label: `Rincian Anggaran (${program.budgets.length})`,
          },
        ]}
      />

      {activeTab === "overview" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-xs font-semibold text-slate-500 uppercase">
              Deskripsi Program
            </h3>
            <p className="mt-2 whitespace-pre-line text-sm text-slate-800">
              {program.description}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-xs font-semibold text-slate-500 uppercase">
              Tujuan Pelaksanaan
            </h3>
            <p className="mt-2 whitespace-pre-line text-sm text-slate-800">
              {program.objective}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-xs font-semibold text-slate-500 uppercase">
              Sasaran / Peserta
            </h3>
            <p className="mt-2 text-sm text-slate-800">
              {program.target_audience}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-xs font-semibold text-slate-500 uppercase">
              Output yang Diharapkan
            </h3>
            <p className="mt-2 text-sm text-slate-800">
              {program.expected_output}
            </p>
          </div>
        </div>
      )}

      {activeTab === "team" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Building2 className="h-4 w-4 text-slate-400" />
              Divisi Pendukung
            </h3>
            {program.supporting_divisions.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                Tidak ada divisi pendukung.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {program.supporting_divisions.map((sd) => (
                  <span
                    key={sd.id}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700"
                  >
                    {sd.division.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Users className="h-4 w-4 text-slate-400" />
              Anggota Pelaksana
            </h3>
            {program.members.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                Belum ada anggota pelaksana terdaftar selain PIC Utama.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-200">
                {program.members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        {m.member_name}
                      </p>
                      {m.user && (
                        <p className="text-xs text-slate-500">{m.user.email}</p>
                      )}
                    </div>
                    <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700">
                      {m.role_in_program || "Anggota"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "budget" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Komponen Anggaran</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Harga Satuan</th>
                  <th className="px-4 py-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {program.budgets.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Program ini tidak memiliki komponen anggaran (Rp 0).
                    </td>
                  </tr>
                ) : (
                  program.budgets.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {b.item_name}
                        </p>
                        {b.description && (
                          <p className="text-xs text-slate-500">
                            {b.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-slate-700">
                        {b.quantity} {b.unit}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-slate-700">
                        {formatRupiah(b.unit_price)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold whitespace-nowrap text-slate-900">
                        {formatRupiah(b.total_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50">
                <tr>
                  <td
                    colSpan={3}
                    className="px-4 py-3.5 text-right text-xs font-semibold text-slate-600 uppercase"
                  >
                    Total Anggaran Program
                  </td>
                  <td className="px-4 py-3.5 text-right text-base font-bold text-slate-900">
                    {formatRupiah(program.total_budget)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Submit */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Ajukan Program Amal Solih?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Program <span className="font-semibold">{program.name}</span>{" "}
              dengan total anggaran{" "}
              <span className="font-semibold">
                {formatRupiah(program.total_budget)}
              </span>{" "}
              akan dikirim ke Keimaman untuk ditinjau. Selama berstatus{" "}
              <span className="font-medium">Diajukan</span>, data tidak dapat
              diedit.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitMutation.isPending}
                onClick={() => submitMutation.mutate()}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {submitMutation.isPending
                  ? "Mengajukan..."
                  : "Ya, Ajukan Sekarang"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
