package budgetrevisions

import (
	"encoding/json"
	"errors"
	"math"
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

type proposedBudgetItemInput struct {
	ID          *string `json:"id"`
	ItemName    string  `json:"item_name"`
	Description string  `json:"description"`
	Quantity    int     `json:"quantity"`
	Unit        string  `json:"unit"`
	UnitPrice   int64   `json:"unit_price"`
}

type createRevisionRequest struct {
	Reason        string                     `json:"reason" binding:"required"`
	ProposedItems *[]proposedBudgetItemInput `json:"proposed_items"`
}

type decideRevisionRequest struct {
	Decision string `json:"decision" binding:"required,oneof=approved rejected"`
	Notes    string `json:"notes"`
}

var (
	errProgramNotFound           = errors.New("program tidak ditemukan")
	errRevisionNotFound          = errors.New("revisi anggaran tidak ditemukan")
	errProgramArchived           = errors.New("program sudah diarsipkan")
	errProgramStatusInvalid      = errors.New("status program tidak mendukung revisi anggaran")
	errForbiddenMutate           = errors.New("tidak berhak mengubah anggaran program ini")
	errPendingRevisionExists     = errors.New("masih ada revisi anggaran berstatus pending")
	errRevisionAlreadyDecided    = errors.New("revisi anggaran sudah diputuskan")
	errStaleBudgetSnapshot       = errors.New("snapshot komponen anggaran sudah tidak sesuai dengan data terbaru")
	errBudgetItemHasTransactions = errors.New("komponen anggaran yang sudah memiliki realisasi transaksi tidak dapat dihapus")
	errBudgetBelowRealization    = errors.New("anggaran komponen tidak boleh lebih kecil dari total transaksi yang sudah direalisasikan")
	errSelfApproval              = errors.New("pengaju revisi anggaran tidak boleh memutuskan pengajuannya sendiri")
)

func checkSelfApproval(user *models.User, rev *models.BudgetRevision) error {
	if user != nil && rev != nil && rev.RequestedBy == user.ID {
		return errSelfApproval
	}
	return nil
}

type validationError struct {
	message string
}

func (e validationError) Error() string {
	return e.message
}

func isRevisableProgramStatus(status string) bool {
	return status == "approved" || status == "in_progress"
}

func safeMultiply(qty int, unitPrice int64) (int64, error) {
	if qty <= 0 {
		return 0, validationError{message: "Kuantitas setiap komponen anggaran wajib lebih dari 0"}
	}
	if unitPrice < 0 {
		return 0, validationError{message: "Harga satuan tidak boleh bernilai negatif"}
	}
	if unitPrice > 0 && int64(qty) > math.MaxInt64/unitPrice {
		return 0, validationError{message: "Nominal komponen anggaran melebihi batas maksimum BIGINT"}
	}
	return int64(qty) * unitPrice, nil
}

// CreateRevision mengajukan revisi anggaran baru dengan snapshot JSONB kondisi anggaran saat ini
func (h *Handler) CreateRevision(c *gin.Context) {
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

	var req createRevisionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Format pengajuan revisi anggaran tidak valid"})
		return
	}

	reason := strings.TrimSpace(req.Reason)
	if len([]rune(reason)) < 5 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Alasan revisi anggaran wajib diisi minimal 5 karakter"})
		return
	}

	if req.ProposedItems == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Field proposed_items wajib dikirim (gunakan array kosong [] jika mengubah anggaran ke Rp 0)"})
		return
	}

	now := time.Now()
	var createdID string

	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		var program models.Program
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&program, "id = ?", programID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errProgramNotFound
			}
			return err
		}

		if !canMutateProgram(user, &program) {
			return errForbiddenMutate
		}
		if program.IsArchived {
			return errProgramArchived
		}
		if err := workyear.EnsureActive(tx, program.WorkYearID); err != nil {
			return err
		}
		if !isRevisableProgramStatus(program.Status) {
			return errProgramStatusInvalid
		}

		var pendingCount int64
		if err := tx.Model(&models.BudgetRevision{}).
			Where("program_id = ? AND status = ?", program.ID, "pending").
			Count(&pendingCount).Error; err != nil {
			return err
		}
		if pendingCount > 0 {
			return errPendingRevisionExists
		}

		var existingBudgets []models.ProgramBudget
		if err := tx.Where("program_id = ?", program.ID).
			Order("created_at ASC, id ASC").
			Find(&existingBudgets).Error; err != nil {
			return err
		}

		existingByID := make(map[string]models.ProgramBudget, len(existingBudgets))
		previousItems := make([]models.BudgetItemSnapshot, 0, len(existingBudgets))
		var previousTotal int64

		for _, b := range existingBudgets {
			existingByID[b.ID] = b
			idCopy := b.ID
			previousItems = append(previousItems, models.BudgetItemSnapshot{
				ID:          &idCopy,
				ItemName:    b.ItemName,
				Description: b.Description,
				Quantity:    b.Quantity,
				Unit:        b.Unit,
				UnitPrice:   b.UnitPrice,
				TotalAmount: b.TotalAmount,
			})
			previousTotal += b.TotalAmount
		}

		seenIDs := make(map[string]struct{})
		proposedItems := make([]models.BudgetItemSnapshot, 0, len(*req.ProposedItems))
		var proposedTotal int64

		for _, raw := range *req.ProposedItems {
			itemName := strings.TrimSpace(raw.ItemName)
			unit := strings.TrimSpace(raw.Unit)
			if len([]rune(itemName)) < 2 || len([]rune(itemName)) > 150 {
				return validationError{message: "Nama setiap komponen anggaran harus 2 sampai 150 karakter"}
			}
			if len([]rune(unit)) < 1 || len([]rune(unit)) > 50 {
				return validationError{message: "Satuan setiap komponen anggaran wajib diisi (maks. 50 karakter)"}
			}

			totalAmount, mulErr := safeMultiply(raw.Quantity, raw.UnitPrice)
			if mulErr != nil {
				return mulErr
			}
			if totalAmount > math.MaxInt64-proposedTotal {
				return validationError{message: "Total usulan anggaran melebihi batas maksimum BIGINT"}
			}

			var normalizedID *string
			if raw.ID != nil && strings.TrimSpace(*raw.ID) != "" {
				trimmedID := strings.TrimSpace(*raw.ID)
				if !isValidUUID(trimmedID) {
					return validationError{message: "ID komponen anggaran lama tidak valid"}
				}
				if _, exists := existingByID[trimmedID]; !exists {
					return validationError{message: "ID komponen anggaran lama tidak ditemukan pada Program Amal Solih ini"}
				}
				if _, dup := seenIDs[trimmedID]; dup {
					return validationError{message: "Ditemukan duplikasi ID komponen anggaran pada usulan revisi"}
				}
				seenIDs[trimmedID] = struct{}{}
				idCopy := trimmedID
				normalizedID = &idCopy
			}

			proposedItems = append(proposedItems, models.BudgetItemSnapshot{
				ID:          normalizedID,
				ItemName:    itemName,
				Description: strings.TrimSpace(raw.Description),
				Quantity:    raw.Quantity,
				Unit:        unit,
				UnitPrice:   raw.UnitPrice,
				TotalAmount: totalAmount,
			})
			proposedTotal += totalAmount
		}

		var maxRev int
		if err := tx.Model(&models.BudgetRevision{}).
			Where("program_id = ?", program.ID).
			Select("COALESCE(MAX(revision_number), 0)").
			Scan(&maxRev).Error; err != nil {
			return err
		}

		prevJSON, err := json.Marshal(previousItems)
		if err != nil {
			return err
		}
		propJSON, err := json.Marshal(proposedItems)
		if err != nil {
			return err
		}

		revision := models.BudgetRevision{
			ProgramID:        program.ID,
			RevisionNumber:   maxRev + 1,
			Reason:           reason,
			PreviousTotal:    previousTotal,
			ProposedTotal:    proposedTotal,
			PreviousItemsRaw: string(prevJSON),
			ProposedItemsRaw: string(propJSON),
			Status:           "pending",
			RequestedBy:      user.ID,
			RequestedAt:      now,
		}

		if err := tx.Create(&revision).Error; err != nil {
			return err
		}
		createdID = revision.ID
		return nil
	})

	if txErr != nil {
		var valErr validationError
		switch {
		case errors.As(txErr, &valErr):
			c.JSON(http.StatusBadRequest, gin.H{"error": valErr.message})
		case errors.Is(txErr, errProgramNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
		case errors.Is(txErr, errForbiddenMutate):
			c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak berhak mengajukan revisi anggaran untuk Program Amal Solih divisi lain"})
		case errors.Is(txErr, errProgramArchived):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan"})
		case errors.Is(txErr, workyear.ErrReadOnly):
			c.JSON(http.StatusForbidden, gin.H{"error": workyear.ErrReadOnly.Error()})
		case errors.Is(txErr, errProgramStatusInvalid):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Revisi anggaran hanya dapat diajukan saat program berstatus Disetujui atau Berjalan"})
		case errors.Is(txErr, errPendingRevisionExists):
			c.JSON(http.StatusConflict, gin.H{"error": "Masih ada pengajuan revisi anggaran yang menunggu keputusan Keimaman"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengajukan revisi anggaran Program Amal Solih"})
		}
		return
	}

	var created models.BudgetRevision
	h.preloadRevision(h.db).First(&created, "id = ?", createdID)
	hydrateRevision(&created)
	audit.Record(h.db, c, "budget_revision.created", "budget_revision", created.ID, nil, created)

	c.JSON(http.StatusCreated, gin.H{
		"message": "Pengajuan revisi anggaran Program Amal Solih berhasil dikirim",
		"data":    created,
	})
}

// DeleteRevision menghapus pengajuan revisi anggaran yang masih berstatus pending
func (h *Handler) DeleteRevision(c *gin.Context) {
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

	var deletedSnapshot models.BudgetRevision

	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		var rev models.BudgetRevision
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&rev, "id = ?", revisionID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errRevisionNotFound
			}
			return err
		}

		var program models.Program
		if err := tx.First(&program, "id = ?", rev.ProgramID).Error; err != nil {
			return err
		}
		if !canMutateProgram(user, &program) {
			return errForbiddenMutate
		}
		if program.IsArchived {
			return errProgramArchived
		}
		if err := workyear.EnsureActive(tx, program.WorkYearID); err != nil {
			return err
		}
		if rev.Status != "pending" {
			return errRevisionAlreadyDecided
		}

		deletedSnapshot = rev
		return tx.Delete(&rev).Error
	})

	if txErr != nil {
		switch {
		case errors.Is(txErr, errRevisionNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Revisi anggaran tidak ditemukan"})
		case errors.Is(txErr, errForbiddenMutate):
			c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak berhak menghapus revisi anggaran divisi lain"})
		case errors.Is(txErr, errProgramArchived):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan"})
		case errors.Is(txErr, workyear.ErrReadOnly):
			c.JSON(http.StatusForbidden, gin.H{"error": workyear.ErrReadOnly.Error()})
		case errors.Is(txErr, errRevisionAlreadyDecided):
			c.JSON(http.StatusConflict, gin.H{"error": "Revisi anggaran yang sudah diputuskan tidak dapat dihapus"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus pengajuan revisi anggaran"})
		}
		return
	}

	hydrateRevision(&deletedSnapshot)
	audit.Record(h.db, c, "budget_revision.deleted", "budget_revision", deletedSnapshot.ID, deletedSnapshot, nil)

	c.JSON(http.StatusOK, gin.H{"message": "Pengajuan revisi anggaran pending berhasil dihapus"})
}

type itemRealization struct {
	BudgetItemID string `gorm:"column:budget_item_id"`
	TotalSpent   int64  `gorm:"column:total_spent"`
}

// DecideRevision memproses keputusan Keimaman atas revisi anggaran dan memperbarui program_budgets dalam 1 transaksi
func (h *Handler) DecideRevision(c *gin.Context) {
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

	var req decideRevisionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Keputusan harus salah satu dari: approved atau rejected"})
		return
	}

	trimmedNotes := strings.TrimSpace(req.Notes)
	if req.Decision == "rejected" && len([]rune(trimmedNotes)) < 5 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Catatan wajib diisi minimal 5 karakter untuk penolakan revisi anggaran"})
		return
	}

	var notesPtr *string
	if trimmedNotes != "" {
		n := trimmedNotes
		notesPtr = &n
	}

	now := time.Now()
	var approval models.BudgetRevisionApproval
	var programID string
	var revisionNumber int
	var prevTotal int64
	var propTotal int64
	var prevItemsJSON string
	var propItemsJSON string

	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		var rev models.BudgetRevision
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&rev, "id = ?", revisionID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errRevisionNotFound
			}
			return err
		}

		if rev.Status != "pending" {
			return errRevisionAlreadyDecided
		}

		var program models.Program
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&program, "id = ?", rev.ProgramID).Error; err != nil {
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
		if err := checkSelfApproval(user, &rev); err != nil {
			return err
		}
		if req.Decision == "approved" && !isRevisableProgramStatus(program.Status) {
			return errProgramStatusInvalid
		}

		programID = program.ID
		revisionNumber = rev.RevisionNumber
		prevTotal = rev.PreviousTotal
		propTotal = rev.ProposedTotal
		prevItemsJSON = rev.PreviousItemsRaw
		propItemsJSON = rev.ProposedItemsRaw

		approval = models.BudgetRevisionApproval{
			BudgetRevisionID: rev.ID,
			ApproverID:       user.ID,
			Decision:         req.Decision,
			Notes:            notesPtr,
			DecidedAt:        now,
		}
		if err := tx.Create(&approval).Error; err != nil {
			return err
		}

		if err := tx.Model(&models.BudgetRevision{}).Where("id = ?", rev.ID).Updates(map[string]any{
			"status":     req.Decision,
			"updated_at": now,
		}).Error; err != nil {
			return err
		}

		if req.Decision != "approved" {
			return nil
		}

		// Sinkronisasi program_budgets secara atomik di dalam transaksi yang sama
		var existingBudgets []models.ProgramBudget
		if err := tx.Where("program_id = ?", program.ID).
			Order("created_at ASC, id ASC").
			Find(&existingBudgets).Error; err != nil {
			return err
		}

		existingByID := make(map[string]models.ProgramBudget, len(existingBudgets))
		for _, b := range existingBudgets {
			existingByID[b.ID] = b
		}

		var proposedItems []models.BudgetItemSnapshot
		if err := json.Unmarshal([]byte(rev.ProposedItemsRaw), &proposedItems); err != nil {
			return err
		}

		keptIDs := make(map[string]struct{})
		for _, item := range proposedItems {
			if item.ID != nil && strings.TrimSpace(*item.ID) != "" {
				trimmedID := strings.TrimSpace(*item.ID)
				if _, ok := existingByID[trimmedID]; !ok {
					return errStaleBudgetSnapshot
				}
				if _, dup := keptIDs[trimmedID]; dup {
					return errStaleBudgetSnapshot
				}
				keptIDs[trimmedID] = struct{}{}
			}
		}

		// Cek keterkaitan dengan budget_transactions sebelum hapus/ubah agar aman untuk Modul 5
		var spentRows []itemRealization
		if err := tx.Table("budget_transactions").
			Select("budget_item_id, COALESCE(SUM(amount), 0) AS total_spent").
			Where("program_id = ?", program.ID).
			Group("budget_item_id").
			Scan(&spentRows).Error; err != nil {
			return err
		}
		spentByItem := make(map[string]int64, len(spentRows))
		for _, row := range spentRows {
			spentByItem[row.BudgetItemID] = row.TotalSpent
		}

		toDeleteIDs := make([]string, 0)
		for _, b := range existingBudgets {
			if _, kept := keptIDs[b.ID]; !kept {
				if spentByItem[b.ID] > 0 {
					return errBudgetItemHasTransactions
				}
				toDeleteIDs = append(toDeleteIDs, b.ID)
			}
		}

		if len(toDeleteIDs) > 0 {
			if err := tx.Where("program_id = ? AND id IN ?", program.ID, toDeleteIDs).
				Delete(&models.ProgramBudget{}).Error; err != nil {
				return err
			}
		}

		newRows := make([]models.ProgramBudget, 0)
		for _, item := range proposedItems {
			totalAmount, mulErr := safeMultiply(item.Quantity, item.UnitPrice)
			if mulErr != nil {
				return mulErr
			}

			if item.ID != nil && strings.TrimSpace(*item.ID) != "" {
				trimmedID := strings.TrimSpace(*item.ID)
				if spentByItem[trimmedID] > totalAmount {
					return errBudgetBelowRealization
				}
				if err := tx.Model(&models.ProgramBudget{}).
					Where("id = ? AND program_id = ?", trimmedID, program.ID).
					Updates(map[string]any{
						"item_name":    strings.TrimSpace(item.ItemName),
						"description":  strings.TrimSpace(item.Description),
						"quantity":     item.Quantity,
						"unit":         strings.TrimSpace(item.Unit),
						"unit_price":   item.UnitPrice,
						"total_amount": totalAmount,
						"updated_at":   now,
					}).Error; err != nil {
					return err
				}
			} else {
				newRows = append(newRows, models.ProgramBudget{
					ProgramID:   program.ID,
					ItemName:    strings.TrimSpace(item.ItemName),
					Description: strings.TrimSpace(item.Description),
					Quantity:    item.Quantity,
					Unit:        strings.TrimSpace(item.Unit),
					UnitPrice:   item.UnitPrice,
					TotalAmount: totalAmount,
				})
			}
		}

		if len(newRows) > 0 {
			if err := tx.Create(&newRows).Error; err != nil {
				return err
			}
		}

		return tx.Model(&models.Program{}).
			Where("id = ?", program.ID).
			Update("updated_at", now).Error
	})

	if txErr != nil {
		var valErr validationError
		switch {
		case errors.As(txErr, &valErr):
			c.JSON(http.StatusBadRequest, gin.H{"error": valErr.message})
		case errors.Is(txErr, errRevisionNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Revisi anggaran tidak ditemukan"})
		case errors.Is(txErr, errProgramNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
		case errors.Is(txErr, errProgramArchived):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan"})
		case errors.Is(txErr, workyear.ErrReadOnly):
			c.JSON(http.StatusForbidden, gin.H{"error": workyear.ErrReadOnly.Error()})
		case errors.Is(txErr, errSelfApproval):
			c.JSON(http.StatusForbidden, gin.H{"error": "Pengaju revisi anggaran tidak diperbolehkan memutuskan pengajuannya sendiri (BR-06)"})
		case errors.Is(txErr, errProgramStatusInvalid):
			c.JSON(http.StatusConflict, gin.H{"error": "Revisi anggaran hanya dapat disetujui saat program berstatus Disetujui atau Berjalan"})
		case errors.Is(txErr, errRevisionAlreadyDecided):
			c.JSON(http.StatusConflict, gin.H{"error": "Revisi anggaran ini sudah pernah diputuskan"})
		case errors.Is(txErr, errStaleBudgetSnapshot):
			c.JSON(http.StatusConflict, gin.H{"error": "Data anggaran program berubah sejak revisi diajukan; ajukan revisi ulang"})
		case errors.Is(txErr, errBudgetItemHasTransactions):
			c.JSON(http.StatusConflict, gin.H{"error": "Tidak dapat menghapus komponen anggaran yang sudah memiliki realisasi transaksi"})
		case errors.Is(txErr, errBudgetBelowRealization):
			c.JSON(http.StatusConflict, gin.H{"error": "Usulan anggaran komponen lebih kecil dari nominal transaksi yang sudah terealisasi"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memproses keputusan revisi anggaran"})
		}
		return
	}

	var updatedRev models.BudgetRevision
	h.preloadRevision(h.db).First(&updatedRev, "id = ?", revisionID)
	hydrateRevision(&updatedRev)

	h.db.Preload("Approver").Preload("Approver.Role").First(&approval, "id = ?", approval.ID)

	auditAction := "budget_revision.rejected"
	message := "Pengajuan revisi anggaran telah ditolak"
	if req.Decision == "approved" {
		auditAction = "budget_revision.approved"
		message = "Revisi anggaran disetujui dan komponen anggaran Program Amal Solih berhasil diperbarui"
	}

	audit.Record(h.db, c, auditAction, "budget_revision", updatedRev.ID,
		gin.H{
			"status":          "pending",
			"previous_total":  prevTotal,
			"program_id":      programID,
			"revision_number": revisionNumber,
		},
		gin.H{
			"status":                  req.Decision,
			"proposed_total":          propTotal,
			"delta":                   propTotal - prevTotal,
			"notes":                   notesPtr,
			"approval_id":             approval.ID,
			"program_budgets_updated": req.Decision == "approved",
		},
	)

	if req.Decision == "approved" {
		audit.Record(h.db, c, "program.budget_revised", "program", programID,
			gin.H{"total_budget": prevTotal, "items": json.RawMessage(prevItemsJSON)},
			gin.H{"total_budget": propTotal, "items": json.RawMessage(propItemsJSON), "budget_revision_id": updatedRev.ID},
		)
	}

	var latestBudgets []models.ProgramBudget
	h.db.Where("program_id = ?", programID).Order("created_at ASC, id ASC").Find(&latestBudgets)

	c.JSON(http.StatusOK, gin.H{
		"message": message,
		"data": gin.H{
			"revision":        updatedRev,
			"approval":        approval,
			"program_budgets": latestBudgets,
			"total_budget":    sumBudget(latestBudgets),
		},
	})
}
