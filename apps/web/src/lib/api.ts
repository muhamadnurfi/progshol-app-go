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
