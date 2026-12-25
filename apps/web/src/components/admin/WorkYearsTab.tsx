import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { adminApi } from "../../lib/api";

export function WorkYearsTab() {
  const queryClient = useQueryClient();
  const [yearInput, setYearInput] = useState(
    String(new Date().getFullYear() + 1),
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const { data: yearsRes, isLoading } = useQuery({
    queryKey: ["admin", "work-years"],
    queryFn: adminApi.listWorkYears,
  });

  const createMutation = useMutation({
    mutationFn: (year: number) => adminApi.createWorkYear(year),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "work-years"] });
      setFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  const activateMutation = useMutation({
    mutationFn: (id: string) => adminApi.activateWorkYear(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "work-years"] });
      setFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    createMutation.mutate(Number(yearInput));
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
        className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div>
          <label
            htmlFor="work-year-input"
            className="mb-1 block text-xs font-medium text-slate-700"
          >
            Tambah Periode Tahun Amal Solih (2020 - 2100)
          </label>
          <input
            id="work-year-input"
            type="number"
            min={2020}
            max={2100}
            required
            value={yearInput}
            onChange={(e) => setYearInput(e.target.value)}
            className="w-44 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
          />
        </div>
        <button
          type="submit"
          disabled={createMutation.isPending}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          Tambah Tahun
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
        Hanya <strong>Tahun Amal Solih Aktif</strong> yang dapat menerima
        perubahan data (program, revisi anggaran, realisasi keuangan, progres,
        dan evaluasi). Periode nonaktif otomatis bersifat{" "}
        <strong>read-only</strong>.
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading ? (
          <p className="text-sm text-slate-500">Memuat tahun amal solih...</p>
        ) : (
          (yearsRes?.data ?? []).map((wy) => (
            <div
              key={wy.id}
              className={`flex items-center justify-between rounded-xl border p-5 shadow-sm ${
                wy.is_active
                  ? "border-emerald-300 bg-emerald-50/50"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div>
                <p className="text-xl font-bold text-slate-900">{wy.year}</p>
                <span
                  className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    wy.is_active
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {wy.is_active ? "Periode Aktif" : "Nonaktif (Read-Only)"}
                </span>
              </div>

              {!wy.is_active && (
                <button
                  type="button"
                  disabled={activateMutation.isPending}
                  onClick={() => activateMutation.mutate(wy.id)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  Jadikan Aktif
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
