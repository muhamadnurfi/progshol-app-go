package dashboard

import (
	"errors"
	"math"
	"net/http"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/middleware"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	jwtpkg "github.com/muhamadnurfi/progshol-app/api/internal/pkg/jwt"
	"gorm.io/gorm"
)

var (
	uuidRegex = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)
	wibZone   = time.FixedZone("WIB", 7*3600)
)

type Handler struct {
	db *gorm.DB
}

func NewHandler(db *gorm.DB) *Handler {
	return &Handler{db: db}
}

type ExecutiveKPIs struct {
	TotalPrograms          int     `json:"total_programs"`
	ActivePrograms         int     `json:"active_programs"`
	CompletedPrograms      int     `json:"completed_programs"`
	PendingApprovalCount   int     `json:"pending_approval_count"`
	RevisionNeededCount    int     `json:"revision_needed_count"`
	PendingRevisionCount   int     `json:"pending_revision_count"`
	PendingEvaluationCount int     `json:"pending_evaluation_count"`
	EvaluatedCount         int     `json:"evaluated_count"`
	TotalBudget            int64   `json:"total_budget"`
	TotalSpent             int64   `json:"total_spent"`
	TotalRemaining         int64   `json:"total_remaining"`
	UtilizationPercent     float64 `json:"utilization_percent"`
	AvgProgressPercent     float64 `json:"avg_progress_percent"`
}

type StatusCountItem struct {
	Status string `json:"status"`
	Count  int    `json:"count"`
}

type DivisionSummaryItem struct {
	DivisionID         string  `json:"division_id"`
	DivisionName       string  `json:"division_name"`
	ProgramCount       int     `json:"program_count"`
	ActiveCount        int     `json:"active_count"`
	CompletedCount     int     `json:"completed_count"`
	TotalBudget        int64   `json:"total_budget"`
	TotalSpent         int64   `json:"total_spent"`
	TotalRemaining     int64   `json:"total_remaining"`
	UtilizationPercent float64 `json:"utilization_percent"`
	AvgProgressPercent float64 `json:"avg_progress_percent"`
}

type PriorityQueueItem struct {
	Type         string    `json:"type"` // program_approval | budget_revision | program_evaluation | program_revision
	EntityID     string    `json:"entity_id"`
	ProgramID    string    `json:"program_id"`
	ProgramCode  string    `json:"program_code"`
	ProgramName  string    `json:"program_name"`
	DivisionName string    `json:"division_name"`
	StatusLabel  string    `json:"status_label"`
	Amount       int64     `json:"amount"`
	UpdatedAt    time.Time `json:"updated_at"`
}

type programSpendRow struct {
	ProgramID  string `gorm:"column:program_id"`
	TotalSpent int64  `gorm:"column:total_spent"`
}

type programEvalRow struct {
	ProgramID string `gorm:"column:program_id"`
	Status    string `gorm:"column:status"`
}

type pendingRevRow struct {
	ID           string    `gorm:"column:id"`
	ProgramID    string    `gorm:"column:program_id"`
	ProgramCode  string    `gorm:"column:program_code"`
	ProgramName  string    `gorm:"column:program_name"`
	DivisionName string    `gorm:"column:division_name"`
	CreatedAt    time.Time `gorm:"column:created_at"`
}

func isValidUUID(id string) bool {
	return uuidRegex.MatchString(strings.TrimSpace(id))
}

func (h *Handler) getCurrentUser(c *gin.Context) (*models.User, error) {
	claims, ok := c.MustGet(middleware.AuthUserKey).(*jwtpkg.Claims)
	if !ok || claims.UserID == "" {
		return nil, errors.New("sesi tidak valid")
	}

	var user models.User
	if err := h.db.Preload("Role").Preload("Division").First(&user, "id = ? AND is_active = ?", claims.UserID, true).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

func calcPercent(numerator, denominator int64) float64 {
	if denominator <= 0 {
		return 0
	}
	return math.Round((float64(numerator)/float64(denominator))*10000) / 100
}

func sumProgramBudget(budgets []models.ProgramBudget) int64 {
	var total int64
	for _, b := range budgets {
		total += b.TotalAmount
	}
	return total
}

// GetExecutiveSummary menyajikan KPI, distribusi status, ringkasan per divisi, antrean prioritas, dan aktivitas terbaru
func (h *Handler) GetExecutiveSummary(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	// Default ke Tahun Amal Solih aktif jika work_year_id tidak dikirim (kirim work_year_id=all untuk lintas tahun)
	workYearParam := strings.TrimSpace(c.Query("work_year_id"))
	var selectedWorkYear *models.WorkYear
	if workYearParam != "" && workYearParam != "all" {
		if !isValidUUID(workYearParam) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter work_year_id tidak valid"})
			return
		}
		var wy models.WorkYear
		if err := h.db.First(&wy, "id = ?", workYearParam).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				c.JSON(http.StatusNotFound, gin.H{"error": "Tahun Amal Solih tidak ditemukan"})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat Tahun Amal Solih"})
			return
		}
		selectedWorkYear = &wy
	} else if workYearParam == "" {
		var activeWY models.WorkYear
		if err := h.db.Where("is_active = ?", true).Order("year DESC").First(&activeWY).Error; err == nil {
			selectedWorkYear = &activeWY
		}
	}

	query := h.db.
		Preload("WorkYear").
		Preload("Division").
		Preload("PIC").
		Preload("Budgets").
		Where("is_archived = ?", false)

	if selectedWorkYear != nil {
		query = query.Where("work_year_id = ?", selectedWorkYear.ID)
	}

	if user.Role.Code == "divisi" {
		if user.DivisionID == nil {
			c.JSON(http.StatusOK, emptyDashboardResponse(selectedWorkYear))
			return
		}
		query = query.Where(
			"division_id = ? OR id IN (SELECT program_id FROM program_supporting_divisions WHERE division_id = ?)",
			*user.DivisionID, *user.DivisionID,
		)
	} else if divisionID := strings.TrimSpace(c.Query("division_id")); divisionID != "" {
		if !isValidUUID(divisionID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter division_id tidak valid"})
			return
		}
		query = query.Where("division_id = ?", divisionID)
	}

	var programs []models.Program
	if err := query.Order("updated_at DESC").Find(&programs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat data Dashboard Eksekutif"})
		return
	}

	if len(programs) == 0 {
		resp := emptyDashboardResponse(selectedWorkYear)
		if user.Role.Code == "admin" {
			setDashboardRecentActivities(resp, h.fetchRecentActivities(8))
		}
		c.JSON(http.StatusOK, resp)
		return
	}

	programIDs := make([]string, 0, len(programs))
	for _, p := range programs {
		programIDs = append(programIDs, p.ID)
	}

	// Batch 1: Total pengeluaran aktual per program
	var spendRows []programSpendRow
	if err := h.db.Table("budget_transactions").
		Select("program_id, COALESCE(SUM(amount), 0) AS total_spent").
		Where("program_id IN ?", programIDs).
		Group("program_id").
		Scan(&spendRows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat agregasi realisasi anggaran"})
		return
	}
	spendMap := make(map[string]int64, len(spendRows))
	for _, row := range spendRows {
		spendMap[row.ProgramID] = row.TotalSpent
	}

	// Batch 2: Status evaluasi akhir per program
	var evalRows []programEvalRow
	if err := h.db.Table("program_evaluations").
		Select("program_id, status").
		Where("program_id IN ?", programIDs).
		Scan(&evalRows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat status evaluasi akhir"})
		return
	}
	evalMap := make(map[string]string, len(evalRows))
	for _, row := range evalRows {
		evalMap[row.ProgramID] = row.Status
	}

	// Batch 3: Revisi anggaran berstatus pending
	var pendingRevs []pendingRevRow
	if err := h.db.Table("budget_revisions").
		Select("budget_revisions.id, budget_revisions.program_id, programs.code AS program_code, programs.name AS program_name, divisions.name AS division_name, budget_revisions.created_at").
		Joins("JOIN programs ON programs.id = budget_revisions.program_id").
		Joins("JOIN divisions ON divisions.id = programs.division_id").
		Where("budget_revisions.program_id IN ? AND budget_revisions.status = ?", programIDs, "pending").
		Order("budget_revisions.created_at DESC").
		Scan(&pendingRevs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat antrean revisi anggaran"})
		return
	}

	statusOrder := []string{"draft", "submitted", "revision", "approved", "in_progress", "completed", "rejected"}
	statusCounts := make(map[string]int, len(statusOrder))

	type divAccum struct {
		item            DivisionSummaryItem
		execCount       int
		execProgressSum int
	}
	divMap := make(map[string]*divAccum)

	var kpis ExecutiveKPIs
	kpis.TotalPrograms = len(programs)
	kpis.PendingRevisionCount = len(pendingRevs)

	execProgramCount := 0
	execProgressSum := 0
	priorityQueue := make([]PriorityQueueItem, 0, 12)

	for _, p := range programs {
		statusCounts[p.Status]++
		progBudget := sumProgramBudget(p.Budgets)
		progSpent := spendMap[p.ID]

		// Hanya program yang tidak ditolak/draft dihitung dalam total pagu eksekutif (atau semua non-rejected)
		if p.Status != "rejected" {
			kpis.TotalBudget += progBudget
		}
		kpis.TotalSpent += progSpent

		acc, exists := divMap[p.DivisionID]
		if !exists {
			acc = &divAccum{
				item: DivisionSummaryItem{
					DivisionID:   p.DivisionID,
					DivisionName: p.Division.Name,
				},
			}
			divMap[p.DivisionID] = acc
		}
		acc.item.ProgramCount++
		if p.Status != "rejected" {
			acc.item.TotalBudget += progBudget
		}
		acc.item.TotalSpent += progSpent

		switch p.Status {
		case "submitted":
			kpis.PendingApprovalCount++
			if user.Role.Code != "divisi" && p.CreatedBy != user.ID {
				priorityQueue = append(priorityQueue, PriorityQueueItem{
					Type:         "program_approval",
					EntityID:     p.ID,
					ProgramID:    p.ID,
					ProgramCode:  p.Code,
					ProgramName:  p.Name,
					DivisionName: p.Division.Name,
					StatusLabel:  "Menunggu Persetujuan Keimaman",
					Amount:       progBudget,
					UpdatedAt:    p.UpdatedAt,
				})
			}
		case "revision":
			kpis.RevisionNeededCount++
			if user.Role.Code == "divisi" || user.Role.Code == "admin" || (user.Role.Code == "keimaman" && p.CreatedBy == user.ID) {
				priorityQueue = append(priorityQueue, PriorityQueueItem{
					Type:         "program_revision",
					EntityID:     p.ID,
					ProgramID:    p.ID,
					ProgramCode:  p.Code,
					ProgramName:  p.Name,
					DivisionName: p.Division.Name,
					StatusLabel:  "Perlu Perbaikan Usulan",
					Amount:       progBudget,
					UpdatedAt:    p.UpdatedAt,
				})
			}
		case "approved", "in_progress":
			kpis.ActivePrograms++
			acc.item.ActiveCount++
			execProgramCount++
			execProgressSum += int(p.ProgressPercent)
			acc.execCount++
			acc.execProgressSum += int(p.ProgressPercent)
		case "completed":
			kpis.CompletedPrograms++
			acc.item.CompletedCount++
			execProgramCount++
			execProgressSum += int(p.ProgressPercent)
			acc.execCount++
			acc.execProgressSum += int(p.ProgressPercent)

			if evalMap[p.ID] == "completed" {
				kpis.EvaluatedCount++
			} else {
				kpis.PendingEvaluationCount++
				if user.Role.Code == "keimaman" || user.Role.Code == "admin" || (user.Role.Code == "divisi" && user.DivisionID != nil && p.DivisionID == *user.DivisionID) {
					priorityQueue = append(priorityQueue, PriorityQueueItem{
						Type:         "program_evaluation",
						EntityID:     p.ID,
						ProgramID:    p.ID,
						ProgramCode:  p.Code,
						ProgramName:  p.Name,
						DivisionName: p.Division.Name,
						StatusLabel:  "Menunggu Evaluasi Akhir",
						Amount:       progSpent,
						UpdatedAt:    p.UpdatedAt,
					})
				}
			}
		}
	}

	for _, rev := range pendingRevs {
		priorityQueue = append(priorityQueue, PriorityQueueItem{
			Type:         "budget_revision",
			EntityID:     rev.ID,
			ProgramID:    rev.ProgramID,
			ProgramCode:  rev.ProgramCode,
			ProgramName:  rev.ProgramName,
			DivisionName: rev.DivisionName,
			StatusLabel:  "Revisi Anggaran Pending",
			Amount:       0,
			UpdatedAt:    rev.CreatedAt,
		})
	}

	sort.Slice(priorityQueue, func(i, j int) bool {
		return priorityQueue[i].UpdatedAt.After(priorityQueue[j].UpdatedAt)
	})
	if len(priorityQueue) > 10 {
		priorityQueue = priorityQueue[:10]
	}

	kpis.TotalRemaining = kpis.TotalBudget - kpis.TotalSpent
	kpis.UtilizationPercent = calcPercent(kpis.TotalSpent, kpis.TotalBudget)
	if execProgramCount > 0 {
		kpis.AvgProgressPercent = math.Round((float64(execProgressSum)/float64(execProgramCount))*100) / 100
	}

	statusDist := make([]StatusCountItem, 0, len(statusOrder))
	for _, st := range statusOrder {
		statusDist = append(statusDist, StatusCountItem{
			Status: st,
			Count:  statusCounts[st],
		})
	}

	divSummaries := make([]DivisionSummaryItem, 0, len(divMap))
	for _, acc := range divMap {
		item := acc.item
		item.TotalRemaining = item.TotalBudget - item.TotalSpent
		item.UtilizationPercent = calcPercent(item.TotalSpent, item.TotalBudget)
		if acc.execCount > 0 {
			item.AvgProgressPercent = math.Round((float64(acc.execProgressSum)/float64(acc.execCount))*100) / 100
		}
		divSummaries = append(divSummaries, item)
	}
	sort.Slice(divSummaries, func(i, j int) bool {
		if divSummaries[i].TotalBudget == divSummaries[j].TotalBudget {
			return divSummaries[i].DivisionName < divSummaries[j].DivisionName
		}
		return divSummaries[i].TotalBudget > divSummaries[j].TotalBudget
	})

	recentActivities := []AuditLogResponse{}
	if user.Role.Code == "admin" {
		recentActivities = h.fetchRecentActivities(8)
	}

	c.JSON(http.StatusOK, gin.H{
		"data": gin.H{
			"selected_work_year":  selectedWorkYear,
			"kpis":                kpis,
			"status_distribution": statusDist,
			"division_summaries":  divSummaries,
			"priority_queue":      priorityQueue,
			"recent_activities":   recentActivities,
		},
	})
}

func (h *Handler) fetchRecentActivities(limit int) []AuditLogResponse {
	var logs []models.AuditLog
	h.db.
		Preload("User").
		Preload("User.Role").
		Order("created_at DESC").
		Limit(limit).
		Find(&logs)
	return toAuditLogResponses(logs)
}

func setDashboardRecentActivities(resp gin.H, activities []AuditLogResponse) {
	if data, ok := resp["data"].(gin.H); ok {
		data["recent_activities"] = activities
	}
}

func emptyDashboardResponse(wy *models.WorkYear) gin.H {
	return gin.H{
		"data": gin.H{
			"selected_work_year": wy,
			"kpis":               ExecutiveKPIs{},
			"status_distribution": []StatusCountItem{
				{Status: "draft", Count: 0},
				{Status: "submitted", Count: 0},
				{Status: "revision", Count: 0},
				{Status: "approved", Count: 0},
				{Status: "in_progress", Count: 0},
				{Status: "completed", Count: 0},
				{Status: "rejected", Count: 0},
			},
			"division_summaries": []DivisionSummaryItem{},
			"priority_queue":     []PriorityQueueItem{},
			"recent_activities":  []AuditLogResponse{},
		},
	}
}
