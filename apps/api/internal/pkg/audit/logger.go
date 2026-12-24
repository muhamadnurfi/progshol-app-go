package audit

import (
	"encoding/json"
	"log"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/middleware"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	jwtpkg "github.com/muhamadnurfi/progshol-app/api/internal/pkg/jwt"
	"gorm.io/gorm"
)

func Record(db *gorm.DB, c *gin.Context, action, entityType, entityID string, before, after any) {
	var userID *string
	if val, exists := c.Get(middleware.AuthUserKey); exists {
		if claims, ok := val.(*jwtpkg.Claims); ok && claims.UserID != "" {
			id := claims.UserID
			userID = &id
		}
	}

	var entID *string
	if entityID != "" {
		id := entityID
		entID = &id
	}

	entry := models.AuditLog{
		UserID:     userID,
		Action:     action,
		EntityType: entityType,
		EntityID:   entID,
		BeforeData: toJSONPtr(before),
		AfterData:  toJSONPtr(after),
		IPAddress:  c.ClientIP(),
		UserAgent:  c.Request.UserAgent(),
	}

	if err := db.Create(&entry).Error; err != nil {
		log.Printf("Gagal menyimpan audit_log [%s]: %v", action, err)
	}
}

func toJSONPtr(v any) *string {
	if v == nil {
		return nil
	}
	b, err := json.Marshal(v)
	if err != nil {
		return nil
	}
	s := string(b)
	return &s
}
