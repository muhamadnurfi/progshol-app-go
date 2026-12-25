package dashboard

import (
	"encoding/json"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
)

type AuditLogResponse struct {
	ID         string          `json:"id"`
	UserID     *string         `json:"user_id"`
	User       *models.User    `json:"user,omitempty"`
	Action     string          `json:"action"`
	EntityType string          `json:"entity_type"`
	EntityID   *string         `json:"entity_id"`
	BeforeData json.RawMessage `json:"before_data,omitempty"`
	AfterData  json.RawMessage `json:"after_data,omitempty"`
	IPAddress  string          `json:"ip_address"`
	UserAgent  string          `json:"user_agent"`
	CreatedAt  time.Time       `json:"created_at"`
}

func parseRawJSON(raw *string) json.RawMessage {
	if raw == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*raw)
	if trimmed == "" || trimmed == "null" {
		return nil
	}
	if json.Valid([]byte(trimmed)) {
		return json.RawMessage(trimmed)
	}
	encoded, err := json.Marshal(trimmed)
	if err != nil {
		return nil
	}
	return json.RawMessage(encoded)
}

func toAuditLogResponses(logs []models.AuditLog) []AuditLogResponse {
	out := make([]AuditLogResponse, 0, len(logs))
	for _, l := range logs {
		out = append(out, AuditLogResponse{
			ID:         l.ID,
			UserID:     l.UserID,
			User:       l.User,
			Action:     l.Action,
			EntityType: l.EntityType,
			EntityID:   l.EntityID,
			BeforeData: parseRawJSON(l.BeforeData),
			AfterData:  parseRawJSON(l.AfterData),
			IPAddress:  l.IPAddress,
			UserAgent:  l.UserAgent,
			CreatedAt:  l.CreatedAt,
		})
	}
	return out
}

// ListAuditLogs menampilkan riwayat audit trail dengan filter dan pagination (khusus admin & keimaman)
func (h *Handler) ListAuditLogs(c *gin.Context) {
	if _, err := h.getCurrentUser(c); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi pengguna tidak valid"})
		return
	}

	page := 1
	if rawPage := strings.TrimSpace(c.Query("page")); rawPage != "" {
		if parsed, err := strconv.Atoi(rawPage); err == nil && parsed > 0 {
			page = parsed
		}
	}

	limit := 20
	if rawLimit := strings.TrimSpace(c.Query("limit")); rawLimit != "" {
		if parsed, err := strconv.Atoi(rawLimit); err == nil && parsed > 0 {
			if parsed > 100 {
				limit = 100
			} else {
				limit = parsed
			}
		}
	}

	baseQuery := h.db.Model(&models.AuditLog{}).
		Joins("LEFT JOIN users ON users.id = audit_logs.user_id")

	if action := strings.TrimSpace(c.Query("action")); action != "" {
		baseQuery = baseQuery.Where("audit_logs.action = ?", action)
	}
	if entityType := strings.TrimSpace(c.Query("entity_type")); entityType != "" {
		baseQuery = baseQuery.Where("audit_logs.entity_type = ?", entityType)
	}
	if userID := strings.TrimSpace(c.Query("user_id")); userID != "" {
		if !isValidUUID(userID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Filter user_id tidak valid"})
			return
		}
		baseQuery = baseQuery.Where("audit_logs.user_id = ?", userID)
	}
	if startDate := strings.TrimSpace(c.Query("start_date")); startDate != "" {
		t, err := time.ParseInLocation("2006-01-02", startDate, wibZone)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Format start_date harus YYYY-MM-DD"})
			return
		}
		baseQuery = baseQuery.Where("audit_logs.created_at >= ?", t)
	}
	if endDate := strings.TrimSpace(c.Query("end_date")); endDate != "" {
		t, err := time.ParseInLocation("2006-01-02", endDate, wibZone)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Format end_date harus YYYY-MM-DD"})
			return
		}
		baseQuery = baseQuery.Where("audit_logs.created_at < ?", t.AddDate(0, 0, 1))
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		baseQuery = baseQuery.Where(
			"audit_logs.action ILIKE ? OR audit_logs.entity_type ILIKE ? OR COALESCE(audit_logs.entity_id::text, '') ILIKE ? OR COALESCE(users.name, '') ILIKE ? OR COALESCE(users.email, '') ILIKE ?",
			like, like, like, like, like,
		)
	}

	var total int64
	if err := baseQuery.Count(&total).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghitung total audit log"})
		return
	}

	var logs []models.AuditLog
	offset := (page - 1) * limit
	if err := baseQuery.
		Preload("User").
		Preload("User.Role").
		Order("audit_logs.created_at DESC, audit_logs.id DESC").
		Limit(limit).
		Offset(offset).
		Find(&logs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat daftar audit log"})
		return
	}

	var actions []string
	var entityTypes []string
	h.db.Table("audit_logs").Distinct("action").Order("action ASC").Pluck("action", &actions)
	h.db.Table("audit_logs").Distinct("entity_type").Order("entity_type ASC").Pluck("entity_type", &entityTypes)

	totalPages := int(math.Ceil(float64(total) / float64(limit)))
	if totalPages == 0 {
		totalPages = 1
	}

	c.JSON(http.StatusOK, gin.H{
		"data": toAuditLogResponses(logs),
		"meta": gin.H{
			"page":        page,
			"limit":       limit,
			"total":       total,
			"total_pages": totalPages,
		},
		"filters": gin.H{
			"actions":      actions,
			"entity_types": entityTypes,
		},
	})
}
