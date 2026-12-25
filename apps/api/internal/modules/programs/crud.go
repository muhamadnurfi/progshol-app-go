package programs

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

type memberInput struct {
	UserID        *string `json:"user_id"`
	MemberName    string  `json:"member_name" binding:"required,min=2,max=150"`
	RoleInProgram string  `json:"role_in_program" binding:"max=100"`
}

type budgetInput struct {
	ItemName    string `json:"item_name" binding:"required,min=2,max=150"`
	Description string `json:"description"`
	Quantity    int    `json:"quantity" binding:"required,gt=0"`
	Unit        string `json:"unit" binding:"required,min=1,max=50"`
	UnitPrice   int64  `json:"unit_price" binding:"gte=0"`
}

type programUpsertRequest struct {
	Name                  string        `json:"name" binding:"required,min=3,max=200"`
	Description           string        `json:"description" binding:"required,min=5"`
	Objective             string        `json:"objective" binding:"required,min=5"`
	WorkYearID            string        `json:"work_year_id" binding:"required,uuid"`
	DivisionID            string        `json:"division_id"`
	PICUserID             string        `json:"pic_user_id" binding:"required,uuid"`
	StartDate             string        `json:"start_date" binding:"required"`
	EndDate               string        `json:"end_date" binding:"required"`
	TargetAudience        string        `json:"target_audience" binding:"required,min=2"`
	ExpectedOutput        string        `json:"expected_output" binding:"required,min=2"`
	SupportingDivisionIDs []string      `json:"supporting_division_ids"`
	Members               []memberInput `json:"members"`
	Budgets               []budgetInput `json:"budgets"`
}

func (h *Handler) ListPrograms(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	archivedFilter, filterErr := parseArchivedFilter(c.Query("archived"))
	if filterErr != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": filterErr.Error()})
		return
	}

	query := h.preloadProgram(h.db).Order("created_at DESC")
	if archivedFilter != nil {
		query = query.Where("is_archived = ?", *archivedFilter)
	}

	if user.Role.Code == "divisi" {
		if user.DivisionID == nil {
			c.JSON(http.StatusOK, gin.H{"data": []models.Program{}})
			return
		}
		query = query.Where(
			"division_id = ? OR id IN (SELECT program_id FROM program_supporting_divisions WHERE division_id = ?)",
			*user.DivisionID, *user.DivisionID,
		)
	} else if divisionID := strings.TrimSpace(c.Query("division_id")); divisionID != "" {
		query = query.Where("division_id = ?", divisionID)
	}

	if workYearID := strings.TrimSpace(c.Query("work_year_id")); workYearID != "" {
		query = query.Where("work_year_id = ?", workYearID)
	}
	if status := strings.TrimSpace(c.Query("status")); status != "" {
		query = query.Where("status = ?", status)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		query = query.Where("name ILIKE ? OR code ILIKE ? OR description ILIKE ?", like, like, like)
	}

	var programs []models.Program
	if err := query.Find(&programs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat daftar Program Amal Solih"})
		return
	}

	for i := range programs {
		populateTotalBudget(&programs[i])
	}

	c.JSON(http.StatusOK, gin.H{"data": programs})
}

func (h *Handler) GetProgram(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	var program models.Program
	if err := h.preloadProgram(h.db).First(&program, "id = ?", c.Param("id")).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat detail Program Amal Solih"})
		return
	}

	if !canViewProgram(user, &program) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses untuk melihat Program Amal Solih ini"})
		return
	}

	populateTotalBudget(&program)
	c.JSON(http.StatusOK, gin.H{"data": program})
}

func (h *Handler) validateAndBuildPayload(user *models.User, req *programUpsertRequest) (string, models.WorkYear, time.Time, time.Time, []string, error) {
	var workYear models.WorkYear
	if err := h.db.First(&workYear, "id = ?", req.WorkYearID).Error; err != nil {
		return "", workYear, time.Time{}, time.Time{}, nil, errors.New("Tahun Amal Solih tidak ditemukan")
	}
	if err := workyear.EnsureWorkYearWritable(&workYear); err != nil {
		return "", workYear, time.Time{}, time.Time{}, nil, err
	}

	divisionID := strings.TrimSpace(req.DivisionID)
	switch user.Role.Code {
	case "divisi":
		if user.DivisionID == nil {
			return "", workYear, time.Time{}, time.Time{}, nil, errors.New("Akun divisi Anda belum dikaitkan dengan divisi manapun")
		}
		divisionID = *user.DivisionID
	case "keimaman":
		keimamanDivID, divErr := h.resolveKeimamanDivisionID(user)
		if divErr != nil {
			return "", workYear, time.Time{}, time.Time{}, nil, divErr
		}
		divisionID = keimamanDivID
	default:
		if divisionID == "" {
			return "", workYear, time.Time{}, time.Time{}, nil, errors.New("Divisi penanggung jawab wajib dipilih")
		}
	}

	var mainDiv models.Division
	if err := h.db.First(&mainDiv, "id = ? AND is_active = ?", divisionID, true).Error; err != nil {
		return "", workYear, time.Time{}, time.Time{}, nil, errors.New("Divisi penanggung jawab tidak ditemukan atau nonaktif")
	}

	var pic models.User
	if err := h.db.First(&pic, "id = ? AND is_active = ?", req.PICUserID, true).Error; err != nil {
		return "", workYear, time.Time{}, time.Time{}, nil, errors.New("PIC utama tidak ditemukan atau nonaktif")
	}

	startDate, err := time.Parse("2006-01-02", strings.TrimSpace(req.StartDate))
	if err != nil {
		return "", workYear, time.Time{}, time.Time{}, nil, errors.New("Format tanggal mulai harus YYYY-MM-DD")
	}
	endDate, err := time.Parse("2006-01-02", strings.TrimSpace(req.EndDate))
	if err != nil {
		return "", workYear, time.Time{}, time.Time{}, nil, errors.New("Format tanggal selesai harus YYYY-MM-DD")
	}
	if endDate.Before(startDate) {
		return "", workYear, time.Time{}, time.Time{}, nil, errors.New("Tanggal selesai tidak boleh lebih awal dari tanggal mulai")
	}

	// Deduplikasi dan validasi divisi pendukung (BR-02)
	seen := make(map[string]struct{})
	uniqueSupport := make([]string, 0, len(req.SupportingDivisionIDs))
	for _, rawID := range req.SupportingDivisionIDs {
		sid := strings.TrimSpace(rawID)
		if sid == "" {
			continue
		}
		if sid == divisionID {
			return "", workYear, time.Time{}, time.Time{}, nil, errors.New("Divisi pendukung tidak boleh sama dengan divisi penanggung jawab")
		}
		if _, exists := seen[sid]; exists {
			continue
		}
		var supDiv models.Division
		if err := h.db.First(&supDiv, "id = ? AND is_active = ?", sid, true).Error; err != nil {
			return "", workYear, time.Time{}, time.Time{}, nil, errors.New("Salah satu divisi pendukung tidak valid atau nonaktif")
		}
		seen[sid] = struct{}{}
		uniqueSupport = append(uniqueSupport, sid)
	}

	return divisionID, workYear, startDate, endDate, uniqueSupport, nil
}

func insertProgramChildren(tx *gorm.DB, programID string, supportIDs []string, members []memberInput, budgets []budgetInput) error {
	if len(supportIDs) > 0 {
		rows := make([]models.ProgramSupportingDivision, 0, len(supportIDs))
		for _, sid := range supportIDs {
			rows = append(rows, models.ProgramSupportingDivision{
				ProgramID:  programID,
				DivisionID: sid,
			})
		}
		if err := tx.Create(&rows).Error; err != nil {
			return err
		}
	}

	if len(members) > 0 {
		rows := make([]models.ProgramMember, 0, len(members))
		for _, m := range members {
			var uid *string
			if m.UserID != nil && strings.TrimSpace(*m.UserID) != "" {
				trimmed := strings.TrimSpace(*m.UserID)
				uid = &trimmed
			}
			rows = append(rows, models.ProgramMember{
				ProgramID:     programID,
				UserID:        uid,
				MemberName:    strings.TrimSpace(m.MemberName),
				RoleInProgram: strings.TrimSpace(m.RoleInProgram),
			})
		}
		if err := tx.Create(&rows).Error; err != nil {
			return err
		}
	}

	if len(budgets) > 0 {
		rows := make([]models.ProgramBudget, 0, len(budgets))
		for _, b := range budgets {
			totalAmount := int64(b.Quantity) * b.UnitPrice
			rows = append(rows, models.ProgramBudget{
				ProgramID:   programID,
				ItemName:    strings.TrimSpace(b.ItemName),
				Description: strings.TrimSpace(b.Description),
				Quantity:    b.Quantity,
				Unit:        strings.TrimSpace(b.Unit),
				UnitPrice:   b.UnitPrice,
				TotalAmount: totalAmount,
			})
		}
		if err := tx.Create(&rows).Error; err != nil {
			return err
		}
	}

	return nil
}

func (h *Handler) CreateProgram(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	var req programUpsertRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data Program Amal Solih atau rincian anggaran tidak valid"})
		return
	}

	divisionID, workYear, startDate, endDate, uniqueSupport, valErr := h.validateAndBuildPayload(user, &req)
	if valErr != nil {
		if errors.Is(valErr, workyear.ErrReadOnly) {
			c.JSON(http.StatusForbidden, gin.H{"error": valErr.Error()})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": valErr.Error()})
		return
	}

	var created models.Program
	err = h.db.Transaction(func(tx *gorm.DB) error {
		code, codeErr := h.generateProgramCode(tx, workYear.Year)
		if codeErr != nil {
			return codeErr
		}

		program := models.Program{
			Code:            code,
			Name:            strings.TrimSpace(req.Name),
			Description:     strings.TrimSpace(req.Description),
			Objective:       strings.TrimSpace(req.Objective),
			WorkYearID:      workYear.ID,
			DivisionID:      divisionID,
			PICUserID:       req.PICUserID,
			StartDate:       startDate,
			EndDate:         endDate,
			TargetAudience:  strings.TrimSpace(req.TargetAudience),
			ExpectedOutput:  strings.TrimSpace(req.ExpectedOutput),
			Status:          "draft",
			ProgressPercent: 0,
			CreatedBy:       user.ID,
		}

		if err := tx.Create(&program).Error; err != nil {
			return err
		}

		if err := insertProgramChildren(tx, program.ID, uniqueSupport, req.Members, req.Budgets); err != nil {
			return err
		}

		created = program
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan Program Amal Solih"})
		return
	}

	h.preloadProgram(h.db).First(&created, "id = ?", created.ID)
	populateTotalBudget(&created)
	audit.Record(h.db, c, "program.created", "program", created.ID, nil, created)

	c.JSON(http.StatusCreated, gin.H{
		"message": "Draft Program Amal Solih berhasil dibuat",
		"data":    created,
	})
}

func (h *Handler) UpdateProgram(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	var program models.Program
	if err := h.preloadProgram(h.db).First(&program, "id = ?", c.Param("id")).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat Program Amal Solih"})
		return
	}

	if !canMutateProgram(user, &program) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak berhak mengubah Program Amal Solih ini"})
		return
	}

	if program.IsArchived {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan dan tidak dapat diubah"})
		return
	}

	if err := workyear.EnsureWorkYearWritable(&program.WorkYear); err != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
		return
	}

	if program.Status != "draft" && program.Status != "revision" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih hanya dapat diubah saat berstatus Draft atau Perlu Revisi"})
		return
	}

	var req programUpsertRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data Program Amal Solih atau rincian anggaran tidak valid"})
		return
	}

	divisionID, workYear, startDate, endDate, uniqueSupport, valErr := h.validateAndBuildPayload(user, &req)
	if valErr != nil {
		if errors.Is(valErr, workyear.ErrReadOnly) {
			c.JSON(http.StatusForbidden, gin.H{"error": valErr.Error()})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": valErr.Error()})
		return
	}

	before := program
	populateTotalBudget(&before)

	err = h.db.Transaction(func(tx *gorm.DB) error {
		updates := map[string]any{
			"name":            strings.TrimSpace(req.Name),
			"description":     strings.TrimSpace(req.Description),
			"objective":       strings.TrimSpace(req.Objective),
			"work_year_id":    workYear.ID,
			"division_id":     divisionID,
			"pic_user_id":     req.PICUserID,
			"start_date":      startDate,
			"end_date":        endDate,
			"target_audience": strings.TrimSpace(req.TargetAudience),
			"expected_output": strings.TrimSpace(req.ExpectedOutput),
			"updated_at":      time.Now(),
		}

		if err := tx.Model(&models.Program{}).Where("id = ?", program.ID).Updates(updates).Error; err != nil {
			return err
		}

		if err := tx.Where("program_id = ?", program.ID).Delete(&models.ProgramSupportingDivision{}).Error; err != nil {
			return err
		}
		if err := tx.Where("program_id = ?", program.ID).Delete(&models.ProgramMember{}).Error; err != nil {
			return err
		}
		if err := tx.Where("program_id = ?", program.ID).Delete(&models.ProgramBudget{}).Error; err != nil {
			return err
		}

		return insertProgramChildren(tx, program.ID, uniqueSupport, req.Members, req.Budgets)
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui Program Amal Solih"})
		return
	}

	var updated models.Program
	h.preloadProgram(h.db).First(&updated, "id = ?", program.ID)
	populateTotalBudget(&updated)
	audit.Record(h.db, c, "program.updated", "program", updated.ID, before, updated)

	c.JSON(http.StatusOK, gin.H{
		"message": "Program Amal Solih berhasil diperbarui",
		"data":    updated,
	})
}

func (h *Handler) DeleteProgram(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	var program models.Program
	if err := h.preloadProgram(h.db).First(&program, "id = ?", c.Param("id")).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat Program Amal Solih"})
		return
	}

	if !canMutateProgram(user, &program) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak berhak menghapus Program Amal Solih ini"})
		return
	}

	if program.IsArchived {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih yang diarsipkan tidak dapat dihapus"})
		return
	}

	if err := workyear.EnsureWorkYearWritable(&program.WorkYear); err != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
		return
	}

	if program.Status != "draft" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Hanya Program Amal Solih berstatus Draft yang dapat dihapus"})
		return
	}

	before := program
	populateTotalBudget(&before)

	if err := h.db.Delete(&program).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus Program Amal Solih"})
		return
	}

	audit.Record(h.db, c, "program.deleted", "program", before.ID, before, nil)
	c.JSON(http.StatusOK, gin.H{"message": "Draft Program Amal Solih berhasil dihapus"})
}

func (h *Handler) SubmitProgram(c *gin.Context) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	var program models.Program
	if err := h.preloadProgram(h.db).First(&program, "id = ?", c.Param("id")).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat Program Amal Solih"})
		return
	}

	if !canMutateProgram(user, &program) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak berhak mengajukan Program Amal Solih ini"})
		return
	}

	if program.IsArchived {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih sudah diarsipkan dan tidak dapat diajukan"})
		return
	}

	if err := workyear.EnsureWorkYearWritable(&program.WorkYear); err != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
		return
	}

	if program.Status != "draft" && program.Status != "revision" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Program Amal Solih hanya dapat diajukan dari status Draft atau Perlu Revisi"})
		return
	}

	before := gin.H{"status": program.Status, "submitted_at": program.SubmittedAt}
	now := time.Now()

	if err := h.db.Model(&models.Program{}).Where("id = ?", program.ID).Updates(map[string]any{
		"status":       "submitted",
		"submitted_at": now,
		"updated_at":   now,
	}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengajukan Program Amal Solih"})
		return
	}

	program.Status = "submitted"
	program.SubmittedAt = &now
	populateTotalBudget(&program)

	audit.Record(h.db, c, "program.submitted", "program", program.ID, before, gin.H{
		"status":       program.Status,
		"submitted_at": program.SubmittedAt,
	})

	c.JSON(http.StatusOK, gin.H{
		"message": "Program Amal Solih berhasil diajukan untuk persetujuan Keimaman",
		"data":    program,
	})
}

type archiveProgramRequest struct {
	IsArchived *bool `json:"is_archived" binding:"required"`
}

func (h *Handler) ArchiveProgram(c *gin.Context) {
	if _, err := h.getCurrentUser(c); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	var req archiveProgramRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.IsArchived == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Field is_archived (boolean) wajib diisi"})
		return
	}

	targetArchived := *req.IsArchived
	programID := strings.TrimSpace(c.Param("id"))
	errNotFound := errors.New("program tidak ditemukan")
	unchanged := false
	now := time.Now()

	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		var program models.Program
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&program, "id = ?", programID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errNotFound
			}
			return err
		}

		if program.IsArchived == targetArchived {
			unchanged = true
			return nil
		}

		before := gin.H{
			"code":        program.Code,
			"name":        program.Name,
			"status":      program.Status,
			"is_archived": program.IsArchived,
		}

		if err := tx.Model(&models.Program{}).Where("id = ?", program.ID).Updates(map[string]any{
			"is_archived": targetArchived,
			"updated_at":  now,
		}).Error; err != nil {
			return err
		}

		action := "program.archived"
		if !targetArchived {
			action = "program.unarchived"
		}
		after := gin.H{
			"code":        program.Code,
			"name":        program.Name,
			"status":      program.Status,
			"is_archived": targetArchived,
		}
		audit.Record(tx, c, action, "program", program.ID, before, after)
		return nil
	})

	if txErr != nil {
		if errors.Is(txErr, errNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Program Amal Solih tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui status arsip Program Amal Solih"})
		return
	}

	var updated models.Program
	h.preloadProgram(h.db).First(&updated, "id = ?", programID)
	populateTotalBudget(&updated)

	msg := "Program Amal Solih berhasil diarsipkan"
	if !targetArchived {
		msg = "Program Amal Solih berhasil dibuka kembali dari arsip"
	}
	if unchanged {
		if targetArchived {
			msg = "Program Amal Solih sudah berada dalam status arsip"
		} else {
			msg = "Program Amal Solih sudah berstatus aktif"
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"message": msg,
		"data":    updated,
	})
}
