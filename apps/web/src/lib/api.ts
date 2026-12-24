const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8080/api/v1";

export type BudgetRevisionStatus = "pending" | "approved" | "rejected";
export type BudgetRevisionDecision = "approved" | "rejected";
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

export type ProgramStatus =
  | "draft"
  | "submitted"
  | "revision"
  | "rejected"
  | "approved"
  | "in_progress"
  | "completed";

export interface RefUser {
  id: string;
  name: string;
  email: string;
  division_id: string | null;
}

export interface ProgramReferences {
  work_years: WorkYear[];
  divisions: Division[];
  users: RefUser[];
}

export interface ProgramSupportingDivision {
  id: string;
  program_id: string;
  division_id: string;
  division: Division;
}

export interface ProgramMember {
  id: string;
  program_id: string;
  user_id: string | null;
  user?: RefUser | null;
  member_name: string;
  role_in_program: string;
}

export interface ProgramBudget {
  id: string;
  program_id: string;
  item_name: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  total_amount: number;
}

export interface Program {
  id: string;
  code: string;
  name: string;
  description: string;
  objective: string;
  work_year_id: string;
  work_year: WorkYear;
  division_id: string;
  division: Division;
  pic_user_id: string;
  pic: AuthUser;
  start_date: string;
  end_date: string;
  target_audience: string;
  expected_output: string;
  status: ProgramStatus;
  progress_percent: number;
  is_archived: boolean;
  created_by: string;
  creator?: AuthUser;
  submitted_at: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  supporting_divisions: ProgramSupportingDivision[];
  members: ProgramMember[];
  budgets: ProgramBudget[];
  total_budget: number;
}

export interface ProgramUpsertPayload {
  name: string;
  description: string;
  objective: string;
  work_year_id: string;
  division_id: string;
  pic_user_id: string;
  start_date: string;
  end_date: string;
  target_audience: string;
  expected_output: string;
  supporting_division_ids: string[];
  members: {
    user_id: string | null;
    member_name: string;
    role_in_program: string;
  }[];
  budgets: {
    item_name: string;
    description: string;
    quantity: number;
    unit: string;
    unit_price: number;
  }[];
}

export interface ProgramFilterParams {
  work_year_id?: string;
  division_id?: string;
  status?: string;
  search?: string;
}

export interface BudgetItemSnapshot {
  id?: string | null;
  item_name: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  total_amount: number;
}

export interface BudgetRevisionApproval {
  id: string;
  budget_revision_id: string;
  approver_id: string;
  approver: AuthUser;
  decision: BudgetRevisionDecision;
  notes: string | null;
  decided_at: string;
  created_at: string;
}

export interface BudgetRevision {
  id: string;
  program_id: string;
  program?: Program;
  revision_number: number;
  reason: string;
  previous_total: number;
  proposed_total: number;
  previous_items: BudgetItemSnapshot[];
  proposed_items: BudgetItemSnapshot[];
  status: BudgetRevisionStatus;
  requested_by: string;
  requester: AuthUser;
  requested_at: string;
  created_at: string;
  updated_at: string;
  approvals?: BudgetRevisionApproval[];
  reviews?: BudgetReview[];
  delta: number;
}

export interface PendingRevisionItem extends BudgetRevision {
  review_count: number;
  latest_review: BudgetReview | null;
}

export interface BudgetRevisionFilters {
  status?: string;
  work_year_id?: string;
  division_id?: string;
  program_id?: string;
  search?: string;
}

export interface PendingRevisionFilters {
  work_year_id?: string;
  division_id?: string;
  search?: string;
  reviewed?: "true" | "false" | "";
}

export interface ProposedBudgetItemPayload {
  id?: string | null;
  item_name: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
}

export interface CreateBudgetRevisionPayload {
  reason: string;
  proposed_items: ProposedBudgetItemPayload[];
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

export const programsApi = {
  getReferences: () =>
    request<{ data: ProgramReferences }>("/programs/references"),

  list: (filters: ProgramFilterParams = {}) => {
    const params = new URLSearchParams();
    if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
    if (filters.division_id) params.set("division_id", filters.division_id);
    if (filters.status) params.set("status", filters.status);
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    const qs = params.toString();
    return request<{ data: Program[] }>(`/programs${qs ? `?${qs}` : ""}`);
  },

  getById: (id: string) => request<{ data: Program }>(`/programs/${id}`),

  create: (payload: ProgramUpsertPayload) =>
    request<{ message: string; data: Program }>("/programs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  update: (id: string, payload: ProgramUpsertPayload) =>
    request<{ message: string; data: Program }>(`/programs/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  remove: (id: string) =>
    request<{ message: string }>(`/programs/${id}`, {
      method: "DELETE",
    }),

  submit: (id: string) =>
    request<{ message: string; data: Program }>(`/programs/${id}/submit`, {
      method: "PATCH",
    }),
};

export type ApprovalDecision = "approved" | "revision_requested" | "rejected";

export type BudgetReviewStatus = "feasible" | "needs_clarification" | "noted";

export interface ProgramApproval {
  id: string;
  program_id: string;
  program?: Program;
  approver_id: string;
  approver: AuthUser;
  decision: ApprovalDecision;
  notes: string | null;
  decided_at: string;
  created_at: string;
}

export interface BudgetReview {
  id: string;
  program_id: string;
  program?: Program;
  budget_revision_id: string | null;
  reviewer_id: string;
  reviewer: AuthUser;
  status: BudgetReviewStatus;
  notes: string;
  recommendations: string | null;
  reviewed_at: string;
  created_at: string;
}

export interface PendingProgramItem extends Program {
  budget_item_count: number;
  budget_review_count: number;
  latest_budget_review: BudgetReview | null;
}

export interface ReviewQueueItem extends Program {
  budget_item_count: number;
  review_count: number;
  latest_review: BudgetReview | null;
}

export interface ApprovalPendingFilters {
  work_year_id?: string;
  division_id?: string;
  search?: string;
}

export interface ApprovalHistoryFilters {
  decision?: string;
  work_year_id?: string;
  division_id?: string;
}

export interface ReviewQueueFilters {
  status?: string;
  work_year_id?: string;
  division_id?: string;
  search?: string;
  reviewed?: "true" | "false" | "";
}

export interface ReviewHistoryFilters {
  status?: string;
  work_year_id?: string;
  division_id?: string;
}

export const approvalsApi = {
  listPending: (filters: ApprovalPendingFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
    if (filters.division_id) params.set("division_id", filters.division_id);
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    const qs = params.toString();
    return request<{ data: PendingProgramItem[] }>(
      `/approvals/pending${qs ? `?${qs}` : ""}`,
    );
  },

  listHistory: (filters: ApprovalHistoryFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.decision) params.set("decision", filters.decision);
    if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
    if (filters.division_id) params.set("division_id", filters.division_id);
    const qs = params.toString();
    return request<{ data: ProgramApproval[] }>(
      `/approvals/history${qs ? `?${qs}` : ""}`,
    );
  },

  listByProgram: (programId: string) =>
    request<{ data: ProgramApproval[] }>(`/programs/${programId}/approvals`),

  decide: (
    programId: string,
    payload: { decision: ApprovalDecision; notes: string },
  ) =>
    request<{
      message: string;
      data: {
        approval: ProgramApproval;
        program_status: ProgramStatus;
        approved_at: string | null;
      };
    }>(`/programs/${programId}/approvals`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export const financeApi = {
  listQueue: (filters: ReviewQueueFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.status) params.set("status", filters.status);
    if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
    if (filters.division_id) params.set("division_id", filters.division_id);
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    if (filters.reviewed) params.set("reviewed", filters.reviewed);
    const qs = params.toString();
    return request<{ data: ReviewQueueItem[] }>(
      `/finance/reviews/queue${qs ? `?${qs}` : ""}`,
    );
  },

  listHistory: (filters: ReviewHistoryFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.status) params.set("status", filters.status);
    if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
    if (filters.division_id) params.set("division_id", filters.division_id);
    const qs = params.toString();
    return request<{ data: BudgetReview[] }>(
      `/finance/reviews${qs ? `?${qs}` : ""}`,
    );
  },

  listByProgram: (programId: string) =>
    request<{ data: BudgetReview[] }>(`/programs/${programId}/budget-reviews`),

  createReview: (
    programId: string,
    payload: {
      budget_revision_id?: string | null;
      status: BudgetReviewStatus;
      notes: string;
      recommendations?: string;
    },
  ) =>
    request<{ message: string; data: BudgetReview }>(
      `/programs/${programId}/budget-reviews`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),
};

export const budgetRevisionsApi = {
  list: (filters: BudgetRevisionFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.status) params.set("status", filters.status);
    if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
    if (filters.division_id) params.set("division_id", filters.division_id);
    if (filters.program_id) params.set("program_id", filters.program_id);
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    const qs = params.toString();
    return request<{ data: BudgetRevision[] }>(
      `/budget-revisions${qs ? `?${qs}` : ""}`,
    );
  },

  listPending: (filters: PendingRevisionFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
    if (filters.division_id) params.set("division_id", filters.division_id);
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    if (filters.reviewed) params.set("reviewed", filters.reviewed);
    const qs = params.toString();
    return request<{ data: PendingRevisionItem[] }>(
      `/budget-revisions/pending${qs ? `?${qs}` : ""}`,
    );
  },

  listByProgram: (programId: string) =>
    request<{ data: BudgetRevision[] }>(
      `/programs/${programId}/budget-revisions`,
    ),

  getById: (revisionId: string) =>
    request<{ data: BudgetRevision }>(`/budget-revisions/${revisionId}`),

  create: (programId: string, payload: CreateBudgetRevisionPayload) =>
    request<{ message: string; data: BudgetRevision }>(
      `/programs/${programId}/budget-revisions`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  remove: (revisionId: string) =>
    request<{ message: string }>(`/budget-revisions/${revisionId}`, {
      method: "DELETE",
    }),

  createReview: (
    revisionId: string,
    payload: {
      status: BudgetReviewStatus;
      notes: string;
      recommendations?: string;
    },
  ) =>
    request<{ message: string; data: BudgetReview }>(
      `/budget-revisions/${revisionId}/reviews`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  decide: (
    revisionId: string,
    payload: { decision: BudgetRevisionDecision; notes: string },
  ) =>
    request<{
      message: string;
      data: {
        revision: BudgetRevision;
        approval: BudgetRevisionApproval;
        program_budgets: ProgramBudget[];
        total_budget: number;
      };
    }>(`/budget-revisions/${revisionId}/approvals`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
