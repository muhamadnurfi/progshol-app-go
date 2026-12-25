package approvals

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/middleware"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/audit"
	jwtpkg "github.com/muhamadnurfi/progshol-app/api/internal/pkg/jwt"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/workyear"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type Handler struct {
	db *gorm.DB
}

func NewHandler(db *gorm.DB) *Handler {
	return &Handler{db: db}
}

type decideProgramRequest struct {
	Decision string `json:"decision" binding:"required,oneof=approved revision_requested rejected"`
	Notes    string `json:"notes"`
}

type PendingProgramItem struct {
	models.Program
	BudgetItemCount    int                  `json:"budget_item_count"`
	BudgetReviewCount  int                  `json:"budget_review_count"`
	LatestBudgetReview *models.BudgetReview `json:"latest_budget_review"`
}

var (
	errProgramNotFound = errors.New("program tidak ditemukan")
	errProgramArchived = errors.New("program sudah diarsipkan")
	errInvalidStatus   = errors.New("status program tidak valid untuk keputusan")
	errSelfApproval    = errors.New("pembuat program tidak boleh menyetujui programnya sendiri")
)

func checkSelfApproval(user *models.User, p *models.Program) error {
	if user != nil && p != nil && p.CreatedBy == user.ID {
		return errSelfApproval
	}
	return nil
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

func sumBudget(budgets []models.ProgramBudget) int64 {
	var total int64
	for _, b := range budgets {
		total += b.TotalAmount
	}
	return total
}

func decisionMeta(decision string) (nextStatus, auditAction, message string) {
	switch decision {
	case "approved":
		return "approved", "program.approved", "Program Amal Solih berhasil disetujui"
	case "revision_requested":
		return "revision", "program.revision_requested", "Program Amal Solih dikembalikan untuk revisi"
	default:
		return "rejected", "program.rejected", "Program Amal Solih telah ditolak"
	}
}

// ListPendingPrograms menampilkan antrean Program Amal Solih berstatus submitted (FIFO)
func (h *Handler) ListPendingPrograms(c *gin.Context) {
	query := h.db.
		Preload("WorkYear").
		Preload("Division").
		Preload("PIC").
		Preload("PIC.Role").
		Preload("SupportingDivisions").
		Preload("SupportingDivisions.Division").
		Preload("Budgets").
		Where("is_archived = ? AND status = ?", false, "submitted").
		Order("submitted_at ASC NULLS LAST, created_at ASC")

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

	var programs []models.Program
	if err := query.Find(&programs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat antrean persetujuan Program Amal Solih"})
		return
	}

	items := make([]PendingProgramItem, 0, len(programs))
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
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat ringkasan review anggaran"})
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
		items = append(items, PendingProgramItem{
			Program:            p,
			BudgetItemCount:    len(p.Budgets),
			BudgetReviewCount:  reviewCounts[p.ID],
			LatestBudgetReview: latestReviews[p.ID],
		})
	}

	c.JSON(http.StatusOK, gin.H{"data": items})
}

// ListApprovalHistory menampilkan seluruh riwayat keputusan Keimaman
func (h *Handler) ListApprovalHistory(c *gin.Context) {
	query := h.db.
		Model(&models.ProgramApproval{}).
		Joins("JOIN programs ON programs.id = program_approvals.program_id").
		Preload("Approver").
		Preload("Approver.Role").
		Preload("Program").
		Preload("Program.WorkYear").
		Preload("Program.Division").
		Preload("Program.Budgets").
		Order("program_approvals.decided_at DESC")

	if decision := strings.TrimSpace(c.Query("decision")); decision != "" {
		query = query.Where("program_approvals.decision = ?", decision)
	}
	if workYearID := strings.TrimSpace(c.Query("work_year_id")); workYearID != "" {
		query = query.Where("programs.work_year_id = ?", workYearID)
	}
	if divisionID := strings.TrimSpace(c.Query("division_id")); divisionID != "" {
		query = query.Where("programs.division_id = ?", divisionID)
	}

	var approvals []models.ProgramApproval
	if err := query.Find(&approvals).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat riwayat persetujuan Program Amal Solih"})
		return
	}

	for i := range approvals {
		if approvals[i].Program != nil {
			approvals[i].Program.TotalBudget = sumBudget(approvals[i].Program.Budgets)
		}
	}

	c.JSON(http.StatusOK, gin.H{"data": approvals})
}

// ListProgramApprovals menampilkan riwayat keputusan untuk satu Program Amal Solih
func (h *Handler) ListProgramApprovals(c *gin.Context) {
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
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses melihat riwayat persetujuan program ini"})
		return
	}

	var approvals []models.ProgramApproval
	if err := h.db.
		Preload("Approver").
		Preload("Approver.Role").
		Where("program_id = ?", programID).
		Order("decided_at DESC").
		Find(&approvals).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat riwayat persetujuan"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": approvals})
}

// DecideProgram memproses keputusan Keimaman: approved, revision_requested, atau rejected
func (h *Handler) DecideProgram(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	var req decideProgramRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Keputusan harus salah satu dari: approved, revision_requested, rejected"})
		return
	}

	trimmedNotes := strings.TrimSpace(req.Notes)
	if (req.Decision == "revision_requested" || req.Decision == "rejected") && len([]rune(trimmedNotes)) < 5 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Catatan wajib diisi minimal 5 karakter untuk permintaan revisi atau penolakan"})
		return
	}

	var notesPtr *string
	if trimmedNotes != "" {
		n := trimmedNotes
		notesPtr = &n
	}

	programID := c.Param("id")
	nextStatus, auditAction, successMessage := decisionMeta(req.Decision)
	now := time.Now()

	var approval models.ProgramApproval
	var beforeState gin.H
	var newApprovedAt *time.Time

	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		var program models.Program
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&program, "id = ?", programID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errProgramNotFound
			}
			return err
		}

		if program.IsArchived {
			return errProgramArchived
		}
		if err := workyear.EnsureActive(tx, program.WorkYearID); err != nil {
			return err
		}
		if err := checkSelfApproval(user, &program); err != nil {
			return err
		}
		if program.Status != "submitted" {
			return errInvalidStatus
		}

		beforeState = gin.H{
			"status":      program.Status,
			"approved_at": program.ApprovedAt,
		}

		approval = models.ProgramApproval{
			ProgramID:  program.ID,
			ApproverID: user.ID,
			Decision:   req.Decision,
			Notes:      notesPtr,
			DecidedAt:  now,
		}
		if err := tx.Create(&approval).Error; err != nil {
			return err
		}

		updates := map[string]any{
			"status":     nextStatus,
			"updated_at": now,
		}
		if req.Decision == "approved" {
			newApprovedAt = &now
			updates["approved_at"] = now
		} else {
			updates["approved_at"] = nil
		}

		return tx.Model(&models.Program{}).Where("id = ?", program.ID).Updates(updates).Error
	})

	if txErr != nil {
		switch {
		case errors.Is(txErr, errProgramNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
		case errors.Is(txErr, errProgramArchived):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan dan tidak dapat diproses"})
		case errors.Is(txErr, workyear.ErrReadOnly):
			c.JSON(http.StatusForbidden, gin.H{"error": workyear.ErrReadOnly.Error()})
		case errors.Is(txErr, errSelfApproval):
			c.JSON(http.StatusForbidden, gin.H{"error": "Pembuat Program Amal Solih tidak diperbolehkan memutuskan persetujuan programnya sendiri (BR-06)"})
		case errors.Is(txErr, errInvalidStatus):
			c.JSON(http.StatusConflict, gin.H{"error": "Hanya Program Amal Solih berstatus Diajukan yang dapat diputuskan"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan keputusan persetujuan Program Amal Solih"})
		}
		return
	}

	h.db.Preload("Approver").Preload("Approver.Role").First(&approval, "id = ?", approval.ID)

	audit.Record(h.db, c, auditAction, "program", programID, beforeState, gin.H{
		"status":      nextStatus,
		"approved_at": newApprovedAt,
		"decision":    req.Decision,
		"notes":       notesPtr,
		"approval_id": approval.ID,
	})

	c.JSON(http.StatusOK, gin.H{
		"message": successMessage,
		"data": gin.H{
			"approval":       approval,
			"program_status": nextStatus,
			"approved_at":    newApprovedAt,
		},
	})
}
