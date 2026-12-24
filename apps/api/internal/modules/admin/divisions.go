package admin

import (
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/audit"
	"gorm.io/gorm"
)

type divisionRequest struct {
	Code        string `json:"code" binding:"required,min=2,max=50"`
	Name        string `json:"name" binding:"required,min=2,max=100"`
	Description string `json:"description"`
}

type statusRequest struct {
	IsActive *bool `json:"is_active" binding:"required"`
}

func (h *Handler) ListDivisions(c *gin.Context) {
	var divisions []models.Division
	if err := h.db.Order("name ASC").Find(&divisions).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data divisi"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": divisions})
}

func (h *Handler) CreateDivision(c *gin.Context) {
	var req divisionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data divisi tidak valid"})
		return
	}

	div := models.Division{
		Code:        strings.TrimSpace(strings.ToLower(req.Code)),
		Name:        strings.TrimSpace(req.Name),
		Description: strings.TrimSpace(req.Description),
		IsActive:    true,
	}

	if err := h.db.Create(&div).Error; err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": "Kode atau nama divisi sudah terdaftar"})
		return
	}

	audit.Record(h.db, c, "division.created", "division", div.ID, nil, div)
	c.JSON(http.StatusCreated, gin.H{"message": "Divisi berhasil dibuat", "data": div})
}

func (h *Handler) UpdateDivision(c *gin.Context) {
	id := c.Param("id")
	var div models.Division
	if err := h.db.First(&div, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Divisi tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data divisi"})
		return
	}

	var req divisionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data divisi tidak valid"})
		return
	}

	before := div
	div.Code = strings.TrimSpace(strings.ToLower(req.Code))
	div.Name = strings.TrimSpace(req.Name)
	div.Description = strings.TrimSpace(req.Description)

	if err := h.db.Save(&div).Error; err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": "Kode atau nama divisi sudah digunakan"})
		return
	}

	audit.Record(h.db, c, "division.updated", "division", div.ID, before, div)
	c.JSON(http.StatusOK, gin.H{"message": "Divisi berhasil diperbarui", "data": div})
}

func (h *Handler) UpdateDivisionStatus(c *gin.Context) {
	id := c.Param("id")
	var div models.Division
	if err := h.db.First(&div, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Divisi tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data divisi"})
		return
	}

	var req statusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Field is_active wajib diisi"})
		return
	}

	before := div
	div.IsActive = *req.IsActive
	if err := h.db.Save(&div).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui status divisi"})
		return
	}

	audit.Record(h.db, c, "division.status_updated", "division", div.ID, before, div)
	c.JSON(http.StatusOK, gin.H{"message": "Status divisi diperbarui", "data": div})
}
