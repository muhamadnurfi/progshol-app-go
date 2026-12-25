package reports

import (
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/middleware"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/audit"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/exporter"
	jwtpkg "github.com/muhamadnurfi/progshol-app/api/internal/pkg/jwt"
	"gorm.io/gorm"
)

const (
	xlsxContentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
	pdfContentType  = "application/pdf"
)

type Handler struct {
	db      *gorm.DB
	service *Service
}

func NewHandler(db *gorm.DB) *Handler {
	return &Handler{
		db:      db,
		service: NewService(db),
	}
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

// GetProgramsReport melayani Laporan Program Amal Solih (JSON preview, XLSX, atau PDF)
func (h *Handler) GetProgramsReport(c *gin.Context) {
	h.handleReport(c, ReportTypePrograms, "laporan-program", h.service.BuildProgramsReport)
}

// GetBudgetsReport melayani Laporan Anggaran & Revisi Anggaran (JSON preview, XLSX, atau PDF)
func (h *Handler) GetBudgetsReport(c *gin.Context) {
	h.handleReport(c, ReportTypeBudgets, "laporan-anggaran", h.service.BuildBudgetsReport)
}

// GetRealizationsReport melayani Laporan Realisasi Pengeluaran (JSON preview, XLSX, atau PDF)
func (h *Handler) GetRealizationsReport(c *gin.Context) {
	h.handleReport(c, ReportTypeRealizations, "laporan-realisasi", h.service.BuildRealizationsReport)
}

// GetEvaluationsReport melayani Laporan Evaluasi Program (JSON preview, XLSX, atau PDF)
func (h *Handler) GetEvaluationsReport(c *gin.Context) {
	h.handleReport(c, ReportTypeEvaluations, "laporan-evaluasi", h.service.BuildEvaluationsReport)
}

// GetAnnualSummaryReport melayani Laporan Ringkasan Tahunan (KHUSUS admin, keimaman, keuangan)
func (h *Handler) GetAnnualSummaryReport(c *gin.Context) {
	h.handleReport(c, ReportTypeAnnualSummary, "ringkasan-tahunan", h.service.BuildAnnualSummaryReport)
}

type reportBuilderFunc func(f *ParsedFilter, user *models.User, now time.Time) (ReportEnvelope, exporter.ReportDocument, int, error)

func (h *Handler) handleReport(c *gin.Context, reportType, fileSlug string, build reportBuilderFunc) {
	user, err := h.getCurrentUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	filter, filterErr := parseReportFilter(h.db, c, user, reportType)
	if filterErr != nil {
		c.JSON(filterErr.Status, gin.H{"error": filterErr.Message})
		return
	}

	now := time.Now().In(exporter.WIBZone)
	envelope, doc, rowCount, buildErr := build(filter, user, now)
	if buildErr != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyusun data laporan"})
		return
	}

	switch filter.Format {
	case FormatJSON:
		c.JSON(http.StatusOK, gin.H{"data": envelope})

	case FormatXLSX:
		payload, genErr := exporter.GenerateXLSX(doc)
		if genErr != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghasilkan file Excel (.xlsx)"})
			return
		}
		filename := exporter.BuildFilename(fileSlug, filter.WorkYearFileSlug, now, "xlsx")
		h.recordExportAudit(c, filter, filename, rowCount)
		writeDownloadResponse(c, xlsxContentType, filename, payload)

	case FormatPDF:
		payload, genErr := exporter.GeneratePDF(doc)
		if genErr != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghasilkan file PDF (.pdf)"})
			return
		}
		filename := exporter.BuildFilename(fileSlug, filter.WorkYearFileSlug, now, "pdf")
		h.recordExportAudit(c, filter, filename, rowCount)
		writeDownloadResponse(c, pdfContentType, filename, payload)
	}
}

func (h *Handler) recordExportAudit(c *gin.Context, filter *ParsedFilter, filename string, rowCount int) {
	audit.Record(h.db, c, "report.exported", "report", "", nil, gin.H{
		"report_type": filter.ReportType,
		"format":      filter.Format,
		"filename":    filename,
		"row_count":   rowCount,
		"filters":     filter.toAppliedFilters(),
	})
}

func writeDownloadResponse(c *gin.Context, contentType, filename string, data []byte) {
	c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	c.Header("X-Content-Type-Options", "nosniff")
	c.Header("Cache-Control", "no-store")
	c.Data(http.StatusOK, contentType, data)
}
