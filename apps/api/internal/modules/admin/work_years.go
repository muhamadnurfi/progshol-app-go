package admin

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/audit"
	"gorm.io/gorm"
)

type createWorkYearRequest struct {
	Year int16 `json:"year" binding:"required,gte=2020,lte=2100"`
}

func (h *Handler) ListWorkYears(c *gin.Context) {
	var years []models.WorkYear
	if err := h.db.Order("year DESC").Find(&years).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data tahun amal solih"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": years})
}

func (h *Handler) CreateWorkYear(c *gin.Context) {
	var req createWorkYearRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tahun harus di antara 2020 sampai 2100"})
		return
	}

	wy := models.WorkYear{
		Year:     req.Year,
		IsActive: false,
	}

	if err := h.db.Create(&wy).Error; err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": "Tahun amal solih sudah terdaftar"})
		return
	}

	audit.Record(h.db, c, "work_year.created", "work_year", wy.ID, nil, wy)
	c.JSON(http.StatusCreated, gin.H{"message": "Tahun amal solih berhasil ditambahkan", "data": wy})
}

func (h *Handler) ActivateWorkYear(c *gin.Context) {
	id := c.Param("id")
	var target models.WorkYear
	if err := h.db.First(&target, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Tahun amal solih tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data tahun amal solih"})
		return
	}

	if target.IsActive {
		c.JSON(http.StatusOK, gin.H{"message": "Tahun amal solih sudah berstatus aktif", "data": target})
		return
	}

	before := target
	err := h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&models.WorkYear{}).Where("is_active = ?", true).Update("is_active", false).Error; err != nil {
			return err
		}
		if err := tx.Model(&target).Update("is_active", true).Error; err != nil {
			return err
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengaktifkan tahun amal solih"})
		return
	}

	target.IsActive = true
	audit.Record(h.db, c, "work_year.activated", "work_year", target.ID, before, target)
	c.JSON(http.StatusOK, gin.H{"message": "Tahun amal solih aktif berhasil diganti", "data": target})
}
