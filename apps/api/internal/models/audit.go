package models

import "time"

type AuditLog struct {
	ID         string    `gorm:"type:uuid;default:gen_random_uuid();primaryKey" json:"id"`
	UserID     *string   `gorm:"type:uuid" json:"user_id"`
	User       *User     `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Action     string    `gorm:"size:100;not null" json:"action"`
	EntityType string    `gorm:"size:50;not null" json:"entity_type"`
	EntityID   *string   `gorm:"type:uuid" json:"entity_id"`
	BeforeData *string   `gorm:"type:jsonb" json:"before_data,omitempty"`
	AfterData  *string   `gorm:"type:jsonb" json:"after_data,omitempty"`
	IPAddress  string    `gorm:"size:45" json:"ip_address"`
	UserAgent  string    `json:"user_agent"`
	CreatedAt  time.Time `json:"created_at"`
}
