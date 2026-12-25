import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AppShell } from "../../components/AppShell";
import { ProgramForm } from "../../components/programs/ProgramForm";
import { programsApi, type ProgramUpsertPayload } from "../../lib/api";

export const Route = createFileRoute("/programs/new")({
  component: NewProgramPage,
});

function NewProgramPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: refsRes, isLoading } = useQuery({
    queryKey: ["programs", "references"],
    queryFn: programsApi.getReferences,
  });

  const createMutation = useMutation({
    mutationFn: (payload: ProgramUpsertPayload) => programsApi.create(payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      navigate({
        to: "/programs/$programId",
        params: { programId: res.data.id },
      });
    },
  });

  return (
    <AppShell
      title="Buat Program Amal Solih"
      subtitle="Susun draft program baru beserta divisi pendukung, tim pelaksana, dan rincian anggaran"
      allowedRoles={["admin", "divisi", "keimaman"]}
    >
      {(user) => {
        if (isLoading || !refsRes?.data) {
          return (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Memuat data referensi Tahun Amal Solih & divisi...
            </div>
          );
        }

        const hasActiveWorkYear = refsRes.data.work_years.some(
          (wy) => wy.is_active,
        );
        if (!hasActiveWorkYear) {
          return (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              Belum ada Tahun Amal Solih yang berstatus aktif. Seluruh tahun
              saat ini bersifat read-only; hubungi Admin untuk mengaktifkan
              Tahun Amal Solih terlebih dahulu.
            </div>
          );
        }

        return (
          <ProgramForm
            currentUser={user}
            references={refsRes.data}
            submitLabel="Simpan sebagai Draft"
            isSubmitting={createMutation.isPending}
            errorMessage={
              createMutation.isError ? createMutation.error.message : null
            }
            onSubmit={(payload) => createMutation.mutate(payload)}
            onCancel={() => navigate({ to: "/programs" })}
          />
        );
      }}
    </AppShell>
  );
}
