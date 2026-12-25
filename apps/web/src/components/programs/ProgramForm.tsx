import { Plus, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useMemo, useState } from "react";
import type {
  AuthUser,
  Program,
  ProgramReferences,
  ProgramUpsertPayload,
} from "../../lib/api";
import { cn, formatRupiah, toDateInputValue } from "../../lib/utils";
import { Input } from "../ui/input";

interface MemberDraft {
  key: string;
  user_id: string;
  member_name: string;
  role_in_program: string;
}

interface BudgetDraft {
  key: string;
  item_name: string;
  description: string;
  quantity: string;
  unit: string;
  unit_price: string;
}

interface ProgramFormProps {
  currentUser: AuthUser;
  references: ProgramReferences;
  initialData?: Program;
  submitLabel: string;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onSubmit: (payload: ProgramUpsertPayload) => void;
  onCancel: () => void;
}

function makeKey(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function parseNonNegativeInt(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

function BottomGradient() {
  return (
    <>
      <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-linear-to-r from-transparent via-cyan-400 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
      <span className="absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-linear-to-r from-transparent via-indigo-400 to-transparent opacity-0 blur-xs transition duration-500 group-hover/btn:opacity-100" />
    </>
  );
}

export function ProgramForm({
  currentUser,
  references,
  initialData,
  submitLabel,
  isSubmitting,
  errorMessage,
  onSubmit,
  onCancel,
}: ProgramFormProps) {
  const activeWorkYear =
    references.work_years.find((wy) => wy.is_active) ??
    references.work_years[0];

  const isDivisiUser = currentUser.role.code === "divisi";
  const isKeimamanUser = currentUser.role.code === "keimaman";
  const isDivisionLocked = isDivisiUser || isKeimamanUser;
  const keimamanDivisionId =
    currentUser.division_id ??
    references.divisions.find((d) => d.code === "keimaman")?.id ??
    "";

  const [name, setName] = useState(initialData?.name ?? "");
  const [workYearId, setWorkYearId] = useState(
    initialData?.work_year_id ?? activeWorkYear?.id ?? "",
  );
  const [divisionId, setDivisionId] = useState(
    isDivisiUser
      ? (currentUser.division_id ?? "")
      : isKeimamanUser
        ? (initialData?.division_id ?? keimamanDivisionId)
        : (initialData?.division_id ?? ""),
  );
  const [picUserId, setPicUserId] = useState(
    initialData?.pic_user_id ?? currentUser.id,
  );
  const [startDate, setStartDate] = useState(
    toDateInputValue(initialData?.start_date),
  );
  const [endDate, setEndDate] = useState(
    toDateInputValue(initialData?.end_date),
  );
  const [description, setDescription] = useState(
    initialData?.description ?? "",
  );
  const [objective, setObjective] = useState(initialData?.objective ?? "");
  const [targetAudience, setTargetAudience] = useState(
    initialData?.target_audience ?? "",
  );
  const [expectedOutput, setExpectedOutput] = useState(
    initialData?.expected_output ?? "",
  );

  const [supportingIds, setSupportingIds] = useState<string[]>(
    initialData?.supporting_divisions.map((sd) => sd.division_id) ?? [],
  );

  const [members, setMembers] = useState<MemberDraft[]>(() => {
    if (initialData?.members.length) {
      return initialData.members.map((m) => ({
        key: m.id,
        user_id: m.user_id ?? "",
        member_name: m.member_name,
        role_in_program: m.role_in_program,
      }));
    }
    return [];
  });

  const [budgets, setBudgets] = useState<BudgetDraft[]>(() => {
    if (initialData?.budgets.length) {
      return initialData.budgets.map((b) => ({
        key: b.id,
        item_name: b.item_name,
        description: b.description,
        quantity: String(b.quantity),
        unit: b.unit,
        unit_price: String(b.unit_price),
      }));
    }
    return [
      {
        key: makeKey("budget"),
        item_name: "",
        description: "",
        quantity: "1",
        unit: "paket",
        unit_price: "0",
      },
    ];
  });

  const [localError, setLocalError] = useState<string | null>(null);

  const availableSupportingDivisions = useMemo(
    () => references.divisions.filter((d) => d.id !== divisionId),
    [references.divisions, divisionId],
  );

  const grandTotal = useMemo(() => {
    return budgets.reduce((sum, item) => {
      const qty = parseNonNegativeInt(item.quantity);
      const price = parseNonNegativeInt(item.unit_price);
      return sum + qty * price;
    }, 0);
  }, [budgets]);

  const toggleSupportingDivision = (id: string) => {
    setSupportingIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleMainDivisionChange = (newDivId: string) => {
    setDivisionId(newDivId);
    setSupportingIds((prev) => prev.filter((id) => id !== newDivId));
  };

  const addMemberRow = () => {
    setMembers((prev) => [
      ...prev,
      {
        key: makeKey("member"),
        user_id: "",
        member_name: "",
        role_in_program: "",
      },
    ]);
  };

  const updateMemberRow = (
    key: string,
    patch: Partial<Omit<MemberDraft, "key">>,
  ) => {
    setMembers((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  const removeMemberRow = (key: string) => {
    setMembers((prev) => prev.filter((row) => row.key !== key));
  };

  const addBudgetRow = () => {
    setBudgets((prev) => [
      ...prev,
      {
        key: makeKey("budget"),
        item_name: "",
        description: "",
        quantity: "1",
        unit: "paket",
        unit_price: "0",
      },
    ]);
  };

  const updateBudgetRow = (
    key: string,
    patch: Partial<Omit<BudgetDraft, "key">>,
  ) => {
    setBudgets((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  const removeBudgetRow = (key: string) => {
    setBudgets((prev) => prev.filter((row) => row.key !== key));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (endDate < startDate) {
      setLocalError(
        "Tanggal selesai tidak boleh lebih awal dari tanggal mulai.",
      );
      return;
    }

    const cleanedMembers = members
      .filter((m) => m.member_name.trim().length > 0)
      .map((m) => ({
        user_id: m.user_id.trim() ? m.user_id.trim() : null,
        member_name: m.member_name.trim(),
        role_in_program: m.role_in_program.trim(),
      }));

    const filledBudgets = budgets.filter(
      (b) =>
        b.item_name.trim().length > 0 || parseNonNegativeInt(b.unit_price) > 0,
    );

    for (const b of filledBudgets) {
      if (b.item_name.trim().length < 2) {
        setLocalError("Nama komponen anggaran minimal 2 karakter.");
        return;
      }
      if (parseNonNegativeInt(b.quantity) <= 0) {
        setLocalError(
          `Kuantitas untuk "${b.item_name}" harus lebih besar dari 0.`,
        );
        return;
      }
      if (!b.unit.trim()) {
        setLocalError(`Satuan untuk "${b.item_name}" wajib diisi.`);
        return;
      }
    }

    onSubmit({
      name: name.trim(),
      description: description.trim(),
      objective: objective.trim(),
      work_year_id: workYearId,
      division_id: divisionId,
      pic_user_id: picUserId,
      start_date: startDate,
      end_date: endDate,
      target_audience: targetAudience.trim(),
      expected_output: expectedOutput.trim(),
      supporting_division_ids: supportingIds.filter((id) => id !== divisionId),
      members: cleanedMembers,
      budgets: filledBudgets.map((b) => ({
        item_name: b.item_name.trim(),
        description: b.description.trim(),
        quantity: parseNonNegativeInt(b.quantity),
        unit: b.unit.trim(),
        unit_price: parseNonNegativeInt(b.unit_price),
      })),
    });
  };

  const activeError = localError || errorMessage;

  return (
    <motion.form
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      onSubmit={handleSubmit}
      className="space-y-6"
    >
      {activeError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {activeError}
        </div>
      )}

      {/* Bagian 1: Informasi Utama */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">
          1. Informasi Program Amal Solih
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Lengkapi identitas, jadwal pelaksanaan, tujuan, dan target capaian.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="md:col-span-2 lg:col-span-3">
            <label
              htmlFor="prog-name"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Nama Program Amal Solih
            </label>
            <Input
              id="prog-name"
              type="text"
              required
              minLength={3}
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Kajian Rutin Akhir Pekan & Pembinaan Pemuda"
            />
          </div>

          <div>
            <label
              htmlFor="prog-work-year"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Tahun Amal Solih
            </label>
            <select
              id="prog-work-year"
              required
              value={workYearId}
              onChange={(e) => setWorkYearId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
            >
              <option value="">-- Pilih Tahun --</option>
              {references.work_years.map((wy) => (
                <option key={wy.id} value={wy.id} disabled={!wy.is_active}>
                  {wy.year}{" "}
                  {wy.is_active ? "(Aktif)" : "(Arsip / Read-Only)"}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="prog-division"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Divisi Penanggung Jawab
            </label>
            <select
              id="prog-division"
              required
              disabled={isDivisionLocked}
              value={divisionId}
              onChange={(e) => handleMainDivisionChange(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900 disabled:bg-slate-100 disabled:text-slate-600"
            >
              <option value="">-- Pilih Divisi --</option>
              {references.divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="prog-pic"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              PIC Utama
            </label>
            <select
              id="prog-pic"
              required
              value={picUserId}
              onChange={(e) => setPicUserId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
            >
              <option value="">-- Pilih PIC Utama --</option>
              {references.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="prog-start"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Tanggal Mulai
            </label>
            <Input
              id="prog-start"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="prog-end"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Tanggal Selesai
            </label>
            <Input
              id="prog-end"
              type="date"
              required
              min={startDate || undefined}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          <div className="md:col-span-2 lg:col-span-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="prog-desc"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Deskripsi Singkat Program
              </label>
              <textarea
                id="prog-desc"
                required
                minLength={5}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Uraikan ruang lingkup dan bentuk kegiatan..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="prog-obj"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Tujuan Pelaksanaan
              </label>
              <textarea
                id="prog-obj"
                required
                minLength={5}
                rows={3}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="Apa manfaat atau tujuan utama yang ingin dicapai?"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="prog-target"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Sasaran / Peserta
              </label>
              <Input
                id="prog-target"
                type="text"
                required
                minLength={2}
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                placeholder="Contoh: Seluruh jamaah dan muda-mudi"
              />
            </div>

            <div>
              <label
                htmlFor="prog-output"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Output yang Diharapkan
              </label>
              <Input
                id="prog-output"
                type="text"
                required
                minLength={2}
                value={expectedOutput}
                onChange={(e) => setExpectedOutput(e.target.value)}
                placeholder="Contoh: Terlaksana 12 sesi kajian dengan kehadiran minimal 80%"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Bagian 2: Divisi Pendukung & Anggota Pelaksana */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">
          2. Divisi Pendukung & Tim Pelaksana
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Pilih divisi lain yang turut mendukung serta daftar panitia pelaksana
          (opsional).
        </p>

        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-slate-700">
            Divisi Pendukung
          </p>
          {availableSupportingDivisions.length === 0 ? (
            <p className="text-xs text-slate-400">
              Tidak ada divisi lain yang tersedia.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {availableSupportingDivisions.map((div) => {
                const selected = supportingIds.includes(div.id);
                return (
                  <button
                    key={div.id}
                    type="button"
                    onClick={() => toggleSupportingDivision(div.id)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-medium transition",
                      selected
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    {selected ? "✓ " : "+ "}
                    {div.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-medium text-slate-700">
              Anggota Pelaksana ({members.length})
            </p>
            <button
              type="button"
              onClick={addMemberRow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Anggota
            </button>
          </div>

          {members.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-4 py-4 text-center text-xs text-slate-400">
              Belum ada anggota tambahan. Klik "Tambah Anggota" bila diperlukan.
            </p>
          ) : (
            <div className="space-y-3">
              {members.map((row) => (
                <div
                  key={row.key}
                  className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 md:grid-cols-12"
                >
                  <div className="md:col-span-4">
                    <label className="mb-1 block text-xs text-slate-500">
                      Kaitkan Akun (Opsional)
                    </label>
                    <select
                      value={row.user_id}
                      onChange={(e) => {
                        const selectedUid = e.target.value;
                        const matched = references.users.find(
                          (u) => u.id === selectedUid,
                        );
                        updateMemberRow(row.key, {
                          user_id: selectedUid,
                          member_name:
                            matched && !row.member_name
                              ? matched.name
                              : row.member_name,
                        });
                      }}
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                    >
                      <option value="">-- Non-akun / Manual --</option>
                      {references.users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-4">
                    <label className="mb-1 block text-xs text-slate-500">
                      Nama Anggota
                    </label>
                    <Input
                      type="text"
                      required
                      value={row.member_name}
                      onChange={(e) =>
                        updateMemberRow(row.key, {
                          member_name: e.target.value,
                        })
                      }
                      placeholder="Nama lengkap anggota"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs text-slate-500">
                      Peran dalam Program
                    </label>
                    <Input
                      type="text"
                      value={row.role_in_program}
                      onChange={(e) =>
                        updateMemberRow(row.key, {
                          role_in_program: e.target.value,
                        })
                      }
                      placeholder="Misal: Sekretaris / Konsumsi"
                    />
                  </div>

                  <div className="flex items-end justify-end md:col-span-1">
                    <button
                      type="button"
                      onClick={() => removeMemberRow(row.key)}
                      aria-label="Hapus anggota"
                      className="flex h-10 w-10 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Bagian 3: Rincian Anggaran (BIGINT Rupiah) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              3. Rincian Anggaran (Rupiah)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Nominal menggunakan bilangan bulat Rupiah penuh (tanpa desimal).
              Total dihitung otomatis oleh sistem.
            </p>
          </div>

          <button
            type="button"
            onClick={addBudgetRow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Komponen
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {budgets.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-400">
              Program tanpa anggaran (Rp 0). Klik "Tambah Komponen" jika
              membutuhkan dana.
            </p>
          ) : (
            budgets.map((row, index) => {
              const subtotal =
                parseNonNegativeInt(row.quantity) *
                parseNonNegativeInt(row.unit_price);

              return (
                <div
                  key={row.key}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">
                      Komponen #{index + 1}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-slate-900">
                        Subtotal: {formatRupiah(subtotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeBudgetRow(row.key)}
                        aria-label="Hapus komponen anggaran"
                        className="rounded-md p-1 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                    <div className="md:col-span-4">
                      <label className="mb-1 block text-xs text-slate-500">
                        Nama Item
                      </label>
                      <Input
                        type="text"
                        value={row.item_name}
                        onChange={(e) =>
                          updateBudgetRow(row.key, {
                            item_name: e.target.value,
                          })
                        }
                        placeholder="Contoh: Konsumsi Peserta"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className="mb-1 block text-xs text-slate-500">
                        Keterangan (Opsional)
                      </label>
                      <Input
                        type="text"
                        value={row.description}
                        onChange={(e) =>
                          updateBudgetRow(row.key, {
                            description: e.target.value,
                          })
                        }
                        placeholder="Snack & air mineral"
                      />
                    </div>

                    <div className="md:col-span-1">
                      <label className="mb-1 block text-xs text-slate-500">
                        Qty
                      </label>
                      <Input
                        type="text"
                        inputMode="numeric"
                        value={row.quantity}
                        onChange={(e) =>
                          updateBudgetRow(row.key, {
                            quantity: e.target.value.replace(/[^\d]/g, ""),
                          })
                        }
                        placeholder="1"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="mb-1 block text-xs text-slate-500">
                        Satuan
                      </label>
                      <Input
                        type="text"
                        value={row.unit}
                        onChange={(e) =>
                          updateBudgetRow(row.key, { unit: e.target.value })
                        }
                        placeholder="kotak / paket"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="mb-1 block text-xs text-slate-500">
                        Harga Satuan (Rp)
                      </label>
                      <Input
                        type="text"
                        inputMode="numeric"
                        value={row.unit_price}
                        onChange={(e) =>
                          updateBudgetRow(row.key, {
                            unit_price: e.target.value.replace(/[^\d]/g, ""),
                          })
                        }
                        placeholder="15000"
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-900 px-5 py-4 text-white">
          <span className="text-xs font-medium text-slate-300 uppercase tracking-wider">
            Total Estimasi Anggaran
          </span>
          <span className="text-xl font-bold tracking-tight">
            {formatRupiah(grandTotal)}
          </span>
        </div>
      </section>

      {/* Tombol Aksi */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          Batal
        </button>

        <button
          type="submit"
          disabled={isSubmitting}
          className="group/btn relative h-10 rounded-lg bg-linear-to-br from-slate-900 to-slate-800 px-6 text-sm font-medium text-white shadow-sm transition hover:from-slate-800 hover:to-slate-700 disabled:opacity-50"
        >
          {isSubmitting ? "Menyimpan..." : submitLabel}
          <BottomGradient />
        </button>
      </div>
    </motion.form>
  );
}
