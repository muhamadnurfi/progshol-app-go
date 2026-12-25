package programs

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/middleware"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	jwtpkg "github.com/muhamadnurfi/progshol-app/api/internal/pkg/jwt"
	"gorm.io/gorm"
)

type Handler struct {
	db *gorm.DB
}

func NewHandler(db *gorm.DB) *Handler {
	return &Handler{db: db}
}

type refUser struct {
	ID         string  `json:"id"`
	Name       string  `json:"name"`
	Email      string  `json:"email"`
	DivisionID *string `json:"division_id"`
}

// GetReferences mengembalikan data dropdown (tahun amal solih, divisi aktif, pengguna aktif)
func (h *Handler) GetReferences(c *gin.Context) {
	var workYears []models.WorkYear
	if err := h.db.Order("year DESC").Find(&workYears).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat data Tahun Amal Solih"})
		return
	}

	var divisions []models.Division
	if err := h.db.Where("is_active = ?", true).Order("name ASC").Find(&divisions).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat data divisi"})
		return
	}

	var users []models.User
	if err := h.db.Where("is_active = ?", true).Order("name ASC").Find(&users).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat data pengguna"})
		return
	}

	refUsers := make([]refUser, 0, len(users))
	for _, u := range users {
		refUsers = append(refUsers, refUser{
			ID:         u.ID,
			Name:       u.Name,
			Email:      u.Email,
			DivisionID: u.DivisionID,
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"data": gin.H{
			"work_years": workYears,
			"divisions":  divisions,
			"users":      refUsers,
		},
	})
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

func (h *Handler) generateProgramCode(tx *gorm.DB, year int16) (string, error) {
	prefix := fmt.Sprintf("PRG-%d-", year)
	var last models.Program
	err := tx.
		Where("code LIKE ?", prefix+"%").
		Order("LENGTH(code) DESC, code DESC").
		First(&last).Error

	nextSeq := 1
	if err == nil {
		suffix := strings.TrimPrefix(last.Code, prefix)
		if num, parseErr := strconv.Atoi(suffix); parseErr == nil {
			nextSeq = num + 1
		}
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return "", err
	}

	return fmt.Sprintf("%s%03d", prefix, nextSeq), nil
}

func populateTotalBudget(p *models.Program) {
	var total int64
	for _, b := range p.Budgets {
		total += b.TotalAmount
	}
	p.TotalBudget = total
}

func (h *Handler) preloadProgram(db *gorm.DB) *gorm.DB {
	return db.
		Preload("WorkYear").
		Preload("Division").
		Preload("PIC").
		Preload("PIC.Role").
		Preload("Creator").
		Preload("SupportingDivisions").
		Preload("SupportingDivisions.Division").
		Preload("Members").
		Preload("Members.User").
		Preload("Budgets")
}

func canViewProgram(user *models.User, p *models.Program) bool {
	if user.Role.Code != "divisi" {
		return true
	}
	if user.DivisionID == nil {
		return false
	}
	if p.DivisionID == *user.DivisionID {
		return true
	}
	for _, sd := range p.SupportingDivisions {
		if sd.DivisionID == *user.DivisionID {
			return true
		}
	}
	return false
}

func canMutateProgram(user *models.User, p *models.Program) bool {
	if user.Role.Code == "admin" {
		return true
	}
	if user.Role.Code == "divisi" && user.DivisionID != nil && p.DivisionID == *user.DivisionID {
		return true
	}
	if user.Role.Code == "keimaman" && p.CreatedBy == user.ID {
		return true
	}
	return false
}

func parseArchivedFilter(raw string) (*bool, error) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "", "false":
		v := false
		return &v, nil
	case "true":
		v := true
		return &v, nil
	case "all":
		return nil, nil
	default:
		return nil, errors.New("Filter archived harus bernilai false, true, atau all")
	}
}

func (h *Handler) resolveKeimamanDivisionID(user *models.User) (string, error) {
	if user.DivisionID != nil && strings.TrimSpace(*user.DivisionID) != "" {
		return strings.TrimSpace(*user.DivisionID), nil
	}

	var div models.Division
	if err := h.db.Where("code = ? AND is_active = ?", "keimaman", true).First(&div).Error; err != nil {
		return "", errors.New("Divisi Keimaman belum tersedia atau nonaktif; hubungi Admin")
	}
	return div.ID, nil
}
