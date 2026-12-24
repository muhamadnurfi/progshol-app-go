const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8080/api/v1";

export interface Role {
  id: string;
  code: "admin" | "keimaman" | "keuangan" | "divisi";
  name: string;
  description: string;
}

export interface Division {
  id: string;
  code: string;
  name: string;
  description: string;
  is_active: boolean;
}

export interface WorkYear {
  id: string;
  year: number;
  is_active: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role_id: string;
  role: Role;
  division_id: string | null;
  division?: Division | null;
  is_active: boolean;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || "Terjadi kesalahan pada server");
  }

  return data as T;
}

export const authApi = {
  login: (payload: { email: string; password: string }) =>
    request<{ message: string; user: AuthUser }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  me: () => request<{ user: AuthUser }>("/auth/me"),

  logout: () =>
    request<{ message: string }>("/auth/logout", {
      method: "POST",
    }),
};

export const adminApi = {
  listRoles: () => request<{ data: Role[] }>("/admin/roles"),

  // Divisions
  listDivisions: () => request<{ data: Division[] }>("/admin/divisions"),
  createDivision: (payload: {
    code: string;
    name: string;
    description: string;
  }) =>
    request<{ message: string; data: Division }>("/admin/divisions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateDivision: (
    id: string,
    payload: { code: string; name: string; description: string },
  ) =>
    request<{ message: string; data: Division }>(`/admin/divisions/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  updateDivisionStatus: (id: string, is_active: boolean) =>
    request<{ message: string; data: Division }>(
      `/admin/divisions/${id}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ is_active }),
      },
    ),

  // Work Years
  listWorkYears: () => request<{ data: WorkYear[] }>("/admin/work-years"),
  createWorkYear: (year: number) =>
    request<{ message: string; data: WorkYear }>("/admin/work-years", {
      method: "POST",
      body: JSON.stringify({ year }),
    }),
  activateWorkYear: (id: string) =>
    request<{ message: string; data: WorkYear }>(
      `/admin/work-years/${id}/activate`,
      {
        method: "PATCH",
      },
    ),

  // Users
  listUsers: (search?: string) => {
    const query = search?.trim()
      ? `?search=${encodeURIComponent(search.trim())}`
      : "";
    return request<{ data: AuthUser[] }>(`/admin/users${query}`);
  },
  createUser: (payload: {
    name: string;
    email: string;
    password: string;
    role_id: string;
    division_id: string | null;
  }) =>
    request<{ message: string; data: AuthUser }>("/admin/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateUser: (
    id: string,
    payload: {
      name: string;
      email: string;
      role_id: string;
      division_id: string | null;
    },
  ) =>
    request<{ message: string; data: AuthUser }>(`/admin/users/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  updateUserStatus: (id: string, is_active: boolean) =>
    request<{ message: string; data: AuthUser }>(`/admin/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active }),
    }),
  resetUserPassword: (id: string, new_password: string) =>
    request<{ message: string }>(`/admin/users/${id}/reset-password`, {
      method: "PATCH",
      body: JSON.stringify({ new_password }),
    }),
};
