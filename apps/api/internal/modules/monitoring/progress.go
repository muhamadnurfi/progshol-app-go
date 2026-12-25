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

type createProgressRequest struct {
	ProgressPercent  *int16 `json:"progress_percent" binding:"required,gte=0,lte=100"`
	ProgressNote     string `json:"progress_note" binding:"required"`
	Obstacles        string `json:"obstacles"`
	DocumentationURL string `json:"documentation_url"`
	RecordedAt       string `json:"recorded_at"`
}

var (
	errProgNotFound          = errors.New("program tidak ditemukan")
	errProgArchived          = errors.New("program sudah diarsipkan")
	errProgressForbidden     = errors.New("tidak berhak mengubah progres program ini")
	errProgressStatusInvalid = errors.New("status program tidak mendukung pencatatan progres")
	errProgressPendingRev    = errors.New("masih ada revisi anggaran berstatus pending")
	errProgressNotFound      = errors.New("log progres tidak ditemukan")
	errProgressEvalLocked    = errors.New("log progres terkunci karena evaluasi akhir sudah selesai")
)

// ListProgramProgress menampilkan seluruh riwayat laporan progres satu Program Amal Solih
func (h *Handler) ListProgramProgress(c *gin.Context) {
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
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses melihat progres Program Amal Solih ini"})
		return
	}

	var entries []models.ProgramProgress
	if err := h.db.
		Preload("Recorder").
		Preload("Recorder.Role").
		Where("program_id = ?", program.ID).
		Order("recorded_at DESC, created_at DESC, id DESC").
		Find(&entries).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat riwayat progres pelaksanaan"})
		return
	}

	evalStatus := "not_evaluated"
	var evalRow struct {
		Status string `gorm:"column:status"`
	}
	if err := h.db.Model(&models.ProgramEvaluation{}).
		Select("status").
		Where("program_id = ?", program.ID).
		First(&evalRow).Error; err == nil {
		evalStatus = evalRow.Status
	}

	c.JSON(http.StatusOK, gin.H{
		"data": entries,
		"meta": gin.H{
			"program_id":        program.ID,
			"program_status":    program.Status,
			"progress_percent":  program.ProgressPercent,
			"entry_count":       len(entries),
			"evaluation_status": evalStatus,
			"progress_locked":   evalStatus == "completed",
		},
	})
}

// CreateProgress mencatat pembaruan progres pelaksanaan (0-100%) dan memperbarui status program secara transaksional
func (h *Handler) CreateProgress(c *gin.Context) {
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

	var req createProgressRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data progres tidak valid (persentase 0-100 dan progress_note wajib diisi)"})
		return
	}

	note := strings.TrimSpace(req.ProgressNote)
	if len([]rune(note)) < 5 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Catatan progres (progress_note) wajib diisi minimal 5 karakter"})
		return
	}

	docURL, urlErr := validateOptionalURL(req.DocumentationURL)
	if urlErr != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": urlErr.Error()})
		return
	}

	recordedAt, recErr := parseOptionalRecordedAt(req.RecordedAt)
	if recErr != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": recErr.Error()})
		return
	}

	pct := *req.ProgressPercent
	obstacles := normalizeOptionalString(req.Obstacles)
	now := time.Now()

	var createdID string
	var prevStatus string
	var prevPct int16
	var nextStatus string
	var nextPct int16

	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		var program models.Program
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&program, "id = ?", programID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errProgNotFound
			}
			return err
		}

		if !canMutateProgram(user, &program) {
			return errProgressForbidden
		}
		if program.IsArchived {
			return errProgArchived
		}
		if err := workyear.EnsureActive(tx, program.WorkYearID); err != nil {
			return err
		}
		if program.Status != "approved" && program.Status != "in_progress" {
			return errProgressStatusInvalid
		}

		prevStatus = program.Status
		prevPct = program.ProgressPercent

		entry := models.ProgramProgress{
			ProgramID:        program.ID,
			ProgressPercent:  pct,
			ProgressNote:     note,
			Obstacles:        obstacles,
			DocumentationURL: docURL,
			RecordedBy:       user.ID,
			RecordedAt:       recordedAt,
		}
		if err := tx.Create(&entry).Error; err != nil {
			return err
		}

		// Ambil entri paling mutakhir berdasarkan recorded_at agar input backdated tidak menimpa progres terbaru
		var latest models.ProgramProgress
		if err := tx.Where("program_id = ?", program.ID).
			Order("recorded_at DESC, created_at DESC, id DESC").
			First(&latest).Error; err != nil {
			return err
		}

		nextPct = latest.ProgressPercent
		nextStatus = program.Status

		if nextPct == 100 {
			var pendingRevCount int64
			if err := tx.Table("budget_revisions").
				Where("program_id = ? AND status = ?", program.ID, "pending").
				Count(&pendingRevCount).Error; err != nil {
				return err
			}
			if pendingRevCount > 0 {
				return errProgressPendingRev
			}
			nextStatus = "completed"
		} else if program.Status == "approved" && nextPct > 0 {
			nextStatus = "in_progress"
		}

		if err := tx.Model(&models.Program{}).Where("id = ?", program.ID).Updates(map[string]any{
			"progress_percent": nextPct,
			"status":           nextStatus,
			"updated_at":       now,
		}).Error; err != nil {
			return err
		}

		createdID = entry.ID
		return nil
	})

	if txErr != nil {
		switch {
		case errors.Is(txErr, errProgNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
		case errors.Is(txErr, errProgressForbidden):
			c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak berhak melaporkan progres Program Amal Solih divisi lain"})
		case errors.Is(txErr, errProgArchived):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan"})
		case errors.Is(txErr, workyear.ErrReadOnly):
			c.JSON(http.StatusForbidden, gin.H{"error": workyear.ErrReadOnly.Error()})
		case errors.Is(txErr, errProgressStatusInvalid):
			c.JSON(http.StatusConflict, gin.H{"error": "Progres hanya dapat dicatat saat Program Amal Solih berstatus Disetujui atau Berjalan"})
		case errors.Is(txErr, errProgressPendingRev):
			c.JSON(http.StatusConflict, gin.H{"error": "Tidak dapat menyelesaikan Program Amal Solih (100%) karena masih ada revisi anggaran berstatus menunggu keputusan Keimaman"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan laporan progres Program Amal Solih"})
		}
		return
	}

	var created models.ProgramProgress
	h.db.Preload("Recorder").Preload("Recorder.Role").First(&created, "id = ?", createdID)
	audit.Record(h.db, c, "program_progress.created", "program_progress", created.ID, nil, created)

	statusChanged := prevStatus != nextStatus
	if statusChanged || prevPct != nextPct {
		audit.Record(h.db, c, "program.status_changed", "program", programID,
			gin.H{"status": prevStatus, "progress_percent": prevPct},
			gin.H{"status": nextStatus, "progress_percent": nextPct, "trigger_progress_id": created.ID},
		)
	}

	msg := "Laporan progres pelaksanaan Program Amal Solih berhasil dicatat"
	if statusChanged && nextStatus == "completed" {
		msg = "Progres mencapai 100% — Program Amal Solih kini berstatus Selesai dan siap dievaluasi"
	} else if statusChanged && nextStatus == "in_progress" {
		msg = "Laporan progres tercatat — status Program Amal Solih berubah menjadi Berjalan"
	}

	c.JSON(http.StatusCreated, gin.H{
		"message": msg,
		"data":    created,
		"program_state": gin.H{
			"status":           nextStatus,
			"progress_percent": nextPct,
			"previous_status":  prevStatus,
			"status_changed":   statusChanged,
		},
	})
}

// DeleteProgress menghapus log progres (selama evaluasi akhir belum berstatus completed) dan menghitung ulang progres/status program
func (h *Handler) DeleteProgress(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	progressID := strings.TrimSpace(c.Param("progressId"))
	if !isValidUUID(progressID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID log progres tidak valid"})
		return
	}

	// Ambil program_id lebih dulu agar urutan lock selalu programs -> program_progress (mencegah deadlock)
	var lookup models.ProgramProgress
	if err := h.db.Select("id, program_id").First(&lookup, "id = ?", progressID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Log progres tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat log progres"})
		return
	}

	var deleted models.ProgramProgress
	var prevStatus string
	var prevPct int16
	var nextStatus string
	var nextPct int16
	now := time.Now()

	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		var program models.Program
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&program, "id = ?", lookup.ProgramID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errProgNotFound
			}
			return err
		}

		if !canMutateProgram(user, &program) {
			return errProgressForbidden
		}
		if program.IsArchived {
			return errProgArchived
		}
		if err := workyear.EnsureActive(tx, program.WorkYearID); err != nil {
			return err
		}
		if program.Status != "approved" && program.Status != "in_progress" && program.Status != "completed" {
			return errProgressStatusInvalid
		}

		var evalRow struct {
			Status string `gorm:"column:status"`
		}
		evalErr := tx.Model(&models.ProgramEvaluation{}).
			Select("status").
			Where("program_id = ?", program.ID).
			First(&evalRow).Error
		if evalErr != nil && !errors.Is(evalErr, gorm.ErrRecordNotFound) {
			return evalErr
		}
		if evalErr == nil && evalRow.Status == "completed" {
			return errProgressEvalLocked
		}

		var existing models.ProgramProgress
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&existing, "id = ? AND program_id = ?", progressID, program.ID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errProgressNotFound
			}
			return err
		}

		prevStatus = program.Status
		prevPct = program.ProgressPercent
		deleted = existing

		if err := tx.Delete(&existing).Error; err != nil {
			return err
		}

		var latest models.ProgramProgress
		latestErr := tx.Where("program_id = ?", program.ID).
			Order("recorded_at DESC, created_at DESC, id DESC").
			First(&latest).Error

		if errors.Is(latestErr, gorm.ErrRecordNotFound) {
			nextPct = 0
			nextStatus = "approved"
		} else if latestErr != nil {
			return latestErr
		} else {
			nextPct = latest.ProgressPercent
			switch {
			case nextPct == 100:
				nextStatus = "completed"
			case nextPct > 0:
				nextStatus = "in_progress"
			default:
				nextStatus = "approved"
			}
		}

		return tx.Model(&models.Program{}).Where("id = ?", program.ID).Updates(map[string]any{
			"progress_percent": nextPct,
			"status":           nextStatus,
			"updated_at":       now,
		}).Error
	})

	if txErr != nil {
		switch {
		case errors.Is(txErr, errProgNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
		case errors.Is(txErr, errProgressNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Log progres tidak ditemukan"})
		case errors.Is(txErr, errProgressForbidden):
			c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak berhak menghapus log progres Program Amal Solih divisi lain"})
		case errors.Is(txErr, errProgArchived):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan"})
		case errors.Is(txErr, workyear.ErrReadOnly):
			c.JSON(http.StatusForbidden, gin.H{"error": workyear.ErrReadOnly.Error()})
		case errors.Is(txErr, errProgressStatusInvalid):
			c.JSON(http.StatusConflict, gin.H{"error": "Status program saat ini tidak mengizinkan penghapusan log progres"})
		case errors.Is(txErr, errProgressEvalLocked):
			c.JSON(http.StatusConflict, gin.H{"error": "Log progres tidak dapat dihapus karena evaluasi akhir Program Amal Solih sudah berstatus Selesai"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus log progres"})
		}
		return
	}

	audit.Record(h.db, c, "program_progress.deleted", "program_progress", deleted.ID, deleted, nil)

	statusChanged := prevStatus != nextStatus
	if statusChanged || prevPct != nextPct {
		audit.Record(h.db, c, "program.status_changed", "program", lookup.ProgramID,
			gin.H{"status": prevStatus, "progress_percent": prevPct},
			gin.H{"status": nextStatus, "progress_percent": nextPct, "trigger_deleted_progress_id": deleted.ID},
		)
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Log progres berhasil dihapus dan persentase program diperbarui",
		"program_state": gin.H{
			"status":           nextStatus,
			"progress_percent": nextPct,
			"previous_status":  prevStatus,
			"status_changed":   statusChanged,
		},
	})
}
