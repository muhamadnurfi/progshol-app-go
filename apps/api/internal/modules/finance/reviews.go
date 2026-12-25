package finance

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/audit"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/workyear"
	"gorm.io/gorm"
)

type createBudgetReviewRequest struct {
	BudgetRevisionID *string `json:"budget_revision_id"`
	Status           string  `json:"status" binding:"required,oneof=feasible needs_clarification noted"`
	Notes            string  `json:"notes" binding:"required,min=5"`
	Recommendations  string  `json:"recommendations"`
}

type ReviewQueueItem struct {
	models.Program
	BudgetItemCount int                  `json:"budget_item_count"`
	ReviewCount     int                  `json:"review_count"`
	LatestReview    *models.BudgetReview `json:"latest_review"`
}

func isReviewableStatus(status string) bool {
	switch status {
	case "submitted", "revision", "approved", "in_progress":
		return true
	default:
		return false
	}
}

func normalizeOptionalString(raw *string) *string {
	if raw == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*raw)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

// ListReviewQueue menampilkan daftar Program Amal Solih untuk diperiksa anggarannya oleh Keuangan
func (h *Handler) ListReviewQueue(c *gin.Context) {
	query := h.db.
		Preload("WorkYear").
		Preload("Division").
		Preload("PIC").
		Preload("PIC.Role").
		Preload("Budgets").
		Where("is_archived = ?", false).
		Order("submitted_at ASC NULLS LAST, created_at DESC")

	if status := strings.TrimSpace(c.Query("status")); status != "" {
		query = query.Where("status = ?", status)
	} else {
		query = query.Where("status IN ?", []string{"submitted", "revision", "approved", "in_progress"})
	}

	if workYearID := strings.TrimSpace(c.Query("work_year_id")); workYearID != "" {
		query = query.Where("work_year_id = ?", workYearID)
	}
	if divisionID := strings.TrimSpace(c.Query("division_id")); divisionID != "" {
		query = query.Where("division_id = ?", divisionID)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		query = query.Where("name ILIKE ? OR code ILIKE ? OR description ILIKE ?", like, like, like)
	}
	switch strings.TrimSpace(c.Query("reviewed")) {
	case "false":
		query = query.Where("NOT EXISTS (SELECT 1 FROM budget_reviews br WHERE br.program_id = programs.id)")
	case "true":
		query = query.Where("EXISTS (SELECT 1 FROM budget_reviews br WHERE br.program_id = programs.id)")
	}

	var programs []models.Program
	if err := query.Find(&programs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat antrean review anggaran"})
		return
	}

	items := make([]ReviewQueueItem, 0, len(programs))
	if len(programs) == 0 {
		c.JSON(http.StatusOK, gin.H{"data": items})
		return
	}

	programIDs := make([]string, 0, len(programs))
	for i := range programs {
		programs[i].TotalBudget = sumBudget(programs[i].Budgets)
		programIDs = append(programIDs, programs[i].ID)
	}

	var reviews []models.BudgetReview
	if err := h.db.
		Preload("Reviewer").
		Preload("Reviewer.Role").
		Where("program_id IN ?", programIDs).
		Order("reviewed_at DESC").
		Find(&reviews).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat riwayat review anggaran"})
		return
	}

	reviewCounts := make(map[string]int)
	latestReviews := make(map[string]*models.BudgetReview)
	for i := range reviews {
		r := reviews[i]
		reviewCounts[r.ProgramID]++
		if _, exists := latestReviews[r.ProgramID]; !exists {
			copyReview := r
			latestReviews[r.ProgramID] = &copyReview
		}
	}

	for _, p := range programs {
		items = append(items, ReviewQueueItem{
			Program:         p,
			BudgetItemCount: len(p.Budgets),
			ReviewCount:     reviewCounts[p.ID],
			LatestReview:    latestReviews[p.ID],
		})
	}

	c.JSON(http.StatusOK, gin.H{"data": items})
}

// ListAllReviews menampilkan seluruh riwayat pemeriksaan kelayakan anggaran
func (h *Handler) ListAllReviews(c *gin.Context) {
	query := h.db.
		Model(&models.BudgetReview{}).
		Joins("JOIN programs ON programs.id = budget_reviews.program_id").
		Preload("Reviewer").
		Preload("Reviewer.Role").
		Preload("Program").
		Preload("Program.WorkYear").
		Preload("Program.Division").
		Preload("Program.Budgets").
		Order("budget_reviews.reviewed_at DESC")

	if status := strings.TrimSpace(c.Query("status")); status != "" {
		query = query.Where("budget_reviews.status = ?", status)
	}
	if workYearID := strings.TrimSpace(c.Query("work_year_id")); workYearID != "" {
		query = query.Where("programs.work_year_id = ?", workYearID)
	}
	if divisionID := strings.TrimSpace(c.Query("division_id")); divisionID != "" {
		query = query.Where("programs.division_id = ?", divisionID)
	}

	var reviews []models.BudgetReview
	if err := query.Find(&reviews).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat riwayat review anggaran"})
		return
	}

	for i := range reviews {
		if reviews[i].Program != nil {
			reviews[i].Program.TotalBudget = sumBudget(reviews[i].Program.Budgets)
		}
	}

	c.JSON(http.StatusOK, gin.H{"data": reviews})
}

// ListProgramReviews menampilkan riwayat review anggaran untuk satu Program Amal Solih
func (h *Handler) ListProgramReviews(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	programID := c.Param("id")
	var program models.Program
	if err := h.db.Preload("SupportingDivisions").First(&program, "id = ?", programID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat data Program Amal Solih"})
		return
	}

	if !canViewProgram(user, &program) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses melihat review anggaran program ini"})
		return
	}

	var reviews []models.BudgetReview
	if err := h.db.
		Preload("Reviewer").
		Preload("Reviewer.Role").
		Where("program_id = ?", programID).
		Order("reviewed_at DESC").
		Find(&reviews).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat riwayat review anggaran"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": reviews})
}

// CreateBudgetReview mencatat pemeriksaan kelayakan anggaran tanpa mengubah status program
func (h *Handler) CreateBudgetReview(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	var req createBudgetReviewRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Status harus feasible/needs_clarification/noted dan catatan minimal 5 karakter"})
		return
	}

	trimmedNotes := strings.TrimSpace(req.Notes)
	if len([]rune(trimmedNotes)) < 5 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Catatan pemeriksaan wajib minimal 5 karakter"})
		return
	}

	programID := c.Param("id")
	var program models.Program
	if err := h.db.First(&program, "id = ?", programID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat data Program Amal Solih"})
		return
	}

	if program.IsArchived {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan dan tidak dapat direview"})
		return
	}
	if err := workyear.EnsureActive(h.db, program.WorkYearID); err != nil {
		if errors.Is(err, workyear.ErrReadOnly) {
			c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memverifikasi status Tahun Amal Solih"})
		return
	}
	if !isReviewableStatus(program.Status) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Review anggaran hanya dapat dilakukan pada status Diajukan, Perlu Revisi, Disetujui, atau Berjalan"})
		return
	}

	revID := normalizeOptionalString(req.BudgetRevisionID)
	if revID != nil {
		var count int64
		if err := h.db.Table("budget_revisions").Where("id = ? AND program_id = ?", *revID, program.ID).Count(&count).Error; err != nil || count == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Referensi revisi anggaran tidak ditemukan pada Program Amal Solih ini"})
			return
		}
	}

	var recPtr *string
	if trimmedRec := strings.TrimSpace(req.Recommendations); trimmedRec != "" {
		recPtr = &trimmedRec
	}

	review := models.BudgetReview{
		ProgramID:        program.ID,
		BudgetRevisionID: revID,
		ReviewerID:       user.ID,
		Status:           req.Status,
		Notes:            trimmedNotes,
		Recommendations:  recPtr,
		ReviewedAt:       time.Now(),
	}

	if err := h.db.Create(&review).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan catatan review anggaran"})
		return
	}

	h.db.Preload("Reviewer").Preload("Reviewer.Role").First(&review, "id = ?", review.ID)
	audit.Record(h.db, c, "budget_review.created", "budget_review", review.ID, nil, review)

	c.JSON(http.StatusCreated, gin.H{
		"message": "Catatan pemeriksaan kelayakan anggaran Program Amal Solih berhasil disimpan",
		"data":    review,
	})
}
