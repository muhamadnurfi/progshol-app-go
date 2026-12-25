import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AppShell } from "../../../components/AppShell";
import { ProgramForm } from "../../../components/programs/ProgramForm";
import { programsApi, type ProgramUpsertPayload } from "../../../lib/api";

export const Route = createFileRoute("/programs/$programId/edit")({
  component: EditProgramPage,
});

function EditProgramPage() {
  const { programId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: refsRes, isLoading: loadingRefs } = useQuery({
    queryKey: ["programs", "references"],
    queryFn: programsApi.getReferences,
  });

  const { data: programRes, isLoading: loadingProgram } = useQuery({
    queryKey: ["programs", "detail", programId],
    queryFn: () => programsApi.getById(programId),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: ProgramUpsertPayload) =>
      programsApi.update(programId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      navigate({
        to: "/programs/$programId",
        params: { programId },
      });
    },
  });

  return (
    <AppShell
      title="Edit Program Amal Solih"
      subtitle="Perbarui informasi, tim pelaksana, dan rincian anggaran sebelum diajukan"
      allowedRoles={["admin", "divisi", "keimaman"]}
    >
      {(user) => {
        if (loadingRefs || loadingProgram) {
          return (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Memuat data Program Amal Solih...
            </div>
          );
        }

        const program = programRes?.data;
        const refs = refsRes?.data;

        if (!program || !refs) {
          return (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
              Data Program Amal Solih tidak ditemukan.
            </div>
          );
        }

        const canMutate =
          user.role.code === "admin" ||
          (user.role.code === "divisi" &&
            user.division_id === program.division_id) ||
          (user.role.code === "keimaman" && program.created_by === user.id);

        if (!canMutate) {
          return (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
              Anda tidak memiliki hak akses untuk mengubah Program Amal Solih
              ini.
            </div>
          );
        }

        if (program.is_archived) {
          return (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
              Program Amal Solih ini sudah diarsipkan (read-only) dan tidak
              dapat diubah.
            </div>
          );
        }

        if (!program.work_year.is_active) {
          return (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
              Tahun Amal Solih {program.work_year.year} berstatus arsip /
              read-only sehingga program tidak dapat diubah.
            </div>
          );
        }

        if (program.status !== "draft" && program.status !== "revision") {
          return (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
              Program dengan status saat ini tidak dapat diubah. Hanya status
              Draft atau Perlu Revisi yang diizinkan untuk diedit.
            </div>
          );
        }

        return (
          <ProgramForm
            currentUser={user}
            references={refs}
            initialData={program}
            submitLabel="Simpan Perubahan"
            isSubmitting={updateMutation.isPending}
            errorMessage={
              updateMutation.isError ? updateMutation.error.message : null
            }
            onSubmit={(payload) => updateMutation.mutate(payload)}
            onCancel={() =>
              navigate({
                to: "/programs/$programId",
                params: { programId },
              })
            }
          />
        );
      }}
    </AppShell>
  );
}
