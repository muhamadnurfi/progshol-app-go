import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { adminApi, type Division } from "../../lib/api";

export function DivisionsTab() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Division | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const { data: divisionsRes, isLoading } = useQuery({
    queryKey: ["admin", "divisions"],
    queryFn: adminApi.listDivisions,
  });

  const resetForm = () => {
    setEditing(null);
    setCode("");
    setName("");
    setDescription("");
  };

  const createMutation = useMutation({
    mutationFn: adminApi.createDivision,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "divisions"] });
      setFeedback({ type: "success", text: res.message });
      resetForm();
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { code: string; name: string; description: string };
    }) => adminApi.updateDivision(id, payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "divisions"] });
      setFeedback({ type: "success", text: res.message });
      resetForm();
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      adminApi.updateDivisionStatus(id, is_active),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "divisions"] });
      setFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const payload = { code, name, description };
    if (editing) {
      updateMutation.mutate({ id: editing.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            {editing ? `Edit Divisi: ${editing.name}` : "Tambah Divisi Baru"}
          </h2>
          {editing && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Batal Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label
              htmlFor="div-code"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Kode Divisi (unik, huruf kecil)
            </label>
            <input
              id="div-code"
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="contoh: humas"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
            />
          </div>
          <div>
            <label
              htmlFor="div-name"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Nama Divisi
            </label>
            <input
              id="div-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Humas & Dokumentasi"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
            />
          </div>
          <div>
            <label
              htmlFor="div-desc"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Deskripsi
            </label>
            <input
              id="div-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tugas singkat divisi..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={createMutation.isPending || updateMutation.isPending}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {editing ? "Simpan Perubahan" : "Tambah Divisi"}
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Kode</th>
              <th className="px-4 py-3">Nama & Deskripsi</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {isLoading ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-6 text-center text-slate-500"
                >
                  Memuat data divisi...
                </td>
              </tr>
            ) : (
              (divisionsRes?.data ?? []).map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {d.code}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{d.name}</p>
                    {d.description && (
                      <p className="text-xs text-slate-500">{d.description}</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        d.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {d.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  <td className="space-x-2 px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        setFeedback(null);
                        setEditing(d);
                        setCode(d.code);
                        setName(d.name);
                        setDescription(d.description);
                      }}
                      className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({
                          id: d.id,
                          is_active: !d.is_active,
                        })
                      }
                      className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      {d.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
