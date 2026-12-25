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
	Username   *string `json:"username"`
	Password   string  `json:"password" binding:"required,min=8"`
	RoleID     string  `json:"role_id" binding:"required,uuid"`
	DivisionID *string `json:"division_id"`
}

type updateUserRequest struct {
	Name       string  `json:"name" binding:"required,min=2,max=150"`
	Email      string  `json:"email" binding:"required,email,max=150"`
	Username   *string `json:"username"`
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

func normalizeAndValidateUsername(raw *string) (*string, error) {
	if raw == nil {
		return nil, nil
	}
	trimmed := strings.TrimSpace(*raw)
	if trimmed == "" {
		return nil, nil
	}

	normalized := strings.ToLower(trimmed)
	if len(normalized) < 3 || len(normalized) > 50 {
		return nil, errors.New("Username harus terdiri dari 3 hingga 50 karakter")
	}

	for i := 0; i < len(normalized); i++ {
		ch := normalized[i]
		isLower := ch >= 'a' && ch <= 'z'
		isDigit := ch >= '0' && ch <= '9'
		isAllowedPunct := ch == '.' || ch == '_' || ch == '-'
		if !isLower && !isDigit && !isAllowedPunct {
			return nil, errors.New("Username tidak boleh mengandung spasi dan hanya boleh berisi huruf, angka, titik (.), garis bawah (_), atau tanda hubung (-)")
		}
	}

	return &normalized, nil
}

func (h *Handler) ListUsers(c *gin.Context) {
	query := h.db.Preload("Role").Preload("Division").Order("created_at DESC")

	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		query = query.Where("name ILIKE ? OR email ILIKE ? OR COALESCE(username, '') ILIKE ?", like, like, like)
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

	username, err := normalizeAndValidateUsername(req.Username)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	email := strings.TrimSpace(strings.ToLower(req.Email))

	var emailCount int64
	if err := h.db.Model(&models.User{}).Where("LOWER(email) = ?", email).Count(&emailCount).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memvalidasi keunikan email"})
		return
	}
	if emailCount > 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "Email sudah digunakan oleh pengguna lain"})
		return
	}

	if username != nil {
		var usernameCount int64
		if err := h.db.Model(&models.User{}).Where("LOWER(username) = ?", *username).Count(&usernameCount).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memvalidasi keunikan username"})
			return
		}
		if usernameCount > 0 {
			c.JSON(http.StatusConflict, gin.H{"error": "Username sudah digunakan oleh pengguna lain"})
			return
		}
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
		Email:        email,
		Username:     username,
		PasswordHash: string(hash),
		RoleID:       role.ID,
		DivisionID:   divID,
		IsActive:     true,
	}

	if err := h.db.Create(&user).Error; err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "username") {
			c.JSON(http.StatusConflict, gin.H{"error": "Username sudah digunakan oleh pengguna lain"})
			return
		}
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

	username, err := normalizeAndValidateUsername(req.Username)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	email := strings.TrimSpace(strings.ToLower(req.Email))

	var emailCount int64
	if err := h.db.Model(&models.User{}).Where("LOWER(email) = ? AND id <> ?", email, user.ID).Count(&emailCount).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memvalidasi keunikan email"})
		return
	}
	if emailCount > 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "Email sudah digunakan oleh pengguna lain"})
		return
	}

	if username != nil {
		var usernameCount int64
		if err := h.db.Model(&models.User{}).Where("LOWER(username) = ? AND id <> ?", *username, user.ID).Count(&usernameCount).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memvalidasi keunikan username"})
			return
		}
		if usernameCount > 0 {
			c.JSON(http.StatusConflict, gin.H{"error": "Username sudah digunakan oleh pengguna lain"})
			return
		}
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
	user.Email = email
	user.Username = username
	user.RoleID = role.ID
	user.DivisionID = divID

	if err := h.db.Model(&user).Select("name", "email", "username", "role_id", "division_id", "updated_at").Updates(&user).Error; err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "username") {
			c.JSON(http.StatusConflict, gin.H{"error": "Username sudah digunakan oleh pengguna lain"})
			return
		}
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
