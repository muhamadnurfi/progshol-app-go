const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8080/api/v1";

export type BudgetRevisionStatus = "pending" | "approved" | "rejected";
export type BudgetRevisionDecision = "approved" | "rejected";
export type EvaluationStatus = "not_evaluated" | "in_progress" | "completed";
export type PriorityQueueType =
  | "program_approval"
  | "budget_revision"
  | "program_evaluation"
  | "program_revision";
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
  archived?: "false" | "true" | "all";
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

export interface BudgetTransaction {
  id: string;
  program_id: string;
  program?: Program;
  budget_item_id: string;
  budget_item?: ProgramBudget;
  transaction_date: string;
  description: string;
  amount: number;
  receipt_url: string | null;
  recorded_by: string;
  recorder: AuthUser;
  created_at: string;
  updated_at: string;
}

export interface ProgramBudgetItemSummary {
  budget_item_id: string;
  item_name: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  budget_amount: number;
  spent_amount: number;
  remaining_amount: number;
  transaction_count: number;
  utilization_percent: number;
  is_over_budget: boolean;
}

export interface ProgramBudgetSummary {
  program_id: string;
  program_code: string;
  program_name: string;
  program_status: ProgramStatus;
  total_budget: number;
  total_spent: number;
  total_remaining: number;
  transaction_count: number;
  utilization_percent: number;
  is_over_budget: boolean;
  items: ProgramBudgetItemSummary[];
}

export interface RealizationOverviewItem {
  program_id: string;
  program_code: string;
  program_name: string;
  program_status: ProgramStatus;
  work_year_id: string;
  work_year: number;
  work_year_is_active: boolean;
  division_id: string;
  division_name: string;
  pic_name: string;
  budget_item_count: number;
  transaction_count: number;
  total_budget: number;
  total_spent: number;
  total_remaining: number;
  utilization_percent: number;
  is_over_budget: boolean;
}

export interface RealizationOverviewMeta {
  total_programs: number;
  grand_total_budget: number;
  grand_total_spent: number;
  grand_total_remain: number;
  utilization_percent: number;
  total_transactions: number;
}

export interface TransactionLedgerMeta {
  total_transactions: number;
  total_amount: number;
}

export interface TransactionUpsertPayload {
  budget_item_id: string;
  transaction_date: string;
  description: string;
  amount: number;
  receipt_url?: string;
}

export interface ProgramTransactionsFilters {
  budget_item_id?: string;
  start_date?: string;
  end_date?: string;
  search?: string;
}

export interface RealizationOverviewFilters {
  status?: string;
  work_year_id?: string;
  division_id?: string;
  search?: string;
}

export interface AllTransactionsFilters {
  work_year_id?: string;
  division_id?: string;
  program_id?: string;
  budget_item_id?: string;
  start_date?: string;
  end_date?: string;
  search?: string;
}

export interface ProgramProgress {
  id: string;
  program_id: string;
  program?: Program;
  progress_percent: number;
  progress_note: string;
  obstacles: string | null;
  documentation_url: string | null;
  recorded_by: string;
  recorder: AuthUser;
  recorded_at: string;
  created_at: string;
}

export interface ProgramProgressMeta {
  program_id: string;
  program_status: ProgramStatus;
  progress_percent: number;
  entry_count: number;
  evaluation_status: EvaluationStatus;
  progress_locked: boolean;
}

export interface ProgramStateTransition {
  status: ProgramStatus;
  progress_percent: number;
  previous_status: ProgramStatus;
  status_changed: boolean;
}

export interface ProgramEvaluation {
  id: string;
  program_id: string;
  program?: Program;
  status: EvaluationStatus;
  execution_result: string | null;
  achieved_targets: string | null;
  unachieved_targets: string | null;
  obstacles: string | null;
  improvement_suggestions: string | null;
  total_realization: number;
  documentation_url: string | null;
  evaluated_by: string | null;
  evaluator?: AuthUser | null;
  evaluated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MonitoringOverviewItem {
  program_id: string;
  program_code: string;
  program_name: string;
  program_status: ProgramStatus;
  progress_percent: number;
  work_year_id: string;
  work_year: number;
  work_year_is_active: boolean;
  division_id: string;
  division_name: string;
  pic_name: string;
  start_date: string;
  end_date: string;
  progress_count: number;
  last_recorded_at: string | null;
  last_obstacles: string | null;
  evaluation_status: EvaluationStatus;
  has_evaluation: boolean;
  evaluation_total_realization: number;
  evaluated_at: string | null;
  total_budget: number;
  total_spent: number;
  utilization_percent: number;
}

export interface MonitoringOverviewMeta {
  total_programs: number;
  approved_count: number;
  in_progress_count: number;
  completed_count: number;
  evaluated_count: number;
  eval_in_progress: number;
  pending_eval_count: number;
  avg_progress_percent: number;
}

export interface MonitoringOverviewFilters {
  work_year_id?: string;
  division_id?: string;
  status?: string;
  evaluation_status?: EvaluationStatus | "";
  search?: string;
}

export interface EvaluationsListFilters {
  work_year_id?: string;
  division_id?: string;
  status?: EvaluationStatus | "";
  search?: string;
}

export interface CreateProgressPayload {
  progress_percent: number;
  progress_note: string;
  obstacles?: string;
  documentation_url?: string;
  recorded_at?: string;
}

export interface EvaluationUpsertPayload {
  status: EvaluationStatus;
  execution_result?: string;
  achieved_targets?: string;
  unachieved_targets?: string;
  obstacles?: string;
  improvement_suggestions?: string;
  documentation_url?: string;
}

export interface ExecutiveWorkYear {
  id: string;
  year: number;
  is_active: boolean;
}

export interface ExecutiveKPIs {
  total_programs: number;
  active_programs: number;
  completed_programs: number;
  pending_approval_count: number;
  revision_needed_count: number;
  pending_revision_count: number;
  pending_evaluation_count: number;
  evaluated_count: number;
  total_budget: number;
  total_spent: number;
  total_remaining: number;
  utilization_percent: number;
  avg_progress_percent: number;
}

export interface StatusCountItem {
  status: ProgramStatus;
  count: number;
}

export interface DivisionSummaryItem {
  division_id: string;
  division_name: string;
  program_count: number;
  active_count: number;
  completed_count: number;
  total_budget: number;
  total_spent: number;
  total_remaining: number;
  utilization_percent: number;
  avg_progress_percent: number;
}

export interface PriorityQueueItem {
  type: PriorityQueueType;
  entity_id: string;
  program_id: string;
  program_code: string;
  program_name: string;
  division_name: string;
  status_label: string;
  amount: number;
  updated_at: string;
}

export interface AuditLogEntry {
  id: string;
  user_id: string | null;
  user?: AuthUser | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before_data?: unknown;
  after_data?: unknown;
  ip_address: string;
  user_agent: string;
  created_at: string;
}

export interface ExecutiveDashboardData {
  selected_work_year: ExecutiveWorkYear | null;
  kpis: ExecutiveKPIs;
  status_distribution: StatusCountItem[];
  division_summaries: DivisionSummaryItem[];
  priority_queue: PriorityQueueItem[];
  recent_activities: AuditLogEntry[];
}

export interface DashboardFilters {
  work_year_id?: string;
  division_id?: string;
}

export interface AuditLogFilters {
  page?: number;
  limit?: number;
  action?: string;
  entity_type?: string;
  user_id?: string;
  start_date?: string;
  end_date?: string;
  search?: string;
}

export interface AuditLogListMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface AuditLogFilterOptions {
  actions: string[];
  entity_types: string[];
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
    if (filters.archived) params.set("archived", filters.archived);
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

  setArchive: (id: string, is_archived: boolean) =>
    request<{ message: string; data: Program }>(`/programs/${id}/archive`, {
      method: "PATCH",
      body: JSON.stringify({ is_archived }),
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

  getProgramSummary: (programId: string) =>
    request<{ data: ProgramBudgetSummary }>(
      `/programs/${programId}/budget-summary`,
    ),

  listProgramTransactions: (
    programId: string,
    filters: ProgramTransactionsFilters = {},
  ) => {
    const params = new URLSearchParams();
    if (filters.budget_item_id)
      params.set("budget_item_id", filters.budget_item_id);
    if (filters.start_date) params.set("start_date", filters.start_date);
    if (filters.end_date) params.set("end_date", filters.end_date);
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    const qs = params.toString();
    return request<{
      data: BudgetTransaction[];
      summary: ProgramBudgetSummary;
    }>(`/programs/${programId}/budget-transactions${qs ? `?${qs}` : ""}`);
  },

  createTransaction: (programId: string, payload: TransactionUpsertPayload) =>
    request<{
      message: string;
      data: BudgetTransaction;
      summary: ProgramBudgetSummary;
    }>(`/programs/${programId}/budget-transactions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listRealizationOverview: (filters: RealizationOverviewFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.status) params.set("status", filters.status);
    if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
    if (filters.division_id) params.set("division_id", filters.division_id);
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    const qs = params.toString();
    return request<{
      data: RealizationOverviewItem[];
      meta: RealizationOverviewMeta;
    }>(`/finance/realizations/overview${qs ? `?${qs}` : ""}`);
  },

  listAllTransactions: (filters: AllTransactionsFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
    if (filters.division_id) params.set("division_id", filters.division_id);
    if (filters.program_id) params.set("program_id", filters.program_id);
    if (filters.budget_item_id)
      params.set("budget_item_id", filters.budget_item_id);
    if (filters.start_date) params.set("start_date", filters.start_date);
    if (filters.end_date) params.set("end_date", filters.end_date);
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    const qs = params.toString();
    return request<{
      data: BudgetTransaction[];
      meta: TransactionLedgerMeta;
    }>(`/finance/transactions${qs ? `?${qs}` : ""}`);
  },

  updateTransaction: (txId: string, payload: TransactionUpsertPayload) =>
    request<{
      message: string;
      data: BudgetTransaction;
      summary: ProgramBudgetSummary;
    }>(`/finance/transactions/${txId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteTransaction: (txId: string) =>
    request<{
      message: string;
      summary: ProgramBudgetSummary;
    }>(`/finance/transactions/${txId}`, {
      method: "DELETE",
    }),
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

export const monitoringApi = {
  listOverview: (filters: MonitoringOverviewFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
    if (filters.division_id) params.set("division_id", filters.division_id);
    if (filters.status) params.set("status", filters.status);
    if (filters.evaluation_status)
      params.set("evaluation_status", filters.evaluation_status);
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    const qs = params.toString();
    return request<{
      data: MonitoringOverviewItem[];
      meta: MonitoringOverviewMeta;
    }>(`/monitoring/overview${qs ? `?${qs}` : ""}`);
  },

  listEvaluations: (filters: EvaluationsListFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
    if (filters.division_id) params.set("division_id", filters.division_id);
    if (filters.status) params.set("status", filters.status);
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    const qs = params.toString();
    return request<{ data: ProgramEvaluation[] }>(
      `/monitoring/evaluations${qs ? `?${qs}` : ""}`,
    );
  },

  listProgramProgress: (programId: string) =>
    request<{ data: ProgramProgress[]; meta: ProgramProgressMeta }>(
      `/programs/${programId}/progress`,
    ),

  createProgress: (programId: string, payload: CreateProgressPayload) =>
    request<{
      message: string;
      data: ProgramProgress;
      program_state: ProgramStateTransition;
    }>(`/programs/${programId}/progress`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteProgress: (progressId: string) =>
    request<{
      message: string;
      program_state: ProgramStateTransition;
    }>(`/monitoring/progress/${progressId}`, {
      method: "DELETE",
    }),

  getProgramEvaluation: (programId: string) =>
    request<{ data: ProgramEvaluation | null }>(
      `/programs/${programId}/evaluation`,
    ),

  createEvaluation: (programId: string, payload: EvaluationUpsertPayload) =>
    request<{ message: string; data: ProgramEvaluation }>(
      `/programs/${programId}/evaluation`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  updateEvaluation: (programId: string, payload: EvaluationUpsertPayload) =>
    request<{ message: string; data: ProgramEvaluation }>(
      `/programs/${programId}/evaluation`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    ),
};

export const dashboardApi = {
  getExecutive: (filters: DashboardFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
    if (filters.division_id) params.set("division_id", filters.division_id);
    const qs = params.toString();
    return request<{ data: ExecutiveDashboardData }>(
      `/dashboard/executive${qs ? `?${qs}` : ""}`,
    );
  },
};

export const auditLogsApi = {
  list: (filters: AuditLogFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.page) params.set("page", String(filters.page));
    if (filters.limit) params.set("limit", String(filters.limit));
    if (filters.action) params.set("action", filters.action);
    if (filters.entity_type) params.set("entity_type", filters.entity_type);
    if (filters.user_id) params.set("user_id", filters.user_id);
    if (filters.start_date) params.set("start_date", filters.start_date);
    if (filters.end_date) params.set("end_date", filters.end_date);
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    const qs = params.toString();
    return request<{
      data: AuditLogEntry[];
      meta: AuditLogListMeta;
      filters: AuditLogFilterOptions;
    }>(`/audit-logs${qs ? `?${qs}` : ""}`);
  },
};
