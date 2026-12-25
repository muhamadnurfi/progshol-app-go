package reports

import (
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/exporter"
	"gorm.io/gorm"
)

const (
	ReportTypePrograms      = "programs"
	ReportTypeBudgets       = "budgets"
	ReportTypeRealizations  = "realizations"
	ReportTypeEvaluations   = "evaluations"
	ReportTypeAnnualSummary = "annual_summary"

	FormatJSON = "json"
	FormatXLSX = "xlsx"
	FormatPDF  = "pdf"
)

var (
	uuidRegex = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

	validProgramStatuses = []string{
		"draft", "submitted", "revision", "approved", "in_progress", "completed", "rejected",
	}
	keuanganAllowedStatuses = []string{
		"approved", "in_progress", "completed",
	}
	validEvaluationStatuses = []string{
		"not_evaluated", "in_progress", "completed",
	}
)

type httpError struct {
	Status  int
	Message string
}

type ParsedFilter struct {
	ReportType          string
	Format              string
	SelectedWorkYear    *models.WorkYear
	WorkYearID          string
	WorkYearLabel       string
	WorkYearFileSlug    string
	EffectiveDivisionID string
	DivisionName        string
	ProgramID           string
	ProgramLabel        string
	Status              string
	StartDate           *time.Time
	EndDate             *time.Time
	StartDateRaw        string
	EndDateRaw          string
	EvaluationStatus    string
	IncludeArchived     bool
}

func (f *ParsedFilter) toAppliedFilters() AppliedFilters {
	return AppliedFilters{
		WorkYearID:       f.WorkYearID,
		WorkYearLabel:    f.WorkYearLabel,
		DivisionID:       f.EffectiveDivisionID,
		DivisionName:     f.DivisionName,
		ProgramID:        f.ProgramID,
		ProgramLabel:     f.ProgramLabel,
		Status:           f.Status,
		StartDate:        f.StartDateRaw,
		EndDate:          f.EndDateRaw,
		EvaluationStatus: f.EvaluationStatus,
		IncludeArchived:  f.IncludeArchived,
	}
}

func (f *ParsedFilter) toMetadataEntries() []exporter.MetaEntry {
	entries := []exporter.MetaEntry{
		{Label: "Tahun Amal Solih", Value: f.WorkYearLabel},
		{Label: "Divisi", Value: f.DivisionName},
	}

	if f.ProgramLabel != "" {
		entries = append(entries, exporter.MetaEntry{Label: "Program", Value: f.ProgramLabel})
	}
	if f.Status != "" {
		entries = append(entries, exporter.MetaEntry{Label: "Status Program", Value: programStatusLabel(f.Status)})
	}
	if f.EvaluationStatus != "" {
		entries = append(entries, exporter.MetaEntry{Label: "Status Evaluasi", Value: evaluationStatusLabel(f.EvaluationStatus)})
	}
	if f.StartDate != nil || f.EndDate != nil {
		startStr := "Awal"
		endStr := "Sekarang"
		if f.StartDate != nil {
			startStr = exporter.FormatDateID(*f.StartDate)
		}
		if f.EndDate != nil {
			endStr = exporter.FormatDateID(*f.EndDate)
		}
		entries = append(entries, exporter.MetaEntry{Label: "Rentang Tanggal", Value: fmt.Sprintf("%s s.d. %s", startStr, endStr)})
	}
	archiveText := "Tidak (Hanya Program Aktif)"
	if f.IncludeArchived {
		archiveText = "Ya (Termasuk Program Arsip)"
	}
	entries = append(entries, exporter.MetaEntry{Label: "Sertakan Arsip", Value: archiveText})
	return entries
}

func isValidUUID(id string) bool {
	return uuidRegex.MatchString(strings.TrimSpace(id))
}

func parseFormatParam(raw string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "", FormatJSON:
		return FormatJSON, nil
	case FormatXLSX:
		return FormatXLSX, nil
	case FormatPDF:
		return FormatPDF, nil
	default:
		return "", errors.New("Parameter format harus bernilai json, xlsx, atau pdf")
	}
}

func parseIncludeArchivedParam(raw string) (bool, error) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "", "false", "0":
		return false, nil
	case "true", "1":
		return true, nil
	default:
		return false, errors.New("Parameter include_archived harus bernilai true atau false")
	}
}

func canAccessReport(user *models.User, reportType string) bool {
	if user == nil {
		return false
	}
	switch user.Role.Code {
	case "admin", "keimaman", "keuangan":
		return true
	case "divisi":
		return reportType != ReportTypeAnnualSummary
	default:
		return false
	}
}

func isKeuanganAllowedStatus(status string) bool {
	return slices.Contains(keuanganAllowedStatuses, status)
}

// enforceDivisionScope mengunci role divisi ke division_id miliknya sendiri dan menolak upaya override.
func enforceDivisionScope(user *models.User, requestedDivisionID string) (string, *httpError) {
	reqDiv := strings.TrimSpace(requestedDivisionID)

	if user.Role.Code == "divisi" {
		if user.DivisionID == nil || strings.TrimSpace(*user.DivisionID) == "" {
			return "", &httpError{
				Status:  http.StatusForbidden,
				Message: "Akun divisi Anda belum terhubung ke divisi aktif; hubungi Admin",
			}
		}
		ownDiv := strings.TrimSpace(*user.DivisionID)
		if reqDiv != "" {
			if !isValidUUID(reqDiv) {
				return "", &httpError{
					Status:  http.StatusBadRequest,
					Message: "Filter division_id tidak valid",
				}
			}
			if !strings.EqualFold(reqDiv, ownDiv) {
				return "", &httpError{
					Status:  http.StatusForbidden,
					Message: "Role divisi hanya diizinkan mengakses laporan divisinya sendiri",
				}
			}
		}
		return ownDiv, nil
	}

	if reqDiv != "" && !isValidUUID(reqDiv) {
		return "", &httpError{
			Status:  http.StatusBadRequest,
			Message: "Filter division_id tidak valid",
		}
	}
	return reqDiv, nil
}

func validateProgramScopeAccess(user *models.User, program *models.Program) *httpError {
	if user.Role.Code == "divisi" {
		if user.DivisionID == nil || !strings.EqualFold(program.DivisionID, strings.TrimSpace(*user.DivisionID)) {
			return &httpError{
				Status:  http.StatusForbidden,
				Message: "Anda tidak memiliki akses ke laporan Program Amal Solih divisi lain",
			}
		}
	}
	if user.Role.Code == "keuangan" && !isKeuanganAllowedStatus(program.Status) {
		return &httpError{
			Status:  http.StatusForbidden,
			Message: "Role Keuangan hanya dapat mengakses laporan program yang telah disetujui, berjalan, atau selesai",
		}
	}
	return nil
}

func parseReportFilter(db *gorm.DB, c *gin.Context, user *models.User, reportType string) (*ParsedFilter, *httpError) {
	if !canAccessReport(user, reportType) {
		return nil, &httpError{
			Status:  http.StatusForbidden,
			Message: "Anda tidak memiliki hak akses untuk jenis laporan ini",
		}
	}

	format, err := parseFormatParam(c.Query("format"))
	if err != nil {
		return nil, &httpError{Status: http.StatusBadRequest, Message: err.Error()}
	}

	includeArchived, err := parseIncludeArchivedParam(c.Query("include_archived"))
	if err != nil {
		return nil, &httpError{Status: http.StatusBadRequest, Message: err.Error()}
	}

	status := strings.ToLower(strings.TrimSpace(c.Query("status")))
	if status != "" {
		if !slices.Contains(validProgramStatuses, status) {
			return nil, &httpError{
				Status:  http.StatusBadRequest,
				Message: "Filter status tidak valid",
			}
		}
		if user.Role.Code == "keuangan" && !isKeuanganAllowedStatus(status) {
			return nil, &httpError{
				Status:  http.StatusForbidden,
				Message: "Role Keuangan hanya dapat mengakses laporan program berstatus approved, in_progress, atau completed",
			}
		}
	}

	evalStatus := strings.ToLower(strings.TrimSpace(c.Query("evaluation_status")))
	if evalStatus != "" && !slices.Contains(validEvaluationStatuses, evalStatus) {
		return nil, &httpError{
			Status:  http.StatusBadRequest,
			Message: "Filter evaluation_status harus not_evaluated, in_progress, atau completed",
		}
	}

	startRaw := strings.TrimSpace(c.Query("start_date"))
	endRaw := strings.TrimSpace(c.Query("end_date"))
	var startDate, endDate *time.Time
	if startRaw != "" {
		t, parseErr := time.Parse("2006-01-02", startRaw)
		if parseErr != nil {
			return nil, &httpError{Status: http.StatusBadRequest, Message: "Format start_date harus YYYY-MM-DD"}
		}
		startDate = &t
	}
	if endRaw != "" {
		t, parseErr := time.Parse("2006-01-02", endRaw)
		if parseErr != nil {
			return nil, &httpError{Status: http.StatusBadRequest, Message: "Format end_date harus YYYY-MM-DD"}
		}
		endDate = &t
	}
	if startDate != nil && endDate != nil && startDate.After(*endDate) {
		return nil, &httpError{Status: http.StatusBadRequest, Message: "Tanggal mulai (start_date) tidak boleh melebihi tanggal selesai (end_date)"}
	}

	// Default semua laporan ke Tahun Amal Solih aktif jika work_year_id kosong;
	// kirim work_year_id=all untuk lintas tahun. Fallback aman jika belum ada tahun aktif.
	workYearParam := strings.TrimSpace(c.Query("work_year_id"))
	var selectedWY *models.WorkYear
	workYearID := ""
	workYearLabel := "Semua Tahun"
	workYearFileSlug := "semua-tahun"

	switch strings.ToLower(workYearParam) {
	case "all":
		workYearID = "all"
		workYearLabel = "Semua Tahun"
		workYearFileSlug = "semua-tahun"
	case "":
		var activeWY models.WorkYear
		err := db.Where("is_active = ?", true).Order("year DESC").First(&activeWY).Error
		if err == nil {
			selectedWY = &activeWY
			workYearID = activeWY.ID
			workYearLabel = fmt.Sprintf("%d (Aktif)", activeWY.Year)
			workYearFileSlug = fmt.Sprintf("%d", activeWY.Year)
		} else if errors.Is(err, gorm.ErrRecordNotFound) {
			workYearID = "all"
			workYearLabel = "Semua Tahun (Belum ada tahun aktif)"
			workYearFileSlug = "semua-tahun"
		} else {
			return nil, &httpError{Status: http.StatusInternalServerError, Message: "Gagal memuat Tahun Amal Solih aktif"}
		}
	default:
		if !isValidUUID(workYearParam) {
			return nil, &httpError{Status: http.StatusBadRequest, Message: "Filter work_year_id tidak valid"}
		}
		var wy models.WorkYear
		if err := db.First(&wy, "id = ?", workYearParam).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, &httpError{Status: http.StatusNotFound, Message: "Tahun Amal Solih tidak ditemukan"}
			}
			return nil, &httpError{Status: http.StatusInternalServerError, Message: "Gagal memuat Tahun Amal Solih"}
		}
		selectedWY = &wy
		workYearID = wy.ID
		workYearLabel = fmt.Sprintf("%d", wy.Year)
		if wy.IsActive {
			workYearLabel += " (Aktif)"
		}
		workYearFileSlug = fmt.Sprintf("%d", wy.Year)
	}

	// RBAC Divisi
	effectiveDivID, divErr := enforceDivisionScope(user, c.Query("division_id"))
	if divErr != nil {
		return nil, divErr
	}

	divisionName := "Semua Divisi"
	if effectiveDivID != "" {
		if user.Division != nil && strings.EqualFold(user.Division.ID, effectiveDivID) {
			divisionName = user.Division.Name
		} else {
			var div models.Division
			if err := db.First(&div, "id = ?", effectiveDivID).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return nil, &httpError{Status: http.StatusNotFound, Message: "Divisi tidak ditemukan"}
				}
				return nil, &httpError{Status: http.StatusInternalServerError, Message: "Gagal memuat data divisi"}
			}
			divisionName = div.Name
		}
	}

	// Validasi program_id (termasuk cek kepemilikan divisi & aturan keuangan)
	programID := strings.TrimSpace(c.Query("program_id"))
	programLabel := ""
	if programID != "" {
		if !isValidUUID(programID) {
			return nil, &httpError{Status: http.StatusBadRequest, Message: "Filter program_id tidak valid"}
		}
		var prog models.Program
		if err := db.First(&prog, "id = ?", programID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, &httpError{Status: http.StatusNotFound, Message: "Program Amal Solih tidak ditemukan"}
			}
			return nil, &httpError{Status: http.StatusInternalServerError, Message: "Gagal memuat data Program Amal Solih"}
		}
		if accessErr := validateProgramScopeAccess(user, &prog); accessErr != nil {
			return nil, accessErr
		}
		programLabel = fmt.Sprintf("%s - %s", prog.Code, prog.Name)
	}

	return &ParsedFilter{
		ReportType:          reportType,
		Format:              format,
		SelectedWorkYear:    selectedWY,
		WorkYearID:          workYearID,
		WorkYearLabel:       workYearLabel,
		WorkYearFileSlug:    workYearFileSlug,
		EffectiveDivisionID: effectiveDivID,
		DivisionName:        divisionName,
		ProgramID:           programID,
		ProgramLabel:        programLabel,
		Status:              status,
		StartDate:           startDate,
		EndDate:             endDate,
		StartDateRaw:        startRaw,
		EndDateRaw:          endRaw,
		EvaluationStatus:    evalStatus,
		IncludeArchived:     includeArchived,
	}, nil
}

func programStatusLabel(status string) string {
	switch status {
	case "draft":
		return "Draft"
	case "submitted":
		return "Diajukan"
	case "revision":
		return "Revisi"
	case "approved":
		return "Disetujui"
	case "in_progress":
		return "Berjalan"
	case "completed":
		return "Selesai"
	case "rejected":
		return "Ditolak"
	default:
		return status
	}
}

func evaluationStatusLabel(status string) string {
	switch status {
	case "not_evaluated", "":
		return "Belum Dievaluasi"
	case "in_progress":
		return "Dalam Proses"
	case "completed":
		return "Selesai Dievaluasi"
	default:
		return status
	}
}

func revisionStatusLabel(status string) string {
	switch status {
	case "pending":
		return "Menunggu Persetujuan"
	case "approved":
		return "Disetujui"
	case "rejected":
		return "Ditolak"
	default:
		return status
	}
}
