package finance

import (
	"errors"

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

func sumBudget(budgets []models.ProgramBudget) int64 {
	var total int64
	for _, b := range budgets {
		total += b.TotalAmount
	}
	return total
}
