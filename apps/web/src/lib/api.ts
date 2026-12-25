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
  username?: string | null;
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

export type ReportType =
  | "programs"
  | "budgets"
  | "realizations"
  | "evaluations"
  | "annual_summary";

export type ReportExportFormat = "xlsx" | "pdf";
export type ReportFormat = "json" | ReportExportFormat;

export interface ReportQueryFilters {
  work_year_id?: string;
  division_id?: string;
  program_id?: string;
  status?: string;
  start_date?: string;
  end_date?: string;
  evaluation_status?: EvaluationStatus | "";
  include_archived?: boolean;
}

export interface AppliedReportFilters {
  work_year_id: string;
  work_year_label: string;
  division_id: string;
  division_name: string;
  program_id: string;
  program_label: string;
  status: string;
  start_date: string;
  end_date: string;
  evaluation_status: string;
  include_archived: boolean;
}

export interface ReportEnvelope<TSummary, TItems> {
  report_type: ReportType;
  title: string;
  generated_at: string;
  generated_by: string;
  filters: AppliedReportFilters;
  summary: TSummary;
  items: TItems;
}

export interface ProgramReportSummary {
  total_programs: number;
  active_programs: number;
  completed_programs: number;
  archived_programs: number;
  total_budget: number;
  total_spent: number;
  total_remaining: number;
  utilization_percent: number;
  avg_progress_percent: number;
}

export interface ProgramReportItem {
  program_id: string;
  code: string;
  name: string;
  work_year: number;
  division_id: string;
  division_name: string;
  supporting_divisions: string[];
  pic_name: string;
  start_date: string;
  end_date: string;
  status: ProgramStatus;
  status_label: string;
  progress_percent: number;
  is_archived: boolean;
  evaluation_status: EvaluationStatus;
  total_budget: number;
  total_spent: number;
  total_remaining: number;
  utilization_percent: number;
}

export interface BudgetReportSummary {
  total_programs: number;
  total_budget_items: number;
  total_budget: number;
  total_spent: number;
  total_remaining: number;
  utilization_percent: number;
  total_revisions: number;
  approved_revisions: number;
  pending_revisions: number;
  rejected_revisions: number;
  total_approved_delta: number;
}

export interface BudgetProgramRow {
  program_id: string;
  program_code: string;
  program_name: string;
  work_year: number;
  division_name: string;
  status: ProgramStatus;
  status_label: string;
  is_archived: boolean;
  budget_item_count: number;
  revision_count: number;
  approved_revision_count: number;
  pending_revision_count: number;
  total_budget: number;
  total_spent: number;
  total_remaining: number;
  utilization_percent: number;
  is_over_budget: boolean;
}

export interface BudgetComponentRow {
  budget_item_id: string;
  program_id: string;
  program_code: string;
  program_name: string;
  division_name: string;
  item_name: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  budget_amount: number;
  spent_amount: number;
  remaining_amount: number;
  utilization_percent: number;
}

export interface BudgetRevisionRow {
  revision_id: string;
  program_id: string;
  program_code: string;
  program_name: string;
  division_name: string;
  revision_number: number;
  reason: string;
  previous_total: number;
  proposed_total: number;
  delta: number;
  status: BudgetRevisionStatus;
  status_label: string;
  requester_name: string;
  requested_at: string;
}

export interface BudgetReportData {
  programs: BudgetProgramRow[];
  components: BudgetComponentRow[];
  revisions: BudgetRevisionRow[];
}

export interface RealizationReportSummary {
  total_transactions: number;
  total_programs: number;
  total_spent: number;
  total_program_budget: number;
  total_program_remaining: number;
  utilization_percent: number;
}

export interface RealizationTransactionRow {
  transaction_id: string;
  transaction_date: string;
  program_id: string;
  program_code: string;
  program_name: string;
  work_year: number;
  division_name: string;
  budget_item_id: string;
  budget_item_name: string;
  description: string;
  amount: number;
  receipt_url: string | null;
  recorder_name: string;
  created_at: string;
}

export interface EvaluationReportSummary {
  total_programs: number;
  completed_evaluations: number;
  in_progress_evaluations: number;
  not_evaluated_count: number;
  completion_rate_percent: number;
  total_budget: number;
  total_realization: number;
}

export interface EvaluationReportRow {
  evaluation_id: string | null;
  program_id: string;
  program_code: string;
  program_name: string;
  work_year: number;
  division_name: string;
  pic_name: string;
  program_status: ProgramStatus;
  program_status_label: string;
  evaluation_status: EvaluationStatus;
  evaluation_status_label: string;
  execution_result: string;
  achieved_targets: string;
  unachieved_targets: string;
  obstacles: string;
  improvement_suggestions: string;
  total_budget: number;
  total_realization: number;
  remaining_budget: number;
  utilization_percent: number;
  evaluator_name: string;
  evaluated_at: string | null;
}

export interface AnnualSummaryKPIs {
  total_programs: number;
  draft_programs: number;
  submitted_programs: number;
  revision_programs: number;
  approved_programs: number;
  in_progress_programs: number;
  completed_programs: number;
  rejected_programs: number;
  archived_programs: number;
  evaluated_programs: number;
  pending_evaluation_programs: number;
  total_revisions: number;
  approved_revisions: number;
  pending_revisions: number;
  total_budget: number;
  total_spent: number;
  total_remaining: number;
  utilization_percent: number;
  avg_progress_percent: number;
}

export interface StatusBreakdownRow {
  status: ProgramStatus;
  status_label: string;
  count: number;
  total_budget: number;
  total_spent: number;
}

export interface DivisionRecapRow {
  division_id: string;
  division_name: string;
  program_count: number;
  active_count: number;
  completed_count: number;
  evaluated_count: number;
  total_budget: number;
  total_spent: number;
  total_remaining: number;
  utilization_percent: number;
  avg_progress_percent: number;
}

export interface AnnualSummaryData {
  status_breakdown: StatusBreakdownRow[];
  division_recap: DivisionRecapRow[];
}

export class ApiError extends Error {
  status: number;
  retryAfterSeconds?: number;

  constructor(message: string, status: number, retryAfterSeconds?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function clearStoredAuthTokens(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem("access_token");
    window.sessionStorage.removeItem("access_token");
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers({
    "Content-Type": "application/json",
  });

  const bearerToken = getStoredBearerToken();
  if (bearerToken) {
    headers.set("Authorization", `Bearer ${bearerToken}`);
  }

  if (options.headers) {
    const customHeaders = new Headers(options.headers);
    customHeaders.forEach((value, key) => {
      headers.set(key, value);
    });
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    retry_after_seconds?: number;
  };

  if (!res.ok) {
    let retryAfterSeconds: number | undefined;
    if (
      typeof data.retry_after_seconds === "number" &&
      data.retry_after_seconds > 0
    ) {
      retryAfterSeconds = Math.ceil(data.retry_after_seconds);
    } else {
      const retryHeader = res.headers.get("Retry-After");
      if (retryHeader) {
        const parsed = Number.parseInt(retryHeader, 10);
        if (!Number.isNaN(parsed) && parsed > 0) {
          retryAfterSeconds = parsed;
        }
      }
    }

    const fallbackMessage =
      res.status === 429
        ? "Terlalu banyak percobaan. Silakan tunggu sebentar sebelum mencoba lagi."
        : "Terjadi kesalahan pada server";

    throw new ApiError(
      data.error || fallbackMessage,
      res.status,
      retryAfterSeconds,
    );
  }

  return data as T;
}

export const authApi = {
  login: (payload: {
    identifier: string;
    password: string;
    remember_me?: boolean;
  }) =>
    request<{ message: string; user: AuthUser }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  me: () => request<{ user: AuthUser }>("/auth/me"),

  changePassword: (payload: {
    current_password: string;
    new_password: string;
    confirm_password: string;
  }) =>
    request<{ message: string }>("/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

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
    username?: string | null;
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
      username?: string | null;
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

const REPORT_ENDPOINT_MAP: Record<ReportType, string> = {
  programs: "/reports/programs",
  budgets: "/reports/budgets",
  realizations: "/reports/realizations",
  evaluations: "/reports/evaluations",
  annual_summary: "/reports/annual-summary",
};

const REPORT_FALLBACK_SLUG_MAP: Record<ReportType, string> = {
  programs: "laporan-program",
  budgets: "laporan-anggaran",
  realizations: "laporan-realisasi",
  evaluations: "laporan-evaluasi",
  annual_summary: "ringkasan-tahunan",
};

const REPORT_ACCEPT_HEADER_MAP: Record<ReportExportFormat, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
};

function getStoredBearerToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const token =
      window.localStorage.getItem("access_token") ||
      window.sessionStorage.getItem("access_token");
    return token?.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

export function extractFilenameFromDisposition(
  disposition: string | null,
  fallbackFilename: string,
): string {
  if (!disposition) return fallbackFilename;

  const sanitize = (raw: string) =>
    raw
      .trim()
      .replace(/^["']|["']$/g, "")
      .replace(/[/\\?%*:|"<>]/g, "_")
      .trim();

  const utf8Match = disposition.match(/filename\*\s*=\s*UTF-8''([^;\n]+)/i);
  if (utf8Match?.[1]) {
    try {
      const decoded = sanitize(decodeURIComponent(utf8Match[1]));
      if (decoded) return decoded;
    } catch {
      const cleaned = sanitize(utf8Match[1]);
      if (cleaned) return cleaned;
    }
  }

  const quotedMatch = disposition.match(/filename\s*=\s*"([^"]+)"/i);
  if (quotedMatch?.[1]) {
    const cleaned = sanitize(quotedMatch[1]);
    if (cleaned) return cleaned;
  }

  const plainMatch = disposition.match(/filename\s*=\s*([^;\n]+)/i);
  if (plainMatch?.[1]) {
    const cleaned = sanitize(plainMatch[1]);
    if (cleaned) return cleaned;
  }

  return fallbackFilename;
}

export function buildReportQueryString(
  filters: ReportQueryFilters = {},
  format: ReportFormat = "json",
): string {
  const params = new URLSearchParams();
  params.set("format", format);

  if (filters.work_year_id) params.set("work_year_id", filters.work_year_id);
  if (filters.division_id) params.set("division_id", filters.division_id);
  if (filters.program_id) params.set("program_id", filters.program_id);
  if (filters.status) params.set("status", filters.status);
  if (filters.start_date) params.set("start_date", filters.start_date);
  if (filters.end_date) params.set("end_date", filters.end_date);
  if (filters.evaluation_status) {
    params.set("evaluation_status", filters.evaluation_status);
  }
  if (filters.include_archived) {
    params.set("include_archived", "true");
  }

  return params.toString();
}

async function parseDownloadErrorMessage(res: Response): Promise<string> {
  try {
    const contentType = res.headers.get("Content-Type") ?? "";
    if (contentType.includes("application/json")) {
      const data = (await res.json()) as { error?: string; message?: string };
      if (data.error?.trim()) return data.error.trim();
      if (data.message?.trim()) return data.message.trim();
    } else {
      const text = await res.text();
      if (text.trim().startsWith("{")) {
        const parsed = JSON.parse(text) as { error?: string; message?: string };
        if (parsed.error?.trim()) return parsed.error.trim();
        if (parsed.message?.trim()) return parsed.message.trim();
      }
    }
  } catch {
    // Fallback ke pesan status HTTP di bawah
  }

  switch (res.status) {
    case 400:
      return "Parameter filter laporan tidak valid. Periksa kembali filter yang dipilih.";
    case 401:
      return "Sesi Anda telah berakhir. Silakan login kembali untuk mengunduh laporan.";
    case 403:
      return "Anda tidak memiliki hak akses untuk mengunduh laporan ini.";
    case 404:
      return "Data referensi laporan tidak ditemukan.";
    default:
      if (res.status >= 500) {
        return "Terjadi gangguan pada server saat menghasilkan file laporan. Silakan coba lagi.";
      }
      return "Gagal mengunduh file laporan. Silakan coba beberapa saat lagi.";
  }
}

export async function downloadBinaryFile(
  path: string,
  fallbackFilename: string,
  options: { accept?: string; accessToken?: string } = {},
): Promise<{ filename: string }> {
  const headers: Record<string, string> = {
    Accept: options.accept
      ? `${options.accept}, application/json`
      : "*/*",
  };

  const token = options.accessToken?.trim() || getStoredBearerToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "GET",
      credentials: "include",
      headers,
    });
  } catch {
    throw new Error(
      "Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda lalu coba lagi.",
    );
  }

  if (!res.ok) {
    throw new Error(await parseDownloadErrorMessage(res));
  }

  const blob = await res.blob();
  if (blob.size === 0) {
    throw new Error("File laporan yang diterima dari server kosong.");
  }

  const filename = extractFilenameFromDisposition(
    res.headers.get("Content-Disposition"),
    fallbackFilename,
  );

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    const objectUrl = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    link.rel = "noopener noreferrer";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => {
      window.URL.revokeObjectURL(objectUrl);
    }, 1500);
  }

  return { filename };
}

function buildFallbackReportFilename(
  reportType: ReportType,
  format: ReportExportFormat,
): string {
  const slug = REPORT_FALLBACK_SLUG_MAP[reportType];
  const today = new Date().toISOString().slice(0, 10);
  return `progshol-${slug}-${today}.${format}`;
}

export const reportsApi = {
  getPrograms: (filters: ReportQueryFilters = {}) => {
    const qs = buildReportQueryString(filters, "json");
    return request<{
      data: ReportEnvelope<ProgramReportSummary, ProgramReportItem[]>;
    }>(`${REPORT_ENDPOINT_MAP.programs}?${qs}`);
  },

  getBudgets: (filters: ReportQueryFilters = {}) => {
    const qs = buildReportQueryString(filters, "json");
    return request<{
      data: ReportEnvelope<BudgetReportSummary, BudgetReportData>;
    }>(`${REPORT_ENDPOINT_MAP.budgets}?${qs}`);
  },

  getRealizations: (filters: ReportQueryFilters = {}) => {
    const qs = buildReportQueryString(filters, "json");
    return request<{
      data: ReportEnvelope<RealizationReportSummary, RealizationTransactionRow[]>;
    }>(`${REPORT_ENDPOINT_MAP.realizations}?${qs}`);
  },

  getEvaluations: (filters: ReportQueryFilters = {}) => {
    const qs = buildReportQueryString(filters, "json");
    return request<{
      data: ReportEnvelope<EvaluationReportSummary, EvaluationReportRow[]>;
    }>(`${REPORT_ENDPOINT_MAP.evaluations}?${qs}`);
  },

  getAnnualSummary: (filters: ReportQueryFilters = {}) => {
    const qs = buildReportQueryString(filters, "json");
    return request<{
      data: ReportEnvelope<AnnualSummaryKPIs, AnnualSummaryData>;
    }>(`${REPORT_ENDPOINT_MAP.annual_summary}?${qs}`);
  },

  exportReport: (
    reportType: ReportType,
    format: ReportExportFormat,
    filters: ReportQueryFilters = {},
  ) => {
    const qs = buildReportQueryString(filters, format);
    const endpoint = REPORT_ENDPOINT_MAP[reportType];
    const fallbackFilename = buildFallbackReportFilename(reportType, format);
    return downloadBinaryFile(`${endpoint}?${qs}`, fallbackFilename, {
      accept: REPORT_ACCEPT_HEADER_MAP[format],
    });
  },
};
