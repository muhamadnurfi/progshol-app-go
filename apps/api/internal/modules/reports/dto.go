package reports

import "time"

type AppliedFilters struct {
	WorkYearID       string `json:"work_year_id"`
	WorkYearLabel    string `json:"work_year_label"`
	DivisionID       string `json:"division_id"`
	DivisionName     string `json:"division_name"`
	ProgramID        string `json:"program_id"`
	ProgramLabel     string `json:"program_label"`
	Status           string `json:"status"`
	StartDate        string `json:"start_date"`
	EndDate          string `json:"end_date"`
	EvaluationStatus string `json:"evaluation_status"`
	IncludeArchived  bool   `json:"include_archived"`
}

type ReportEnvelope struct {
	ReportType  string         `json:"report_type"`
	Title       string         `json:"title"`
	GeneratedAt time.Time      `json:"generated_at"`
	GeneratedBy string         `json:"generated_by"`
	Filters     AppliedFilters `json:"filters"`
	Summary     any            `json:"summary"`
	Items       any            `json:"items"`
}

// === 1. Laporan Program Amal Solih ===

type ProgramReportSummary struct {
	TotalPrograms      int     `json:"total_programs"`
	ActivePrograms     int     `json:"active_programs"`
	CompletedPrograms  int     `json:"completed_programs"`
	ArchivedPrograms   int     `json:"archived_programs"`
	TotalBudget        int64   `json:"total_budget"`
	TotalSpent         int64   `json:"total_spent"`
	TotalRemaining     int64   `json:"total_remaining"`
	UtilizationPercent float64 `json:"utilization_percent"`
	AvgProgressPercent float64 `json:"avg_progress_percent"`
}

type ProgramReportItem struct {
	ProgramID           string   `json:"program_id"`
	Code                string   `json:"code"`
	Name                string   `json:"name"`
	WorkYear            int16    `json:"work_year"`
	DivisionID          string   `json:"division_id"`
	DivisionName        string   `json:"division_name"`
	SupportingDivisions []string `json:"supporting_divisions"`
	PICName             string   `json:"pic_name"`
	StartDate           string   `json:"start_date"`
	EndDate             string   `json:"end_date"`
	Status              string   `json:"status"`
	StatusLabel         string   `json:"status_label"`
	ProgressPercent     int16    `json:"progress_percent"`
	IsArchived          bool     `json:"is_archived"`
	EvaluationStatus    string   `json:"evaluation_status"`
	TotalBudget         int64    `json:"total_budget"`
	TotalSpent          int64    `json:"total_spent"`
	TotalRemaining      int64    `json:"total_remaining"`
	UtilizationPercent  float64  `json:"utilization_percent"`
}

// === 2. Laporan Anggaran ===

type BudgetReportSummary struct {
	TotalPrograms      int     `json:"total_programs"`
	TotalBudgetItems   int     `json:"total_budget_items"`
	TotalBudget        int64   `json:"total_budget"`
	TotalSpent         int64   `json:"total_spent"`
	TotalRemaining     int64   `json:"total_remaining"`
	UtilizationPercent float64 `json:"utilization_percent"`
	TotalRevisions     int     `json:"total_revisions"`
	ApprovedRevisions  int     `json:"approved_revisions"`
	PendingRevisions   int     `json:"pending_revisions"`
	RejectedRevisions  int     `json:"rejected_revisions"`
	TotalApprovedDelta int64   `json:"total_approved_delta"`
}

type BudgetProgramRow struct {
	ProgramID             string  `json:"program_id"`
	ProgramCode           string  `json:"program_code"`
	ProgramName           string  `json:"program_name"`
	WorkYear              int16   `json:"work_year"`
	DivisionName          string  `json:"division_name"`
	Status                string  `json:"status"`
	StatusLabel           string  `json:"status_label"`
	IsArchived            bool    `json:"is_archived"`
	BudgetItemCount       int     `json:"budget_item_count"`
	RevisionCount         int     `json:"revision_count"`
	ApprovedRevisionCount int     `json:"approved_revision_count"`
	PendingRevisionCount  int     `json:"pending_revision_count"`
	TotalBudget           int64   `json:"total_budget"`
	TotalSpent            int64   `json:"total_spent"`
	TotalRemaining        int64   `json:"total_remaining"`
	UtilizationPercent    float64 `json:"utilization_percent"`
	IsOverBudget          bool    `json:"is_over_budget"`
}

type BudgetComponentRow struct {
	BudgetItemID       string  `json:"budget_item_id"`
	ProgramID          string  `json:"program_id"`
	ProgramCode        string  `json:"program_code"`
	ProgramName        string  `json:"program_name"`
	DivisionName       string  `json:"division_name"`
	ItemName           string  `json:"item_name"`
	Description        string  `json:"description"`
	Quantity           int     `json:"quantity"`
	Unit               string  `json:"unit"`
	UnitPrice          int64   `json:"unit_price"`
	BudgetAmount       int64   `json:"budget_amount"`
	SpentAmount        int64   `json:"spent_amount"`
	RemainingAmount    int64   `json:"remaining_amount"`
	UtilizationPercent float64 `json:"utilization_percent"`
}

type BudgetRevisionRow struct {
	RevisionID     string    `json:"revision_id"`
	ProgramID      string    `json:"program_id"`
	ProgramCode    string    `json:"program_code"`
	ProgramName    string    `json:"program_name"`
	DivisionName   string    `json:"division_name"`
	RevisionNumber int       `json:"revision_number"`
	Reason         string    `json:"reason"`
	PreviousTotal  int64     `json:"previous_total"`
	ProposedTotal  int64     `json:"proposed_total"`
	Delta          int64     `json:"delta"`
	Status         string    `json:"status"`
	StatusLabel    string    `json:"status_label"`
	RequesterName  string    `json:"requester_name"`
	RequestedAt    time.Time `json:"requested_at"`
}

type BudgetReportData struct {
	Programs   []BudgetProgramRow   `json:"programs"`
	Components []BudgetComponentRow `json:"components"`
	Revisions  []BudgetRevisionRow  `json:"revisions"`
}

// === 3. Laporan Realisasi Pengeluaran ===

type RealizationReportSummary struct {
	TotalTransactions     int     `json:"total_transactions"`
	TotalPrograms         int     `json:"total_programs"`
	TotalSpent            int64   `json:"total_spent"`
	TotalProgramBudget    int64   `json:"total_program_budget"`
	TotalProgramRemaining int64   `json:"total_program_remaining"`
	UtilizationPercent    float64 `json:"utilization_percent"`
}

type RealizationTransactionRow struct {
	TransactionID   string    `json:"transaction_id"`
	TransactionDate string    `json:"transaction_date"`
	ProgramID       string    `json:"program_id"`
	ProgramCode     string    `json:"program_code"`
	ProgramName     string    `json:"program_name"`
	WorkYear        int16     `json:"work_year"`
	DivisionName    string    `json:"division_name"`
	BudgetItemID    string    `json:"budget_item_id"`
	BudgetItemName  string    `json:"budget_item_name"`
	Description     string    `json:"description"`
	Amount          int64     `json:"amount"`
	ReceiptURL      *string   `json:"receipt_url"`
	RecorderName    string    `json:"recorder_name"`
	CreatedAt       time.Time `json:"created_at"`
}

// === 4. Laporan Evaluasi Program ===

type EvaluationReportSummary struct {
	TotalPrograms         int     `json:"total_programs"`
	CompletedEvaluations  int     `json:"completed_evaluations"`
	InProgressEvaluations int     `json:"in_progress_evaluations"`
	NotEvaluatedCount     int     `json:"not_evaluated_count"`
	CompletionRatePercent float64 `json:"completion_rate_percent"`
	TotalBudget           int64   `json:"total_budget"`
	TotalRealization      int64   `json:"total_realization"`
}

type EvaluationReportRow struct {
	EvaluationID           *string    `json:"evaluation_id"`
	ProgramID              string     `json:"program_id"`
	ProgramCode            string     `json:"program_code"`
	ProgramName            string     `json:"program_name"`
	WorkYear               int16      `json:"work_year"`
	DivisionName           string     `json:"division_name"`
	PICName                string     `json:"pic_name"`
	ProgramStatus          string     `json:"program_status"`
	ProgramStatusLabel     string     `json:"program_status_label"`
	EvaluationStatus       string     `json:"evaluation_status"`
	EvaluationStatusLabel  string     `json:"evaluation_status_label"`
	ExecutionResult        string     `json:"execution_result"`
	AchievedTargets        string     `json:"achieved_targets"`
	UnachievedTargets      string     `json:"unachieved_targets"`
	Obstacles              string     `json:"obstacles"`
	ImprovementSuggestions string     `json:"improvement_suggestions"`
	TotalBudget            int64      `json:"total_budget"`
	TotalRealization       int64      `json:"total_realization"`
	RemainingBudget        int64      `json:"remaining_budget"`
	UtilizationPercent     float64    `json:"utilization_percent"`
	EvaluatorName          string     `json:"evaluator_name"`
	EvaluatedAt            *time.Time `json:"evaluated_at"`
}

// === 5. Laporan Ringkasan Tahunan ===

type AnnualSummaryKPIs struct {
	TotalPrograms             int     `json:"total_programs"`
	DraftPrograms             int     `json:"draft_programs"`
	SubmittedPrograms         int     `json:"submitted_programs"`
	RevisionPrograms          int     `json:"revision_programs"`
	ApprovedPrograms          int     `json:"approved_programs"`
	InProgressPrograms        int     `json:"in_progress_programs"`
	CompletedPrograms         int     `json:"completed_programs"`
	RejectedPrograms          int     `json:"rejected_programs"`
	ArchivedPrograms          int     `json:"archived_programs"`
	EvaluatedPrograms         int     `json:"evaluated_programs"`
	PendingEvaluationPrograms int     `json:"pending_evaluation_programs"`
	TotalRevisions            int     `json:"total_revisions"`
	ApprovedRevisions         int     `json:"approved_revisions"`
	PendingRevisions          int     `json:"pending_revisions"`
	TotalBudget               int64   `json:"total_budget"`
	TotalSpent                int64   `json:"total_spent"`
	TotalRemaining            int64   `json:"total_remaining"`
	UtilizationPercent        float64 `json:"utilization_percent"`
	AvgProgressPercent        float64 `json:"avg_progress_percent"`
}

type StatusBreakdownRow struct {
	Status      string `json:"status"`
	StatusLabel string `json:"status_label"`
	Count       int    `json:"count"`
	TotalBudget int64  `json:"total_budget"`
	TotalSpent  int64  `json:"total_spent"`
}

type DivisionRecapRow struct {
	DivisionID         string  `json:"division_id"`
	DivisionName       string  `json:"division_name"`
	ProgramCount       int     `json:"program_count"`
	ActiveCount        int     `json:"active_count"`
	CompletedCount     int     `json:"completed_count"`
	EvaluatedCount     int     `json:"evaluated_count"`
	TotalBudget        int64   `json:"total_budget"`
	TotalSpent         int64   `json:"total_spent"`
	TotalRemaining     int64   `json:"total_remaining"`
	UtilizationPercent float64 `json:"utilization_percent"`
	AvgProgressPercent float64 `json:"avg_progress_percent"`
}

type AnnualSummaryData struct {
	StatusBreakdown []StatusBreakdownRow `json:"status_breakdown"`
	DivisionRecap   []DivisionRecapRow   `json:"division_recap"`
}
