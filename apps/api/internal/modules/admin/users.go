package admin

import (
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/middleware"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/audit"
	jwtpkg "github.com/muhamadnurfi/progshol-app/api/internal/pkg/jwt"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type createUserRequest struct {
	Name       string  `json:"name" binding:"required,min=2,max=150"`
	Email      string  `json:"email" binding:"required,email,max=150"`
	Password   string  `json:"password" binding:"required,min=8"`
	RoleID     string  `json:"role_id" binding:"required,uuid"`
	DivisionID *string `json:"division_id"`
}

type updateUserRequest struct {
	Name       string  `json:"name" binding:"required,min=2,max=150"`
	Email      string  `json:"email" binding:"required,email,max=150"`
	RoleID     string  `json:"role_id" binding:"required,uuid"`
	DivisionID *string `json:"division_id"`
}

type resetPasswordRequest struct {
	NewPassword string `json:"new_password" binding:"required,min=8"`
}

func normalizeDivisionID(divID *string) *string {
	if divID == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*divID)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func (h *Handler) ListUsers(c *gin.Context) {
	query := h.db.Preload("Role").Preload("Division").Order("created_at DESC")

	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		query = query.Where("name ILIKE ? OR email ILIKE ?", like, like)
	}
	if roleID := strings.TrimSpace(c.Query("role_id")); roleID != "" {
		query = query.Where("role_id = ?", roleID)
	}
	if divisionID := strings.TrimSpace(c.Query("division_id")); divisionID != "" {
		query = query.Where("division_id = ?", divisionID)
	}
	if isActive := strings.TrimSpace(c.Query("is_active")); isActive == "true" || isActive == "false" {
		query = query.Where("is_active = ?", isActive == "true")
	}

	var users []models.User
	if err := query.Find(&users).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data pengguna"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": users})
}

func (h *Handler) CreateUser(c *gin.Context) {
	var req createUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data pengguna tidak valid (password minimal 8 karakter)"})
		return
	}

	var role models.Role
	if err := h.db.First(&role, "id = ?", req.RoleID).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Role tidak ditemukan"})
		return
	}

	divID := normalizeDivisionID(req.DivisionID)
	if role.Code == "divisi" && divID == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "User dengan role Divisi wajib memilih divisi"})
		return
	}
	if divID != nil {
		var div models.Division
		if err := h.db.First(&div, "id = ?", *divID).Error; err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Divisi tidak ditemukan"})
			return
		}
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengenkripsi password"})
		return
	}

	user := models.User{
		Name:         strings.TrimSpace(req.Name),
		Email:        strings.TrimSpace(strings.ToLower(req.Email)),
		PasswordHash: string(hash),
		RoleID:       role.ID,
		DivisionID:   divID,
		IsActive:     true,
	}

	if err := h.db.Create(&user).Error; err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": "Email sudah digunakan oleh pengguna lain"})
		return
	}

	h.db.Preload("Role").Preload("Division").First(&user, "id = ?", user.ID)
	audit.Record(h.db, c, "user.created", "user", user.ID, nil, user)

	c.JSON(http.StatusCreated, gin.H{"message": "Pengguna berhasil dibuat", "data": user})
}

func (h *Handler) UpdateUser(c *gin.Context) {
	id := c.Param("id")
	var user models.User
	if err := h.db.Preload("Role").Preload("Division").First(&user, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Pengguna tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data pengguna"})
		return
	}

	var req updateUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data pengguna tidak valid"})
		return
	}

	var role models.Role
	if err := h.db.First(&role, "id = ?", req.RoleID).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Role tidak ditemukan"})
		return
	}

	divID := normalizeDivisionID(req.DivisionID)
	if role.Code == "divisi" && divID == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "User dengan role Divisi wajib memilih divisi"})
		return
	}
	if divID != nil {
		var div models.Division
		if err := h.db.First(&div, "id = ?", *divID).Error; err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Divisi tidak ditemukan"})
			return
		}
	}

	before := user
	user.Name = strings.TrimSpace(req.Name)
	user.Email = strings.TrimSpace(strings.ToLower(req.Email))
	user.RoleID = role.ID
	user.DivisionID = divID

	if err := h.db.Model(&user).Select("name", "email", "role_id", "division_id", "updated_at").Updates(&user).Error; err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": "Email sudah digunakan oleh pengguna lain"})
		return
	}

	h.db.Preload("Role").Preload("Division").First(&user, "id = ?", user.ID)
	audit.Record(h.db, c, "user.updated", "user", user.ID, before, user)

	c.JSON(http.StatusOK, gin.H{"message": "Data pengguna berhasil diperbarui", "data": user})
}

func (h *Handler) UpdateUserStatus(c *gin.Context) {
	id := c.Param("id")
	claims := c.MustGet(middleware.AuthUserKey).(*jwtpkg.Claims)

	var req statusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Field is_active wajib diisi"})
		return
	}

	if id == claims.UserID && !*req.IsActive {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Anda tidak dapat menonaktifkan akun sendiri"})
		return
	}

	var user models.User
	if err := h.db.First(&user, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Pengguna tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data pengguna"})
		return
	}

	before := user
	user.IsActive = *req.IsActive
	if err := h.db.Model(&user).Update("is_active", user.IsActive).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui status pengguna"})
		return
	}

	audit.Record(h.db, c, "user.status_updated", "user", user.ID, before, user)
	c.JSON(http.StatusOK, gin.H{"message": "Status pengguna diperbarui", "data": user})
}

func (h *Handler) ResetUserPassword(c *gin.Context) {
	id := c.Param("id")

	var req resetPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Password baru minimal 8 karakter"})
		return
	}

	var user models.User
	if err := h.db.First(&user, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Pengguna tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data pengguna"})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengenkripsi password"})
		return
	}

	if err := h.db.Model(&user).Update("password_hash", string(hash)).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mereset password"})
		return
	}

	audit.Record(h.db, c, "user.password_reset", "user", user.ID, nil, gin.H{"reset_for_email": user.Email})
	c.JSON(http.StatusOK, gin.H{"message": "Password pengguna berhasil direset"})
}
