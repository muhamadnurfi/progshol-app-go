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

type createRevisionReviewRequest struct {
	Status          string `json:"status" binding:"required,oneof=feasible needs_clarification noted"`
	Notes           string `json:"notes" binding:"required,min=5"`
	Recommendations string `json:"recommendations"`
}

// CreateBudgetRevisionReview mencatat pemeriksaan kelayakan Keuangan atas satu revisi anggaran pending
func (h *Handler) CreateBudgetRevisionReview(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	revisionID := strings.TrimSpace(c.Param("id"))
	var rev models.BudgetRevision
	if err := h.db.First(&rev, "id = ?", revisionID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Revisi anggaran tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat data revisi anggaran"})
		return
	}

	if rev.Status != "pending" {
		c.JSON(http.StatusConflict, gin.H{"error": "Review hanya dapat ditambahkan pada revisi anggaran berstatus pending"})
		return
	}

	var program models.Program
	if err := h.db.First(&program, "id = ?", rev.ProgramID).Error; err != nil {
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

	var req createRevisionReviewRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Status harus feasible/needs_clarification/noted dan catatan minimal 5 karakter"})
		return
	}

	trimmedNotes := strings.TrimSpace(req.Notes)
	if len([]rune(trimmedNotes)) < 5 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Catatan pemeriksaan wajib minimal 5 karakter"})
		return
	}

	var recPtr *string
	if trimmedRec := strings.TrimSpace(req.Recommendations); trimmedRec != "" {
		recPtr = &trimmedRec
	}

	revID := rev.ID
	review := models.BudgetReview{
		ProgramID:        rev.ProgramID,
		BudgetRevisionID: &revID,
		ReviewerID:       user.ID,
		Status:           req.Status,
		Notes:            trimmedNotes,
		Recommendations:  recPtr,
		ReviewedAt:       time.Now(),
	}

	if err := h.db.Create(&review).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan review revisi anggaran"})
		return
	}

	h.db.Preload("Reviewer").Preload("Reviewer.Role").First(&review, "id = ?", review.ID)
	audit.Record(h.db, c, "budget_review.created", "budget_review", review.ID, nil, review)

	c.JSON(http.StatusCreated, gin.H{
		"message": "Catatan pemeriksaan Keuangan untuk revisi anggaran berhasil disimpan",
		"data":    review,
	})
}
