package auth

import (
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/config"
	"github.com/muhamadnurfi/progshol-app/api/internal/middleware"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/audit"
	jwtpkg "github.com/muhamadnurfi/progshol-app/api/internal/pkg/jwt"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

const (
	genericLoginError         = "Email/username atau password salah"
	standardSessionDuration   = 12 * time.Hour
	rememberedSessionDuration = 7 * 24 * time.Hour
)

type Handler struct {
	db  *gorm.DB
	cfg *config.Config
}

func NewHandler(db *gorm.DB, cfg *config.Config) *Handler {
	return &Handler{db: db, cfg: cfg}
}

type loginRequest struct {
	Identifier string `json:"identifier"`
	Email      string `json:"email"` // Kompatibilitas mundur klien/skrip lama
	Password   string `json:"password" binding:"required"`
	RememberMe bool   `json:"remember_me"`
}

func resolveSessionLifetime(rememberMe bool) (tokenDuration time.Duration, cookieMaxAge int) {
	if rememberMe {
		return rememberedSessionDuration, int(rememberedSessionDuration.Seconds())
	}
	// cookieMaxAge = 0 membuat session cookie (tanpa Max-Age/Expires) agar berakhir saat browser ditutup,
	// sementara JWT tetap dibatasi 12 jam sebagai batas keras keamanan.
	return standardSessionDuration, 0
}

type changePasswordRequest struct {
	CurrentPassword string `json:"current_password" binding:"required"`
	NewPassword     string `json:"new_password" binding:"required"`
	ConfirmPassword string `json:"confirm_password" binding:"required"`
}

func resolveLoginIdentifier(req loginRequest) string {
	raw := strings.TrimSpace(req.Identifier)
	if raw == "" {
		raw = strings.TrimSpace(req.Email)
	}
	return strings.ToLower(raw)
}

func validateNewPassword(newPassword, confirmPassword string) string {
	if len(newPassword) < 8 {
		return "Password baru minimal 8 karakter"
	}
	if len([]byte(newPassword)) > 72 {
		return "Password baru maksimal 72 byte"
	}

	var hasLetter, hasDigit bool
	for _, r := range newPassword {
		switch {
		case unicode.IsLetter(r):
			hasLetter = true
		case unicode.IsDigit(r):
			hasDigit = true
		}
	}
	if !hasLetter || !hasDigit {
		return "Password baru harus mengandung kombinasi huruf dan angka"
	}

	if newPassword != confirmPassword {
		return "Konfirmasi password baru tidak cocok"
	}
	return ""
}

func buildLoginAuditMetadata(user models.User, identifier string) gin.H {
	loginVia := "email"
	if user.Username != nil && strings.EqualFold(*user.Username, identifier) {
		loginVia = "username"
	}

	meta := gin.H{
		"email":     user.Email,
		"role":      user.Role.Code,
		"login_via": loginVia,
	}
	if user.Username != nil && *user.Username != "" {
		meta["username"] = *user.Username
	}
	return meta
}

func buildPasswordChangedAuditMetadata(user models.User) gin.H {
	meta := gin.H{
		"email":        user.Email,
		"self_service": true,
	}
	if user.Username != nil && *user.Username != "" {
		meta["username"] = *user.Username
	}
	return meta
}

func extractTokenFromRequest(c *gin.Context) string {
	if tokenStr, err := c.Cookie(middleware.AccessTokenCookie); err == nil && tokenStr != "" {
		return tokenStr
	}
	authHeader := c.GetHeader("Authorization")
	if strings.HasPrefix(authHeader, "Bearer ") {
		return strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}
	return ""
}

func (h *Handler) setAuthCookie(c *gin.Context, token string, maxAge int) {
	isProd := h.cfg.AppEnv == "production"
	if isProd {
		c.SetSameSite(http.SameSiteNoneMode)
	} else {
		c.SetSameSite(http.SameSiteLaxMode)
	}
	c.SetCookie(middleware.AccessTokenCookie, token, maxAge, "/", "", isProd, true)
}

func (h *Handler) Login(c *gin.Context) {
	var req loginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Email/username dan password wajib diisi"})
		return
	}

	identifier := resolveLoginIdentifier(req)
	if identifier == "" || req.Password == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Email/username dan password wajib diisi"})
		return
	}

	var user models.User
	if err := h.db.Preload("Role").Preload("Division").
		Where("LOWER(email) = ? OR LOWER(username) = ?", identifier, identifier).
		First(&user).Error; err != nil {
		audit.Record(h.db, c, "auth.login_failed", "auth", "", nil, gin.H{
			"identifier": identifier,
			"reason":     "invalid_credentials",
		})
		c.JSON(http.StatusUnauthorized, gin.H{"error": genericLoginError})
		return
	}

	// Verifikasi password sebelum cek IsActive agar status akun tidak bocor ke pihak tak berwenang
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		audit.Record(h.db, c, "auth.login_failed", "auth", user.ID, nil, gin.H{
			"identifier": identifier,
			"reason":     "invalid_credentials",
		})
		c.JSON(http.StatusUnauthorized, gin.H{"error": genericLoginError})
		return
	}

	if !user.IsActive {
		audit.Record(h.db, c, "auth.login_failed", "auth", user.ID, nil, gin.H{
			"identifier": identifier,
			"reason":     "account_inactive",
		})
		c.JSON(http.StatusForbidden, gin.H{"error": "Akun Anda dinonaktifkan, hubungi Admin"})
		return
	}

	tokenDuration, cookieMaxAge := resolveSessionLifetime(req.RememberMe)
	token, err := jwtpkg.GenerateToken(h.cfg.JWTSecret, user.ID, user.Email, user.Role.Code, user.DivisionID, tokenDuration)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat sesi login"})
		return
	}

	h.setAuthCookie(c, token, cookieMaxAge)

	c.Set(middleware.AuthUserKey, &jwtpkg.Claims{
		UserID:     user.ID,
		Email:      user.Email,
		RoleCode:   user.Role.Code,
		DivisionID: user.DivisionID,
	})
	audit.Record(h.db, c, "auth.login", "auth", user.ID, nil, buildLoginAuditMetadata(user, identifier))

	c.JSON(http.StatusOK, gin.H{
		"message": "Login berhasil",
		"user":    user,
	})
}

func (h *Handler) Me(c *gin.Context) {
	claims := c.MustGet(middleware.AuthUserKey).(*jwtpkg.Claims)

	var user models.User
	if err := h.db.Preload("Role").Preload("Division").Where("id = ? AND is_active = ?", claims.UserID, true).First(&user).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Pengguna tidak ditemukan atau tidak aktif"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"user": user})
}

func (h *Handler) ChangePassword(c *gin.Context) {
	claims := c.MustGet(middleware.AuthUserKey).(*jwtpkg.Claims)

	var req changePasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Password saat ini, password baru, dan konfirmasi password wajib diisi"})
		return
	}

	if msg := validateNewPassword(req.NewPassword, req.ConfirmPassword); msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": msg})
		return
	}

	var user models.User
	if err := h.db.Where("id = ? AND is_active = ?", claims.UserID, true).First(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Pengguna tidak ditemukan atau tidak aktif"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memverifikasi pengguna"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.CurrentPassword)); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Password saat ini tidak sesuai"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.NewPassword)); err == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Password baru tidak boleh sama dengan password saat ini"})
		return
	}

	newHash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengenkripsi password baru"})
		return
	}

	if err := h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&models.User{}).
			Where("id = ?", user.ID).
			Update("password_hash", string(newHash)).Error; err != nil {
			return err
		}

		audit.Record(tx, c, "auth.password_changed", "user", user.ID, nil, buildPasswordChangedAuditMetadata(user))
		return nil
	}); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan password baru"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Password berhasil diperbarui"})
}

func (h *Handler) Logout(c *gin.Context) {
	if tokenStr := extractTokenFromRequest(c); tokenStr != "" {
		if claims, err := jwtpkg.ParseToken(h.cfg.JWTSecret, tokenStr); err == nil && claims.UserID != "" {
			c.Set(middleware.AuthUserKey, claims)
			audit.Record(h.db, c, "auth.logout", "auth", claims.UserID, nil, gin.H{
				"email": claims.Email,
				"role":  claims.RoleCode,
			})
		}
	}

	h.setAuthCookie(c, "", -1)
	c.JSON(http.StatusOK, gin.H{"message": "Logout berhasil"})
}
