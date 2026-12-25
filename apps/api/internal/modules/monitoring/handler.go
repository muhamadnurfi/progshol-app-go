package monitoring

import (
	"errors"
	"math"
	"net/http"
	"net/url"
	"regexp"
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

type MonitoringOverviewItem struct {
	ProgramID                  string     `json:"program_id"`
	ProgramCode                string     `json:"program_code"`
	ProgramName                string     `json:"program_name"`
	ProgramStatus              string     `json:"program_status"`
	ProgressPercent            int16      `json:"progress_percent"`
	WorkYearID                 string     `json:"work_year_id"`
	WorkYear                   int16      `json:"work_year"`
	WorkYearIsActive           bool       `json:"work_year_is_active"`
	DivisionID                 string     `json:"division_id"`
	DivisionName               string     `json:"division_name"`
	PICName                    string     `json:"pic_name"`
	StartDate                  time.Time  `json:"start_date"`
	EndDate                    time.Time  `json:"end_date"`
	ProgressCount              int        `json:"progress_count"`
	LastRecordedAt             *time.Time `json:"last_recorded_at"`
	LastObstacles              *string    `json:"last_obstacles"`
	EvaluationStatus           string     `json:"evaluation_status"`
	HasEvaluation              bool       `json:"has_evaluation"`
	EvaluationTotalRealization int64      `json:"evaluation_total_realization"`
	EvaluatedAt                *time.Time `json:"evaluated_at"`
	TotalBudget                int64      `json:"total_budget"`
	TotalSpent                 int64      `json:"total_spent"`
	UtilizationPercent         float64    `json:"utilization_percent"`
}

type progressCountAgg struct {
	ProgramID  string `gorm:"column:program_id"`
	EntryCount int    `gorm:"column:entry_count"`
}

type latestProgressRow struct {
	ProgramID       string    `gorm:"column:program_id"`
	RecordedAt      time.Time `gorm:"column:recorded_at"`
	ProgressPercent int16     `gorm:"column:progress_percent"`
	Obstacles       *string   `gorm:"column:obstacles"`
}

type evalSummaryRow struct {
	ProgramID        string     `gorm:"column:program_id"`
	Status           string     `gorm:"column:status"`
	TotalRealization int64      `gorm:"column:total_realization"`
	EvaluatedAt      *time.Time `gorm:"column:evaluated_at"`
}

type programSpendAgg struct {
	ProgramID  string `gorm:"column:program_id"`
	TotalSpent int64  `gorm:"column:total_spent"`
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

func canViewProgram(user *models.User, p *models.Program) bool {
	if user.Role.Code != "divisi" {
		return true
	}
	if user.DivisionID == nil {
		return false
	}
	if p.DivisionID == *user.DivisionID {
		return true
	}
	for _, sd := range p.SupportingDivisions {
		if sd.DivisionID == *user.DivisionID {
			return true
		}
	}
	return false
}

func canMutateProgram(user *models.User, p *models.Program) bool {
	if user.Role.Code == "admin" {
		return true
	}
	if user.Role.Code == "divisi" && user.DivisionID != nil && p.DivisionID == *user.DivisionID {
		return true
	}
	return false
}

func canEvaluateProgram(user *models.User, p *models.Program) bool {
	if user.Role.Code == "admin" || user.Role.Code == "keimaman" {
		return true
	}
	if user.Role.Code == "divisi" && user.DivisionID != nil && p.DivisionID == *user.DivisionID {
		return true
	}
	return false
}

func sumBudget(budgets []models.ProgramBudget) int64 {
	var total int64
	for _, b := range budgets {
		total += b.TotalAmount
	}
	return total
}

func normalizeOptionalString(raw string) *string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func validateOptionalURL(raw string) (*string, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil, nil
	}
	parsed, err := url.ParseRequestURI(trimmed)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return nil, errors.New("URL dokumentasi harus diawali http:// atau https:// yang valid")
	}
	return &trimmed, nil
}

func parseOptionalRecordedAt(raw string) (time.Time, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return time.Now(), nil
	}
	if t, err := time.Parse(time.RFC3339Nano, trimmed); err == nil {
		return t, nil
	}
	if t, err := time.Parse(time.RFC3339, trimmed); err == nil {
		return t, nil
	}
	if d, err := time.ParseInLocation("2006-01-02", trimmed, wibZone); err == nil {
		nowWIB := time.Now().In(wibZone)
		if d.Year() == nowWIB.Year() && d.Month() == nowWIB.Month() && d.Day() == nowWIB.Day() {
			return nowWIB, nil
		}
		return time.Date(d.Year(), d.Month(), d.Day(), nowWIB.Hour(), nowWIB.Minute(), nowWIB.Second(), 0, wibZone), nil
	}
	return time.Time{}, errors.New("Format recorded_at harus RFC3339 atau YYYY-MM-DD")
}

func calcUtilizationPercent(spent, budget int64) float64 {
	if budget <= 0 {
		return 0
	}
	pct := (float64(spent) / float64(budget)) * 100
	return math.Round(pct*100) / 100
}

// ListMonitoringOverview menampilkan ringkasan progres, serapan anggaran, dan status evaluasi lintas Program Amal Solih
func (h *Handler) ListMonitoringOverview(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	query := h.db.
		Preload("WorkYear").
		Preload("Division").
		Preload("PIC").
		Preload("Budgets").
		Where("is_archived = ?", false).
		Order("updated_at DESC, created_at DESC")

	if user.Role.Code == "divisi" {
		if user.DivisionID == nil {
			c.JSON(http.StatusOK, gin.H{
				"data": []MonitoringOverviewItem{},
				"meta": gin.H{
					"total_programs":       0,
					"approved_count":       0,
					"in_progress_count":    0,
					"completed_count":      0,
					"evaluated_count":      0,
					"eval_in_progress":     0,
					"pending_eval_count":   0,
					"avg_progress_percent": float64(0),
				},
			})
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

	if status := strings.TrimSpace(c.Query("status")); status != "" {
		query = query.Where("status = ?", status)
	} else {
		query = query.Where("status IN ?", []string{"approved", "in_progress", "completed"})
	}

	if workYearID := strings.TrimSpace(c.Query("work_year_id")); workYearID != "" {
		if !isValidUUID(workYearID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter work_year_id tidak valid"})
			return
		}
		query = query.Where("work_year_id = ?", workYearID)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		query = query.Where("name ILIKE ? OR code ILIKE ?", like, like)
	}

	switch strings.TrimSpace(c.Query("evaluation_status")) {
	case "completed":
		query = query.Where("EXISTS (SELECT 1 FROM program_evaluations pe WHERE pe.program_id = programs.id AND pe.status = 'completed')")
	case "in_progress":
		query = query.Where("EXISTS (SELECT 1 FROM program_evaluations pe WHERE pe.program_id = programs.id AND pe.status = 'in_progress')")
	case "not_evaluated":
		query = query.Where("NOT EXISTS (SELECT 1 FROM program_evaluations pe WHERE pe.program_id = programs.id AND pe.status IN ('in_progress', 'completed'))")
	case "":
		// Opsional fallback query param ?evaluated=true/false
		switch strings.TrimSpace(c.Query("evaluated")) {
		case "true":
			query = query.Where("EXISTS (SELECT 1 FROM program_evaluations pe WHERE pe.program_id = programs.id AND pe.status = 'completed')")
		case "false":
			query = query.Where("NOT EXISTS (SELECT 1 FROM program_evaluations pe WHERE pe.program_id = programs.id AND pe.status = 'completed')")
		}
	default:
		c.JSON(http.StatusBadRequest, gin.H{"error": "Filter evaluation_status harus not_evaluated, in_progress, atau completed"})
		return
	}

	var programs []models.Program
	if err := query.Find(&programs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat ringkasan monitoring Program Amal Solih"})
		return
	}

	items := make([]MonitoringOverviewItem, 0, len(programs))
	if len(programs) == 0 {
		c.JSON(http.StatusOK, gin.H{
			"data": items,
			"meta": gin.H{
				"total_programs":       0,
				"approved_count":       0,
				"in_progress_count":    0,
				"completed_count":      0,
				"evaluated_count":      0,
				"eval_in_progress":     0,
				"pending_eval_count":   0,
				"avg_progress_percent": float64(0),
			},
		})
		return
	}

	programIDs := make([]string, 0, len(programs))
	for _, p := range programs {
		programIDs = append(programIDs, p.ID)
	}

	var countRows []progressCountAgg
	if err := h.db.Table("program_progress").
		Select("program_id, COUNT(*) AS entry_count").
		Where("program_id IN ?", programIDs).
		Group("program_id").
		Scan(&countRows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghitung log progres Program Amal Solih"})
		return
	}
	countMap := make(map[string]int, len(countRows))
	for _, row := range countRows {
		countMap[row.ProgramID] = row.EntryCount
	}

	var latestRows []latestProgressRow
	if err := h.db.Raw(`
		SELECT DISTINCT ON (program_id)
			program_id,
			recorded_at,
			progress_percent,
			obstacles
		FROM program_progress
		WHERE program_id IN ?
		ORDER BY program_id, recorded_at DESC, created_at DESC, id DESC
	`, programIDs).Scan(&latestRows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat progres terakhir Program Amal Solih"})
		return
	}
	latestMap := make(map[string]latestProgressRow, len(latestRows))
	for _, row := range latestRows {
		latestMap[row.ProgramID] = row
	}

	var evalRows []evalSummaryRow
	if err := h.db.Table("program_evaluations").
		Select("program_id, status, total_realization, evaluated_at").
		Where("program_id IN ?", programIDs).
		Scan(&evalRows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat ringkasan evaluasi Program Amal Solih"})
		return
	}
	evalMap := make(map[string]evalSummaryRow, len(evalRows))
	for _, row := range evalRows {
		evalMap[row.ProgramID] = row
	}

	var spentRows []programSpendAgg
	if err := h.db.Table("budget_transactions").
		Select("program_id, COALESCE(SUM(amount), 0) AS total_spent").
		Where("program_id IN ?", programIDs).
		Group("program_id").
		Scan(&spentRows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat ringkasan serapan anggaran"})
		return
	}
	spentMap := make(map[string]int64, len(spentRows))
	for _, row := range spentRows {
		spentMap[row.ProgramID] = row.TotalSpent
	}

	approvedCount := 0
	inProgressCount := 0
	completedCount := 0
	evaluatedCount := 0
	evalInProgressCount := 0
	pendingEvalCount := 0
	totalProgressSum := 0

	for _, p := range programs {
		totalBudget := sumBudget(p.Budgets)
		totalSpent := spentMap[p.ID]

		var lastRecordedAt *time.Time
		var lastObstacles *string
		if latest, ok := latestMap[p.ID]; ok {
			t := latest.RecordedAt
			lastRecordedAt = &t
			lastObstacles = latest.Obstacles
		}

		evalStatus := "not_evaluated"
		hasCompletedEval := false
		var evalTotalRealization int64
		var evalAt *time.Time
		if evalRow, ok := evalMap[p.ID]; ok {
			evalStatus = evalRow.Status
			evalTotalRealization = evalRow.TotalRealization
			evalAt = evalRow.EvaluatedAt
			switch evalRow.Status {
			case "completed":
				hasCompletedEval = true
				evaluatedCount++
			case "in_progress":
				evalInProgressCount++
			}
		}

		switch p.Status {
		case "approved":
			approvedCount++
		case "in_progress":
			inProgressCount++
		case "completed":
			completedCount++
			if !hasCompletedEval {
				pendingEvalCount++
			}
		}

		totalProgressSum += int(p.ProgressPercent)

		items = append(items, MonitoringOverviewItem{
			ProgramID:                  p.ID,
			ProgramCode:                p.Code,
			ProgramName:                p.Name,
			ProgramStatus:              p.Status,
			ProgressPercent:            p.ProgressPercent,
			WorkYearID:                 p.WorkYearID,
			WorkYear:                   p.WorkYear.Year,
			WorkYearIsActive:           p.WorkYear.IsActive,
			DivisionID:                 p.DivisionID,
			DivisionName:               p.Division.Name,
			PICName:                    p.PIC.Name,
			StartDate:                  p.StartDate,
			EndDate:                    p.EndDate,
			ProgressCount:              countMap[p.ID],
			LastRecordedAt:             lastRecordedAt,
			LastObstacles:              lastObstacles,
			EvaluationStatus:           evalStatus,
			HasEvaluation:              hasCompletedEval,
			EvaluationTotalRealization: evalTotalRealization,
			EvaluatedAt:                evalAt,
			TotalBudget:                totalBudget,
			TotalSpent:                 totalSpent,
			UtilizationPercent:         calcUtilizationPercent(totalSpent, totalBudget),
		})
	}

	avgProgress := math.Round((float64(totalProgressSum)/float64(len(items)))*100) / 100

	c.JSON(http.StatusOK, gin.H{
		"data": items,
		"meta": gin.H{
			"total_programs":       len(items),
			"approved_count":       approvedCount,
			"in_progress_count":    inProgressCount,
			"completed_count":      completedCount,
			"evaluated_count":      evaluatedCount,
			"eval_in_progress":     evalInProgressCount,
			"pending_eval_count":   pendingEvalCount,
			"avg_progress_percent": avgProgress,
		},
	})
}
