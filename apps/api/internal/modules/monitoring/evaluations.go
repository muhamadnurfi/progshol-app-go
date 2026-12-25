package monitoring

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
	"gorm.io/gorm/clause"
)

type evaluationUpsertRequest struct {
	Status                 string `json:"status" binding:"required,oneof=not_evaluated in_progress completed"`
	ExecutionResult        string `json:"execution_result"`
	AchievedTargets        string `json:"achieved_targets"`
	UnachievedTargets      string `json:"unachieved_targets"`
	Obstacles              string `json:"obstacles"`
	ImprovementSuggestions string `json:"improvement_suggestions"`
	DocumentationURL       string `json:"documentation_url"`
}

type validatedEvaluation struct {
	status                 string
	executionResult        *string
	achievedTargets        *string
	unachievedTargets      *string
	obstacles              *string
	improvementSuggestions *string
	documentationURL       *string
}

var (
	errEvalNotFound      = errors.New("evaluasi akhir tidak ditemukan")
	errEvalForbidden     = errors.New("tidak berhak mengisi atau memperbarui evaluasi program ini")
	errEvalStatusInvalid = errors.New("evaluasi akhir hanya dapat dilakukan saat program berstatus selesai")
	errEvalAlreadyExists = errors.New("evaluasi akhir sudah pernah dibuat")
)

func validateEvaluationInput(req *evaluationUpsertRequest) (validatedEvaluation, error) {
	status := strings.TrimSpace(req.Status)
	execResult := normalizeOptionalString(req.ExecutionResult)
	achieved := normalizeOptionalString(req.AchievedTargets)
	unachieved := normalizeOptionalString(req.UnachievedTargets)
	obstacles := normalizeOptionalString(req.Obstacles)
	suggestions := normalizeOptionalString(req.ImprovementSuggestions)

	docURL, urlErr := validateOptionalURL(req.DocumentationURL)
	if urlErr != nil {
		return validatedEvaluation{}, urlErr
	}

	switch status {
	case "completed":
		if execResult == nil || len([]rune(*execResult)) < 5 {
			return validatedEvaluation{}, errors.New("Hasil pelaksanaan (execution_result) wajib diisi minimal 5 karakter saat menyelesaikan evaluasi")
		}
		if achieved == nil || len([]rune(*achieved)) < 5 {
			return validatedEvaluation{}, errors.New("Target tercapai (achieved_targets) wajib diisi minimal 5 karakter saat menyelesaikan evaluasi")
		}
	case "in_progress":
		if execResult == nil && achieved == nil && unachieved == nil && obstacles == nil && suggestions == nil {
			return validatedEvaluation{}, errors.New("Isi minimal satu catatan evaluasi saat menyimpan status in_progress")
		}
	case "not_evaluated":
		// Boleh disimpan kosong sebagai reset/draft awal
	default:
		return validatedEvaluation{}, errors.New("Status evaluasi harus salah satu dari: not_evaluated, in_progress, atau completed")
	}

	return validatedEvaluation{
		status:                 status,
		executionResult:        execResult,
		achievedTargets:        achieved,
		unachievedTargets:      unachieved,
		obstacles:              obstacles,
		improvementSuggestions: suggestions,
		documentationURL:       docURL,
	}, nil
}

func computeProgramRealization(tx *gorm.DB, programID string) (int64, error) {
	var total int64
	if err := tx.Table("budget_transactions").
		Select("COALESCE(SUM(amount), 0)").
		Where("program_id = ?", programID).
		Scan(&total).Error; err != nil {
		return 0, err
	}
	if total < 0 {
		total = 0
	}
	return total, nil
}

// GetProgramEvaluation mengambil evaluasi akhir satu Program Amal Solih (mengembalikan null bila belum ada baris)
func (h *Handler) GetProgramEvaluation(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	programID := strings.TrimSpace(c.Param("id"))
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
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses melihat evaluasi akhir Program Amal Solih ini"})
		return
	}

	var evaluation models.ProgramEvaluation
	if err := h.db.
		Preload("Evaluator").
		Preload("Evaluator.Role").
		First(&evaluation, "program_id = ?", program.ID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusOK, gin.H{"data": nil})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat evaluasi akhir Program Amal Solih"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": evaluation})
}

// ListEvaluations menampilkan daftar evaluasi akhir lintas Program Amal Solih
func (h *Handler) ListEvaluations(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	query := h.db.
		Model(&models.ProgramEvaluation{}).
		Joins("JOIN programs ON programs.id = program_evaluations.program_id").
		Preload("Evaluator").
		Preload("Evaluator.Role").
		Preload("Program").
		Preload("Program.WorkYear").
		Preload("Program.Division").
		Preload("Program.PIC").
		Where("programs.is_archived = ?", false).
		Order("COALESCE(program_evaluations.evaluated_at, program_evaluations.updated_at) DESC")

	if user.Role.Code == "divisi" {
		if user.DivisionID == nil {
			c.JSON(http.StatusOK, gin.H{"data": []models.ProgramEvaluation{}})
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

	if workYearID := strings.TrimSpace(c.Query("work_year_id")); workYearID != "" {
		if !isValidUUID(workYearID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter work_year_id tidak valid"})
			return
		}
		query = query.Where("programs.work_year_id = ?", workYearID)
	}

	if status := strings.TrimSpace(c.Query("status")); status != "" {
		if status != "not_evaluated" && status != "in_progress" && status != "completed" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter status harus not_evaluated, in_progress, atau completed"})
			return
		}
		query = query.Where("program_evaluations.status = ?", status)
	}

	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		query = query.Where(
			"programs.name ILIKE ? OR programs.code ILIKE ? OR COALESCE(program_evaluations.execution_result, '') ILIKE ? OR COALESCE(program_evaluations.achieved_targets, '') ILIKE ?",
			like, like, like, like,
		)
	}

	var evaluations []models.ProgramEvaluation
	if err := query.Find(&evaluations).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat daftar evaluasi akhir Program Amal Solih"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": evaluations})
}

// CreateEvaluation membuat evaluasi akhir Program Amal Solih (hanya saat status program completed)
func (h *Handler) CreateEvaluation(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	programID := strings.TrimSpace(c.Param("id"))
	if !isValidUUID(programID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID Program Amal Solih tidak valid"})
		return
	}

	var req evaluationUpsertRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data evaluasi tidak valid (status wajib not_evaluated, in_progress, atau completed)"})
		return
	}

	v, valErr := validateEvaluationInput(&req)
	if valErr != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": valErr.Error()})
		return
	}

	now := time.Now()
	var evaluatedBy *string
	var evaluatedAt *time.Time
	if v.status == "in_progress" || v.status == "completed" {
		uid := user.ID
		evaluatedBy = &uid
	}
	if v.status == "completed" {
		t := now
		evaluatedAt = &t
	}

	var createdID string

	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		var program models.Program
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&program, "id = ?", programID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errProgNotFound
			}
			return err
		}

		if !canEvaluateProgram(user, &program) {
			return errEvalForbidden
		}
		if program.IsArchived {
			return errProgArchived
		}
		if err := workyear.EnsureActive(tx, program.WorkYearID); err != nil {
			return err
		}
		if program.Status != "completed" {
			return errEvalStatusInvalid
		}

		var existingCount int64
		if err := tx.Model(&models.ProgramEvaluation{}).Where("program_id = ?", program.ID).Count(&existingCount).Error; err != nil {
			return err
		}
		if existingCount > 0 {
			return errEvalAlreadyExists
		}

		totalRealization, sumErr := computeProgramRealization(tx, program.ID)
		if sumErr != nil {
			return sumErr
		}

		eval := models.ProgramEvaluation{
			ProgramID:              program.ID,
			Status:                 v.status,
			ExecutionResult:        v.executionResult,
			AchievedTargets:        v.achievedTargets,
			UnachievedTargets:      v.unachievedTargets,
			Obstacles:              v.obstacles,
			ImprovementSuggestions: v.improvementSuggestions,
			TotalRealization:       totalRealization,
			DocumentationURL:       v.documentationURL,
			EvaluatedBy:            evaluatedBy,
			EvaluatedAt:            evaluatedAt,
		}
		if err := tx.Create(&eval).Error; err != nil {
			return err
		}

		createdID = eval.ID
		return nil
	})

	if txErr != nil {
		switch {
		case errors.Is(txErr, errProgNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
		case errors.Is(txErr, errEvalForbidden):
			c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak berhak mengisi atau memperbarui evaluasi akhir Program Amal Solih divisi lain"})
		case errors.Is(txErr, errProgArchived):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan"})
		case errors.Is(txErr, workyear.ErrReadOnly):
			c.JSON(http.StatusForbidden, gin.H{"error": workyear.ErrReadOnly.Error()})
		case errors.Is(txErr, errEvalStatusInvalid):
			c.JSON(http.StatusConflict, gin.H{"error": "Evaluasi akhir hanya dapat diisi setelah Program Amal Solih berstatus Selesai (100%)"})
		case errors.Is(txErr, errEvalAlreadyExists):
			c.JSON(http.StatusConflict, gin.H{"error": "Evaluasi akhir sudah pernah dibuat; gunakan aksi ubah (PUT) untuk memperbarui"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan evaluasi akhir Program Amal Solih"})
		}
		return
	}

	var created models.ProgramEvaluation
	h.db.Preload("Evaluator").Preload("Evaluator.Role").First(&created, "id = ?", createdID)
	audit.Record(h.db, c, "program_evaluation.created", "program_evaluation", created.ID, nil, created)

	c.JSON(http.StatusCreated, gin.H{
		"message": "Evaluasi akhir Program Amal Solih berhasil disimpan",
		"data":    created,
	})
}

// UpdateEvaluation memperbarui evaluasi akhir Program Amal Solih dan menyinkronkan total_realization dari budget_transactions
func (h *Handler) UpdateEvaluation(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	programID := strings.TrimSpace(c.Param("id"))
	if !isValidUUID(programID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID Program Amal Solih tidak valid"})
		return
	}

	var req evaluationUpsertRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data perubahan evaluasi tidak valid (status wajib not_evaluated, in_progress, atau completed)"})
		return
	}

	v, valErr := validateEvaluationInput(&req)
	if valErr != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": valErr.Error()})
		return
	}

	now := time.Now()
	var evaluatedBy *string
	var evaluatedAt *time.Time
	if v.status == "in_progress" || v.status == "completed" {
		uid := user.ID
		evaluatedBy = &uid
	}
	if v.status == "completed" {
		t := now
		evaluatedAt = &t
	}

	var before models.ProgramEvaluation
	var evalID string

	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		var program models.Program
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&program, "id = ?", programID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errProgNotFound
			}
			return err
		}

		if !canEvaluateProgram(user, &program) {
			return errEvalForbidden
		}
		if program.IsArchived {
			return errProgArchived
		}
		if err := workyear.EnsureActive(tx, program.WorkYearID); err != nil {
			return err
		}
		if program.Status != "completed" {
			return errEvalStatusInvalid
		}

		var existing models.ProgramEvaluation
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&existing, "program_id = ?", program.ID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errEvalNotFound
			}
			return err
		}

		totalRealization, sumErr := computeProgramRealization(tx, program.ID)
		if sumErr != nil {
			return sumErr
		}

		before = existing
		evalID = existing.ID

		return tx.Model(&models.ProgramEvaluation{}).Where("id = ?", existing.ID).Updates(map[string]any{
			"status":                  v.status,
			"execution_result":        v.executionResult,
			"achieved_targets":        v.achievedTargets,
			"unachieved_targets":      v.unachievedTargets,
			"obstacles":               v.obstacles,
			"improvement_suggestions": v.improvementSuggestions,
			"total_realization":       totalRealization,
			"documentation_url":       v.documentationURL,
			"evaluated_by":            evaluatedBy,
			"evaluated_at":            evaluatedAt,
			"updated_at":              now,
		}).Error
	})

	if txErr != nil {
		switch {
		case errors.Is(txErr, errProgNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
		case errors.Is(txErr, errEvalForbidden):
			c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak berhak mengisi atau memperbarui evaluasi akhir Program Amal Solih divisi lain"})
		case errors.Is(txErr, errProgArchived):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan"})
		case errors.Is(txErr, workyear.ErrReadOnly):
			c.JSON(http.StatusForbidden, gin.H{"error": workyear.ErrReadOnly.Error()})
		case errors.Is(txErr, errEvalStatusInvalid):
			c.JSON(http.StatusConflict, gin.H{"error": "Evaluasi akhir hanya dapat diubah pada Program Amal Solih berstatus Selesai"})
		case errors.Is(txErr, errEvalNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Evaluasi akhir belum dibuat; gunakan POST untuk membuat baru"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui evaluasi akhir Program Amal Solih"})
		}
		return
	}

	var updated models.ProgramEvaluation
	h.db.Preload("Evaluator").Preload("Evaluator.Role").First(&updated, "id = ?", evalID)
	audit.Record(h.db, c, "program_evaluation.updated", "program_evaluation", updated.ID, before, updated)

	c.JSON(http.StatusOK, gin.H{
		"message": "Evaluasi akhir Program Amal Solih berhasil diperbarui",
		"data":    updated,
	})
}
