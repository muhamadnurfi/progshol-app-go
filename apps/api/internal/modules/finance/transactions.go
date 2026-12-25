package finance

import (
	"errors"
	"math"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/audit"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/workyear"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var txUUIDRegex = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

type transactionUpsertRequest struct {
	BudgetItemID    string `json:"budget_item_id" binding:"required"`
	TransactionDate string `json:"transaction_date" binding:"required"`
	Description     string `json:"description" binding:"required"`
	Amount          int64  `json:"amount" binding:"required,gt=0"`
	ReceiptURL      string `json:"receipt_url"`
}

type ProgramBudgetItemSummary struct {
	BudgetItemID       string  `json:"budget_item_id"`
	ItemName           string  `json:"item_name"`
	Description        string  `json:"description"`
	Quantity           int     `json:"quantity"`
	Unit               string  `json:"unit"`
	UnitPrice          int64   `json:"unit_price"`
	BudgetAmount       int64   `json:"budget_amount"`
	SpentAmount        int64   `json:"spent_amount"`
	RemainingAmount    int64   `json:"remaining_amount"`
	TransactionCount   int     `json:"transaction_count"`
	UtilizationPercent float64 `json:"utilization_percent"`
	IsOverBudget       bool    `json:"is_over_budget"`
}

type ProgramBudgetSummary struct {
	ProgramID          string                     `json:"program_id"`
	ProgramCode        string                     `json:"program_code"`
	ProgramName        string                     `json:"program_name"`
	ProgramStatus      string                     `json:"program_status"`
	TotalBudget        int64                      `json:"total_budget"`
	TotalSpent         int64                      `json:"total_spent"`
	TotalRemaining     int64                      `json:"total_remaining"`
	TransactionCount   int                        `json:"transaction_count"`
	UtilizationPercent float64                    `json:"utilization_percent"`
	IsOverBudget       bool                       `json:"is_over_budget"`
	Items              []ProgramBudgetItemSummary `json:"items"`
}

type RealizationOverviewItem struct {
	ProgramID          string  `json:"program_id"`
	ProgramCode        string  `json:"program_code"`
	ProgramName        string  `json:"program_name"`
	ProgramStatus      string  `json:"program_status"`
	WorkYearID         string  `json:"work_year_id"`
	WorkYear           int16   `json:"work_year"`
	WorkYearIsActive   bool    `json:"work_year_is_active"`
	DivisionID         string  `json:"division_id"`
	DivisionName       string  `json:"division_name"`
	PICName            string  `json:"pic_name"`
	BudgetItemCount    int     `json:"budget_item_count"`
	TransactionCount   int     `json:"transaction_count"`
	TotalBudget        int64   `json:"total_budget"`
	TotalSpent         int64   `json:"total_spent"`
	TotalRemaining     int64   `json:"total_remaining"`
	UtilizationPercent float64 `json:"utilization_percent"`
	IsOverBudget       bool    `json:"is_over_budget"`
}

type itemSpendAgg struct {
	BudgetItemID string `gorm:"column:budget_item_id"`
	TotalSpent   int64  `gorm:"column:total_spent"`
	TxCount      int    `gorm:"column:tx_count"`
}

type programSpendAgg struct {
	ProgramID  string `gorm:"column:program_id"`
	TotalSpent int64  `gorm:"column:total_spent"`
	TxCount    int    `gorm:"column:tx_count"`
}

var (
	errTxProgramNotFound    = errors.New("program tidak ditemukan")
	errTxProgramArchived    = errors.New("program sudah diarsipkan")
	errTxStatusInvalid      = errors.New("status program tidak mendukung pencatatan realisasi")
	errTxBudgetItemNotFound = errors.New("komponen anggaran tidak ditemukan pada program ini")
	errTxNotFound           = errors.New("transaksi pengeluaran tidak ditemukan")
)

type paguExceededError struct {
	BudgetAmount    int64
	SpentAmount     int64
	RemainingAmount int64
}

func (e paguExceededError) Error() string {
	return "Nominal pengeluaran melebihi sisa pagu komponen anggaran"
}

type txValidationError struct {
	message string
}

func (e txValidationError) Error() string {
	return e.message
}

func isValidUUID(id string) bool {
	return txUUIDRegex.MatchString(strings.TrimSpace(id))
}

func isTransactionWritableStatus(status string) bool {
	return status == "approved" || status == "in_progress"
}

func calcUtilizationPercent(spent, budget int64) float64 {
	if budget <= 0 {
		return 0
	}
	pct := (float64(spent) / float64(budget)) * 100
	return math.Round(pct*100) / 100
}

func validateTransactionInput(req *transactionUpsertRequest) (string, time.Time, string, *string, error) {
	itemID := strings.TrimSpace(req.BudgetItemID)
	if !isValidUUID(itemID) {
		return "", time.Time{}, "", nil, txValidationError{message: "ID komponen anggaran tidak valid"}
	}

	txDate, err := time.Parse("2006-01-02", strings.TrimSpace(req.TransactionDate))
	if err != nil {
		return "", time.Time{}, "", nil, txValidationError{message: "Format tanggal transaksi harus YYYY-MM-DD"}
	}

	desc := strings.TrimSpace(req.Description)
	if len([]rune(desc)) < 3 {
		return "", time.Time{}, "", nil, txValidationError{message: "Deskripsi pengeluaran wajib diisi minimal 3 karakter"}
	}

	if req.Amount <= 0 {
		return "", time.Time{}, "", nil, txValidationError{message: "Nominal pengeluaran harus lebih besar dari Rp 0"}
	}

	var receiptPtr *string
	if trimmedURL := strings.TrimSpace(req.ReceiptURL); trimmedURL != "" {
		parsed, parseErr := url.ParseRequestURI(trimmedURL)
		if parseErr != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
			return "", time.Time{}, "", nil, txValidationError{message: "URL bukti nota harus diawali http:// atau https:// yang valid"}
		}
		receiptPtr = &trimmedURL
	}

	return itemID, txDate, desc, receiptPtr, nil
}

func (h *Handler) buildProgramBudgetSummary(db *gorm.DB, program *models.Program) (ProgramBudgetSummary, error) {
	var budgets []models.ProgramBudget
	if err := db.Where("program_id = ?", program.ID).
		Order("created_at ASC, id ASC").
		Find(&budgets).Error; err != nil {
		return ProgramBudgetSummary{}, err
	}

	var aggs []itemSpendAgg
	if err := db.Table("budget_transactions").
		Select("budget_item_id, COALESCE(SUM(amount), 0) AS total_spent, COUNT(*) AS tx_count").
		Where("program_id = ?", program.ID).
		Group("budget_item_id").
		Scan(&aggs).Error; err != nil {
		return ProgramBudgetSummary{}, err
	}

	spentMap := make(map[string]itemSpendAgg, len(aggs))
	for _, agg := range aggs {
		spentMap[agg.BudgetItemID] = agg
	}

	items := make([]ProgramBudgetItemSummary, 0, len(budgets))
	var totalBudget int64
	var totalSpent int64
	totalTxCount := 0

	for _, b := range budgets {
		agg := spentMap[b.ID]
		remaining := b.TotalAmount - agg.TotalSpent
		items = append(items, ProgramBudgetItemSummary{
			BudgetItemID:       b.ID,
			ItemName:           b.ItemName,
			Description:        b.Description,
			Quantity:           b.Quantity,
			Unit:               b.Unit,
			UnitPrice:          b.UnitPrice,
			BudgetAmount:       b.TotalAmount,
			SpentAmount:        agg.TotalSpent,
			RemainingAmount:    remaining,
			TransactionCount:   agg.TxCount,
			UtilizationPercent: calcUtilizationPercent(agg.TotalSpent, b.TotalAmount),
			IsOverBudget:       agg.TotalSpent > b.TotalAmount,
		})
		totalBudget += b.TotalAmount
		totalSpent += agg.TotalSpent
		totalTxCount += agg.TxCount
	}

	return ProgramBudgetSummary{
		ProgramID:          program.ID,
		ProgramCode:        program.Code,
		ProgramName:        program.Name,
		ProgramStatus:      program.Status,
		TotalBudget:        totalBudget,
		TotalSpent:         totalSpent,
		TotalRemaining:     totalBudget - totalSpent,
		TransactionCount:   totalTxCount,
		UtilizationPercent: calcUtilizationPercent(totalSpent, totalBudget),
		IsOverBudget:       totalSpent > totalBudget,
		Items:              items,
	}, nil
}

// GetProgramBudgetSummary mengembalikan ringkasan pagu, realisasi, dan sisa anggaran per item & total program
func (h *Handler) GetProgramBudgetSummary(c *gin.Context) {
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
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses melihat ringkasan realisasi program ini"})
		return
	}

	summary, err := h.buildProgramBudgetSummary(h.db, &program)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghitung ringkasan realisasi anggaran"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": summary})
}

// ListProgramTransactions menampilkan seluruh transaksi pengeluaran beserta ringkasan pagu untuk satu Program Amal Solih
func (h *Handler) ListProgramTransactions(c *gin.Context) {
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
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses melihat realisasi pengeluaran program ini"})
		return
	}

	query := h.db.
		Preload("BudgetItem").
		Preload("Recorder").
		Preload("Recorder.Role").
		Where("budget_transactions.program_id = ?", program.ID).
		Order("budget_transactions.transaction_date DESC, budget_transactions.created_at DESC")

	if budgetItemID := strings.TrimSpace(c.Query("budget_item_id")); budgetItemID != "" {
		if !isValidUUID(budgetItemID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter budget_item_id tidak valid"})
			return
		}
		query = query.Where("budget_transactions.budget_item_id = ?", budgetItemID)
	}
	if startDateRaw := strings.TrimSpace(c.Query("start_date")); startDateRaw != "" {
		if _, parseErr := time.Parse("2006-01-02", startDateRaw); parseErr != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Format filter start_date harus YYYY-MM-DD"})
			return
		}
		query = query.Where("budget_transactions.transaction_date >= ?", startDateRaw)
	}
	if endDateRaw := strings.TrimSpace(c.Query("end_date")); endDateRaw != "" {
		if _, parseErr := time.Parse("2006-01-02", endDateRaw); parseErr != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Format filter end_date harus YYYY-MM-DD"})
			return
		}
		query = query.Where("budget_transactions.transaction_date <= ?", endDateRaw)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		query = query.Where("budget_transactions.description ILIKE ?", like)
	}

	var transactions []models.BudgetTransaction
	if err := query.Find(&transactions).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat daftar transaksi pengeluaran"})
		return
	}

	summary, err := h.buildProgramBudgetSummary(h.db, &program)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghitung ringkasan realisasi anggaran"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data":    transactions,
		"summary": summary,
	})
}

// ListRealizationOverview menampilkan ringkasan serapan anggaran lintas Program Amal Solih (tanpa N+1)
func (h *Handler) ListRealizationOverview(c *gin.Context) {
	query := h.db.
		Preload("WorkYear").
		Preload("Division").
		Preload("PIC").
		Preload("Budgets").
		Where("is_archived = ?", false).
		Order("created_at DESC")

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
	if divisionID := strings.TrimSpace(c.Query("division_id")); divisionID != "" {
		if !isValidUUID(divisionID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter division_id tidak valid"})
			return
		}
		query = query.Where("division_id = ?", divisionID)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		query = query.Where("name ILIKE ? OR code ILIKE ?", like, like)
	}

	var programs []models.Program
	if err := query.Find(&programs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat ringkasan realisasi Program Amal Solih"})
		return
	}

	items := make([]RealizationOverviewItem, 0, len(programs))
	if len(programs) == 0 {
		c.JSON(http.StatusOK, gin.H{
			"data": items,
			"meta": gin.H{
				"total_programs":      0,
				"grand_total_budget":  int64(0),
				"grand_total_spent":   int64(0),
				"grand_total_remain":  int64(0),
				"utilization_percent": float64(0),
				"total_transactions":  0,
			},
		})
		return
	}

	programIDs := make([]string, 0, len(programs))
	for _, p := range programs {
		programIDs = append(programIDs, p.ID)
	}

	var aggs []programSpendAgg
	if err := h.db.Table("budget_transactions").
		Select("program_id, COALESCE(SUM(amount), 0) AS total_spent, COUNT(*) AS tx_count").
		Where("program_id IN ?", programIDs).
		Group("program_id").
		Scan(&aggs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghitung agregasi pengeluaran"})
		return
	}

	aggMap := make(map[string]programSpendAgg, len(aggs))
	for _, agg := range aggs {
		aggMap[agg.ProgramID] = agg
	}

	var grandBudget int64
	var grandSpent int64
	grandTx := 0

	for _, p := range programs {
		totalBudget := sumBudget(p.Budgets)
		agg := aggMap[p.ID]
		remaining := totalBudget - agg.TotalSpent

		items = append(items, RealizationOverviewItem{
			ProgramID:          p.ID,
			ProgramCode:        p.Code,
			ProgramName:        p.Name,
			ProgramStatus:      p.Status,
			WorkYearID:         p.WorkYearID,
			WorkYear:           p.WorkYear.Year,
			WorkYearIsActive:   p.WorkYear.IsActive,
			DivisionID:         p.DivisionID,
			DivisionName:       p.Division.Name,
			PICName:            p.PIC.Name,
			BudgetItemCount:    len(p.Budgets),
			TransactionCount:   agg.TxCount,
			TotalBudget:        totalBudget,
			TotalSpent:         agg.TotalSpent,
			TotalRemaining:     remaining,
			UtilizationPercent: calcUtilizationPercent(agg.TotalSpent, totalBudget),
			IsOverBudget:       agg.TotalSpent > totalBudget,
		})

		grandBudget += totalBudget
		grandSpent += agg.TotalSpent
		grandTx += agg.TxCount
	}

	c.JSON(http.StatusOK, gin.H{
		"data": items,
		"meta": gin.H{
			"total_programs":      len(items),
			"grand_total_budget":  grandBudget,
			"grand_total_spent":   grandSpent,
			"grand_total_remain":  grandBudget - grandSpent,
			"utilization_percent": calcUtilizationPercent(grandSpent, grandBudget),
			"total_transactions":  grandTx,
		},
	})
}

// ListAllTransactions menampilkan buku besar seluruh transaksi pengeluaran lintas Program Amal Solih
func (h *Handler) ListAllTransactions(c *gin.Context) {
	query := h.db.
		Model(&models.BudgetTransaction{}).
		Joins("JOIN programs ON programs.id = budget_transactions.program_id").
		Joins("LEFT JOIN program_budgets ON program_budgets.id = budget_transactions.budget_item_id").
		Preload("Program").
		Preload("Program.WorkYear").
		Preload("Program.Division").
		Preload("BudgetItem").
		Preload("Recorder").
		Preload("Recorder.Role").
		Where("programs.is_archived = ?", false).
		Order("budget_transactions.transaction_date DESC, budget_transactions.created_at DESC")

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
	if programID := strings.TrimSpace(c.Query("program_id")); programID != "" {
		if !isValidUUID(programID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter program_id tidak valid"})
			return
		}
		query = query.Where("budget_transactions.program_id = ?", programID)
	}
	if budgetItemID := strings.TrimSpace(c.Query("budget_item_id")); budgetItemID != "" {
		if !isValidUUID(budgetItemID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter budget_item_id tidak valid"})
			return
		}
		query = query.Where("budget_transactions.budget_item_id = ?", budgetItemID)
	}
	if startDateRaw := strings.TrimSpace(c.Query("start_date")); startDateRaw != "" {
		if _, parseErr := time.Parse("2006-01-02", startDateRaw); parseErr != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Format filter start_date harus YYYY-MM-DD"})
			return
		}
		query = query.Where("budget_transactions.transaction_date >= ?", startDateRaw)
	}
	if endDateRaw := strings.TrimSpace(c.Query("end_date")); endDateRaw != "" {
		if _, parseErr := time.Parse("2006-01-02", endDateRaw); parseErr != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Format filter end_date harus YYYY-MM-DD"})
			return
		}
		query = query.Where("budget_transactions.transaction_date <= ?", endDateRaw)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		query = query.Where(
			"budget_transactions.description ILIKE ? OR programs.name ILIKE ? OR programs.code ILIKE ? OR program_budgets.item_name ILIKE ?",
			like, like, like, like,
		)
	}

	var transactions []models.BudgetTransaction
	if err := query.Find(&transactions).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat buku besar transaksi pengeluaran"})
		return
	}

	var totalAmount int64
	for _, t := range transactions {
		totalAmount += t.Amount
	}

	c.JSON(http.StatusOK, gin.H{
		"data": transactions,
		"meta": gin.H{
			"total_transactions": len(transactions),
			"total_amount":       totalAmount,
		},
	})
}

// CreateTransaction mencatat realisasi pengeluaran baru dengan kunci baris FOR UPDATE & cek sisa pagu item
func (h *Handler) CreateTransaction(c *gin.Context) {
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

	var req transactionUpsertRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data transaksi tidak valid (pastikan komponen, tanggal, deskripsi, dan nominal > 0 terisi)"})
		return
	}

	itemID, txDate, desc, receiptPtr, valErr := validateTransactionInput(&req)
	if valErr != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": valErr.Error()})
		return
	}

	var createdID string
	var program models.Program

	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&program, "id = ?", programID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errTxProgramNotFound
			}
			return err
		}

		if program.IsArchived {
			return errTxProgramArchived
		}
		if err := workyear.EnsureActive(tx, program.WorkYearID); err != nil {
			return err
		}
		if !isTransactionWritableStatus(program.Status) {
			return errTxStatusInvalid
		}

		var budgetItem models.ProgramBudget
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&budgetItem, "id = ? AND program_id = ?", itemID, program.ID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errTxBudgetItemNotFound
			}
			return err
		}

		var currentSpent int64
		if err := tx.Table("budget_transactions").
			Select("COALESCE(SUM(amount), 0)").
			Where("program_id = ? AND budget_item_id = ?", program.ID, budgetItem.ID).
			Scan(&currentSpent).Error; err != nil {
			return err
		}

		if req.Amount > math.MaxInt64-currentSpent {
			return txValidationError{message: "Akumulasi pengeluaran melebihi batas maksimum BIGINT"}
		}

		remaining := budgetItem.TotalAmount - currentSpent
		if req.Amount > remaining {
			return paguExceededError{
				BudgetAmount:    budgetItem.TotalAmount,
				SpentAmount:     currentSpent,
				RemainingAmount: remaining,
			}
		}

		entry := models.BudgetTransaction{
			ProgramID:       program.ID,
			BudgetItemID:    budgetItem.ID,
			TransactionDate: txDate,
			Description:     desc,
			Amount:          req.Amount,
			ReceiptURL:      receiptPtr,
			RecordedBy:      user.ID,
		}

		if err := tx.Create(&entry).Error; err != nil {
			return err
		}

		createdID = entry.ID
		return nil
	})

	if txErr != nil {
		var ve txValidationError
		var pe paguExceededError
		switch {
		case errors.As(txErr, &ve):
			c.JSON(http.StatusBadRequest, gin.H{"error": ve.message})
		case errors.As(txErr, &pe):
			c.JSON(http.StatusConflict, gin.H{
				"error":            pe.Error(),
				"budget_amount":    pe.BudgetAmount,
				"spent_amount":     pe.SpentAmount,
				"remaining_amount": pe.RemainingAmount,
			})
		case errors.Is(txErr, errTxProgramNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
		case errors.Is(txErr, errTxProgramArchived):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan"})
		case errors.Is(txErr, workyear.ErrReadOnly):
			c.JSON(http.StatusForbidden, gin.H{"error": workyear.ErrReadOnly.Error()})
		case errors.Is(txErr, errTxStatusInvalid):
			c.JSON(http.StatusConflict, gin.H{"error": "Transaksi realisasi hanya dapat dicatat saat Program Amal Solih berstatus Disetujui atau Berjalan"})
		case errors.Is(txErr, errTxBudgetItemNotFound):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Komponen anggaran tidak ditemukan pada Program Amal Solih ini"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mencatat transaksi realisasi pengeluaran"})
		}
		return
	}

	var created models.BudgetTransaction
	h.db.Preload("BudgetItem").Preload("Recorder").Preload("Recorder.Role").First(&created, "id = ?", createdID)
	audit.Record(h.db, c, "budget_transaction.created", "budget_transaction", created.ID, nil, created)

	summary, _ := h.buildProgramBudgetSummary(h.db, &program)

	c.JSON(http.StatusCreated, gin.H{
		"message": "Realisasi pengeluaran anggaran berhasil dicatat",
		"data":    created,
		"summary": summary,
	})
}

// UpdateTransaction memperbarui catatan realisasi pengeluaran dengan validasi ulang sisa pagu komponen
func (h *Handler) UpdateTransaction(c *gin.Context) {
	if _, err := h.getCurrentUser(c); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	txID := strings.TrimSpace(c.Param("txId"))
	if !isValidUUID(txID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID transaksi pengeluaran tidak valid"})
		return
	}

	var req transactionUpsertRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data perubahan transaksi tidak valid (nominal wajib > 0)"})
		return
	}

	targetItemID, txDate, desc, receiptPtr, valErr := validateTransactionInput(&req)
	if valErr != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": valErr.Error()})
		return
	}

	var before models.BudgetTransaction
	var program models.Program
	now := time.Now()

	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		var existing models.BudgetTransaction
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&existing, "id = ?", txID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errTxNotFound
			}
			return err
		}

		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&program, "id = ?", existing.ProgramID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errTxProgramNotFound
			}
			return err
		}

		if program.IsArchived {
			return errTxProgramArchived
		}
		if err := workyear.EnsureActive(tx, program.WorkYearID); err != nil {
			return err
		}
		if !isTransactionWritableStatus(program.Status) {
			return errTxStatusInvalid
		}

		// Kunci komponen lama & target secara berurutan (mencegah deadlock)
		lockIDs := []string{existing.BudgetItemID}
		if targetItemID != existing.BudgetItemID {
			lockIDs = append(lockIDs, targetItemID)
		}

		var lockedItems []models.ProgramBudget
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("program_id = ? AND id IN ?", program.ID, lockIDs).
			Order("id ASC").
			Find(&lockedItems).Error; err != nil {
			return err
		}

		var targetItem *models.ProgramBudget
		for i := range lockedItems {
			if lockedItems[i].ID == targetItemID {
				targetItem = &lockedItems[i]
				break
			}
		}
		if targetItem == nil {
			return errTxBudgetItemNotFound
		}

		var spentExcludingCurrent int64
		if err := tx.Table("budget_transactions").
			Select("COALESCE(SUM(amount), 0)").
			Where("program_id = ? AND budget_item_id = ? AND id <> ?", program.ID, targetItem.ID, existing.ID).
			Scan(&spentExcludingCurrent).Error; err != nil {
			return err
		}

		if req.Amount > math.MaxInt64-spentExcludingCurrent {
			return txValidationError{message: "Akumulasi pengeluaran melebihi batas maksimum BIGINT"}
		}

		remaining := targetItem.TotalAmount - spentExcludingCurrent
		if req.Amount > remaining {
			return paguExceededError{
				BudgetAmount:    targetItem.TotalAmount,
				SpentAmount:     spentExcludingCurrent,
				RemainingAmount: remaining,
			}
		}

		before = existing
		updates := map[string]any{
			"budget_item_id":   targetItem.ID,
			"transaction_date": txDate,
			"description":      desc,
			"amount":           req.Amount,
			"receipt_url":      receiptPtr,
			"updated_at":       now,
		}

		return tx.Model(&models.BudgetTransaction{}).Where("id = ?", existing.ID).Updates(updates).Error
	})

	if txErr != nil {
		var ve txValidationError
		var pe paguExceededError
		switch {
		case errors.As(txErr, &ve):
			c.JSON(http.StatusBadRequest, gin.H{"error": ve.message})
		case errors.As(txErr, &pe):
			c.JSON(http.StatusConflict, gin.H{
				"error":            pe.Error(),
				"budget_amount":    pe.BudgetAmount,
				"spent_amount":     pe.SpentAmount,
				"remaining_amount": pe.RemainingAmount,
			})
		case errors.Is(txErr, errTxNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Transaksi pengeluaran tidak ditemukan"})
		case errors.Is(txErr, errTxProgramNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
		case errors.Is(txErr, errTxProgramArchived):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan"})
		case errors.Is(txErr, workyear.ErrReadOnly):
			c.JSON(http.StatusForbidden, gin.H{"error": workyear.ErrReadOnly.Error()})
		case errors.Is(txErr, errTxStatusInvalid):
			c.JSON(http.StatusConflict, gin.H{"error": "Transaksi hanya dapat diubah saat Program Amal Solih berstatus Disetujui atau Berjalan"})
		case errors.Is(txErr, errTxBudgetItemNotFound):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Komponen anggaran target tidak ditemukan pada Program Amal Solih ini"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui transaksi realisasi pengeluaran"})
		}
		return
	}

	var updated models.BudgetTransaction
	h.db.Preload("BudgetItem").Preload("Recorder").Preload("Recorder.Role").First(&updated, "id = ?", txID)
	audit.Record(h.db, c, "budget_transaction.updated", "budget_transaction", updated.ID, before, updated)

	summary, _ := h.buildProgramBudgetSummary(h.db, &program)

	c.JSON(http.StatusOK, gin.H{
		"message": "Transaksi realisasi pengeluaran berhasil diperbarui",
		"data":    updated,
		"summary": summary,
	})
}

// DeleteTransaction menghapus transaksi realisasi pengeluaran sekaligus mencatat jejak audit
func (h *Handler) DeleteTransaction(c *gin.Context) {
	if _, err := h.getCurrentUser(c); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	txID := strings.TrimSpace(c.Param("txId"))
	if !isValidUUID(txID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID transaksi pengeluaran tidak valid"})
		return
	}

	var before models.BudgetTransaction
	var program models.Program

	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		var existing models.BudgetTransaction
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&existing, "id = ?", txID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errTxNotFound
			}
			return err
		}

		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&program, "id = ?", existing.ProgramID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errTxProgramNotFound
			}
			return err
		}

		if program.IsArchived {
			return errTxProgramArchived
		}
		if err := workyear.EnsureActive(tx, program.WorkYearID); err != nil {
			return err
		}
		if !isTransactionWritableStatus(program.Status) {
			return errTxStatusInvalid
		}

		before = existing
		return tx.Delete(&existing).Error
	})

	if txErr != nil {
		switch {
		case errors.Is(txErr, errTxNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Transaksi pengeluaran tidak ditemukan"})
		case errors.Is(txErr, errTxProgramNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
		case errors.Is(txErr, errTxProgramArchived):
			c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan"})
		case errors.Is(txErr, workyear.ErrReadOnly):
			c.JSON(http.StatusForbidden, gin.H{"error": workyear.ErrReadOnly.Error()})
		case errors.Is(txErr, errTxStatusInvalid):
			c.JSON(http.StatusConflict, gin.H{"error": "Transaksi hanya dapat dihapus saat Program Amal Solih berstatus Disetujui atau Berjalan"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus transaksi realisasi pengeluaran"})
		}
		return
	}

	audit.Record(h.db, c, "budget_transaction.deleted", "budget_transaction", before.ID, before, nil)

	summary, _ := h.buildProgramBudgetSummary(h.db, &program)

	c.JSON(http.StatusOK, gin.H{
		"message": "Transaksi realisasi pengeluaran berhasil dihapus",
		"summary": summary,
	})
}
