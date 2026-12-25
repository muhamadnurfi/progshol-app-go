import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { adminApi, type AuthUser } from "../../lib/api";

interface UsersTabProps {
  currentUserId: string;
}

export function UsersTab({ currentUserId }: UsersTabProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState("");
  const [divisionId, setDivisionId] = useState("");

  const { data: usersRes, isLoading } = useQuery({
    queryKey: ["admin", "users", search],
    queryFn: () => adminApi.listUsers(search),
  });

  const { data: rolesRes } = useQuery({
    queryKey: ["admin", "roles"],
    queryFn: adminApi.listRoles,
  });

  const { data: divisionsRes } = useQuery({
    queryKey: ["admin", "divisions"],
    queryFn: adminApi.listDivisions,
  });

  const roles = rolesRes?.data ?? [];
  const divisions = (divisionsRes?.data ?? []).filter((d) => d.is_active);
  const selectedRole = roles.find((r) => r.id === roleId);
  const isDivisiRole = selectedRole?.code === "divisi";

  const resetForm = () => {
    setEditingUser(null);
    setName("");
    setEmail("");
    setUsername("");
    setPassword("");
    setRoleId("");
    setDivisionId("");
  };

  const createMutation = useMutation({
    mutationFn: adminApi.createUser,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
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
      payload: {
        name: string;
        email: string;
        username?: string | null;
        role_id: string;
        division_id: string | null;
      };
    }) => adminApi.updateUser(id, payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      setFeedback({ type: "success", text: res.message });
      resetForm();
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      adminApi.updateUserStatus(id, is_active),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      setFeedback({ type: "success", text: res.message });
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: ({ id, pwd }: { id: string; pwd: string }) =>
      adminApi.resetUserPassword(id, pwd),
    onSuccess: (res) => {
      setFeedback({ type: "success", text: res.message });
      setResetTarget(null);
      setNewPassword("");
    },
    onError: (err: Error) => setFeedback({ type: "error", text: err.message }),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const payload = {
      name,
      email,
      username: username.trim() || null,
      role_id: roleId,
      division_id: divisionId || null,
    };

    if (editingUser) {
      updateMutation.mutate({ id: editingUser.id, payload });
    } else {
      createMutation.mutate({ ...payload, password });
    }
  };

  const startEdit = (user: AuthUser) => {
    setFeedback(null);
    setEditingUser(user);
    setName(user.name);
    setEmail(user.email);
    setUsername(user.username ?? "");
    setPassword("");
    setRoleId(user.role_id);
    setDivisionId(user.division_id ?? "");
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
            {editingUser
              ? `Edit Pengguna: ${editingUser.name}`
              : "Tambah Pengguna Baru"}
          </h2>
          {editingUser && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Batal Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div>
            <label
              htmlFor="user-name"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Nama Lengkap
            </label>
            <input
              id="user-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Ahmad Fauzi"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="user-email"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Email
            </label>
            <input
              id="user-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@progshol.local"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="user-username"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Username (Opsional)
            </label>
            <input
              id="user-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Contoh: ahmad.fauzi"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
            />
          </div>

          {!editingUser && (
            <div>
              <label
                htmlFor="user-password"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Password Awal (min. 8 karakter)
              </label>
              <input
                id="user-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="user-role"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Role
            </label>
            <select
              id="user-role"
              required
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900"
            >
              <option value="">-- Pilih Role --</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="user-division"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Divisi {isDivisiRole ? "(Wajib untuk role Divisi)" : "(Opsional)"}
            </label>
            <select
              id="user-division"
              required={isDivisiRole}
              value={divisionId}
              onChange={(e) => setDivisionId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900"
            >
              <option value="">-- Tanpa Divisi / Lintas Divisi --</option>
              {divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={createMutation.isPending || updateMutation.isPending}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {editingUser ? "Simpan Perubahan" : "Tambah Pengguna"}
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Daftar Pengguna ({usersRes?.data.length ?? 0})
          </h3>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, email, atau username..."
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-slate-900 sm:w-64"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Pengguna</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Divisi</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    Memuat data pengguna...
                  </td>
                </tr>
              ) : (
                (usersRes?.data ?? []).map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{u.name}</p>
                      <p className="text-xs text-slate-500">
                        {u.email}
                        {u.username ? (
                          <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                            @{u.username}
                          </span>
                        ) : null}
                      </p>
                    </td>
                    <td className="px-4 py-3">{u.role.name}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {u.division?.name ?? "-"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          u.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {u.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="space-x-2 px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEdit(u)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(u);
                          setNewPassword("");
                        }}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Reset PW
                      </button>
                      <button
                        type="button"
                        disabled={
                          u.id === currentUserId ||
                          toggleStatusMutation.isPending
                        }
                        onClick={() =>
                          toggleStatusMutation.mutate({
                            id: u.id,
                            is_active: !u.is_active,
                          })
                        }
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {u.is_active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              resetPasswordMutation.mutate({
                id: resetTarget.id,
                pwd: newPassword,
              });
            }}
            className="w-full max-w-sm rounded-xl bg-white p-6 shadow-lg"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Reset Password
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {resetTarget.name} ({resetTarget.email})
            </p>
            <div className="mt-4">
              <label
                htmlFor="reset-new-pw"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Password Baru (min. 8 karakter)
              </label>
              <input
                id="reset-new-pw"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={resetPasswordMutation.isPending}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Simpan Password
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
