package budgetrevisions

import (
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/middleware"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	jwtpkg "github.com/muhamadnurfi/progshol-app/api/internal/pkg/jwt"
	"gorm.io/gorm"
)

var uuidRegex = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

type Handler struct {
	db *gorm.DB
}

func NewHandler(db *gorm.DB) *Handler {
	return &Handler{db: db}
}

type PendingRevisionItem struct {
	models.BudgetRevision
	ReviewCount  int                  `json:"review_count"`
	LatestReview *models.BudgetReview `json:"latest_review"`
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

func sumBudget(budgets []models.ProgramBudget) int64 {
	var total int64
	for _, b := range budgets {
		total += b.TotalAmount
	}
	return total
}

func hydrateRevision(r *models.BudgetRevision) {
	var prev []models.BudgetItemSnapshot
	if strings.TrimSpace(r.PreviousItemsRaw) != "" {
		_ = json.Unmarshal([]byte(r.PreviousItemsRaw), &prev)
	}
	if prev == nil {
		prev = []models.BudgetItemSnapshot{}
	}
	r.PreviousItems = prev

	var prop []models.BudgetItemSnapshot
	if strings.TrimSpace(r.ProposedItemsRaw) != "" {
		_ = json.Unmarshal([]byte(r.ProposedItemsRaw), &prop)
	}
	if prop == nil {
		prop = []models.BudgetItemSnapshot{}
	}
	r.ProposedItems = prop

	r.Delta = r.ProposedTotal - r.PreviousTotal
	if r.Program != nil {
		r.Program.TotalBudget = sumBudget(r.Program.Budgets)
	}
}

func (h *Handler) preloadRevision(db *gorm.DB) *gorm.DB {
	return db.
		Preload("Requester").
		Preload("Requester.Role").
		Preload("Program").
		Preload("Program.WorkYear").
		Preload("Program.Division").
		Preload("Program.PIC").
		Preload("Program.PIC.Role").
		Preload("Program.SupportingDivisions").
		Preload("Program.SupportingDivisions.Division").
		Preload("Program.Budgets").
		Preload("Approvals", func(tx *gorm.DB) *gorm.DB {
			return tx.Order("decided_at DESC")
		}).
		Preload("Approvals.Approver").
		Preload("Approvals.Approver.Role").
		Preload("Reviews", func(tx *gorm.DB) *gorm.DB {
			return tx.Order("reviewed_at DESC")
		}).
		Preload("Reviews.Reviewer").
		Preload("Reviews.Reviewer.Role")
}

// ListProgramRevisions menampilkan seluruh riwayat revisi anggaran untuk satu Program Amal Solih
func (h *Handler) ListProgramRevisions(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	programID := c.Param("id")
	if !isValidUUID(programID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID Program Amal Solih tidak valid"})
		return
	}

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
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses melihat revisi anggaran program ini"})
		return
	}

	var revisions []models.BudgetRevision
	if err := h.preloadRevision(h.db).
		Where("program_id = ?", programID).
		Order("revision_number DESC").
		Find(&revisions).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat riwayat revisi anggaran"})
		return
	}

	for i := range revisions {
		hydrateRevision(&revisions[i])
	}

	c.JSON(http.StatusOK, gin.H{"data": revisions})
}

// ListRevisions menampilkan daftar revisi anggaran lintas program dengan filter
func (h *Handler) ListRevisions(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	query := h.preloadRevision(h.db).
		Joins("JOIN programs ON programs.id = budget_revisions.program_id").
		Where("programs.is_archived = ?", false).
		Order("budget_revisions.requested_at DESC")

	if user.Role.Code == "divisi" {
		if user.DivisionID == nil {
			c.JSON(http.StatusOK, gin.H{"data": []models.BudgetRevision{}})
			return
		}
		query = query.Where(
			"programs.division_id = ? OR programs.id IN (SELECT program_id FROM program_supporting_divisions WHERE division_id = ?)",
			*user.DivisionID, *user.DivisionID,
		)
	} else if divisionID := strings.TrimSpace(c.Query("division_id")); divisionID != "" {
		if !isValidUUID(divisionID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter division_id tidak valid"})
			return
		}
		query = query.Where("programs.division_id = ?", divisionID)
	}

	if status := strings.TrimSpace(c.Query("status")); status != "" {
		query = query.Where("budget_revisions.status = ?", status)
	}
	if workYearID := strings.TrimSpace(c.Query("work_year_id")); workYearID != "" {
		if !isValidUUID(workYearID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter work_year_id tidak valid"})
			return
		}
		query = query.Where("programs.work_year_id = ?", workYearID)
	}
	if programID := strings.TrimSpace(c.Query("program_id")); programID != "" {
		if !isValidUUID(programID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter program_id tidak valid"})
			return
		}
		query = query.Where("budget_revisions.program_id = ?", programID)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		query = query.Where("programs.name ILIKE ? OR programs.code ILIKE ? OR budget_revisions.reason ILIKE ?", like, like, like)
	}

	var revisions []models.BudgetRevision
	if err := query.Find(&revisions).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat daftar revisi anggaran"})
		return
	}

	for i := range revisions {
		hydrateRevision(&revisions[i])
	}

	c.JSON(http.StatusOK, gin.H{"data": revisions})
}

// ListPendingRevisions menampilkan antrean revisi anggaran berstatus pending (FIFO) untuk Keimaman dan Keuangan
func (h *Handler) ListPendingRevisions(c *gin.Context) {
	query := h.preloadRevision(h.db).
		Joins("JOIN programs ON programs.id = budget_revisions.program_id").
		Where("programs.is_archived = ? AND budget_revisions.status = ?", false, "pending").
		Order("budget_revisions.requested_at ASC")

	if workYearID := strings.TrimSpace(c.Query("work_year_id")); workYearID != "" {
		if !isValidUUID(workYearID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter work_year_id tidak valid"})
			return
		}
		query = query.Where("programs.work_year_id = ?", workYearID)
	}
	if divisionID := strings.TrimSpace(c.Query("division_id")); divisionID != "" {
		if !isValidUUID(divisionID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter division_id tidak valid"})
			return
		}
		query = query.Where("programs.division_id = ?", divisionID)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		query = query.Where("programs.name ILIKE ? OR programs.code ILIKE ? OR budget_revisions.reason ILIKE ?", like, like, like)
	}

	switch strings.TrimSpace(c.Query("reviewed")) {
	case "false":
		query = query.Where("NOT EXISTS (SELECT 1 FROM budget_reviews br WHERE br.budget_revision_id = budget_revisions.id)")
	case "true":
		query = query.Where("EXISTS (SELECT 1 FROM budget_reviews br WHERE br.budget_revision_id = budget_revisions.id)")
	}

	var revisions []models.BudgetRevision
	if err := query.Find(&revisions).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat antrean revisi anggaran"})
		return
	}

	items := make([]PendingRevisionItem, 0, len(revisions))
	for i := range revisions {
		hydrateRevision(&revisions[i])
		var latest *models.BudgetReview
		if len(revisions[i].Reviews) > 0 {
			copyReview := revisions[i].Reviews[0]
			latest = &copyReview
		}
		items = append(items, PendingRevisionItem{
			BudgetRevision: revisions[i],
			ReviewCount:    len(revisions[i].Reviews),
			LatestReview:   latest,
		})
	}

	c.JSON(http.StatusOK, gin.H{"data": items})
}

// GetRevision menampilkan detail satu pengajuan revisi anggaran
func (h *Handler) GetRevision(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	revisionID := c.Param("id")
	if !isValidUUID(revisionID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID revisi anggaran tidak valid"})
		return
	}

	var revision models.BudgetRevision
	if err := h.preloadRevision(h.db).First(&revision, "id = ?", revisionID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Revisi anggaran tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat detail revisi anggaran"})
		return
	}

	if revision.Program != nil && !canViewProgram(user, revision.Program) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses melihat revisi anggaran ini"})
		return
	}

	hydrateRevision(&revision)
	c.JSON(http.StatusOK, gin.H{"data": revision})
}
