package models

import "time"

type ProgramApproval struct {
	ID         string    `gorm:"type:uuid;default:gen_random_uuid();primaryKey" json:"id"`
	ProgramID  string    `gorm:"type:uuid;not null" json:"program_id"`
	Program    *Program  `gorm:"foreignKey:ProgramID" json:"program,omitempty"`
	ApproverID string    `gorm:"type:uuid;not null" json:"approver_id"`
	Approver   User      `gorm:"foreignKey:ApproverID" json:"approver"`
	Decision   string    `gorm:"size:30;not null" json:"decision"`
	Notes      *string   `gorm:"type:text" json:"notes"`
	DecidedAt  time.Time `gorm:"not null" json:"decided_at"`
	CreatedAt  time.Time `json:"created_at"`
}

func (ProgramApproval) TableName() string {
	return "program_approvals"
}

type BudgetReview struct {
	ID               string    `gorm:"type:uuid;default:gen_random_uuid();primaryKey" json:"id"`
	ProgramID        string    `gorm:"type:uuid;not null" json:"program_id"`
	Program          *Program  `gorm:"foreignKey:ProgramID" json:"program,omitempty"`
	BudgetRevisionID *string   `gorm:"type:uuid" json:"budget_revision_id"`
	ReviewerID       string    `gorm:"type:uuid;not null" json:"reviewer_id"`
	Reviewer         User      `gorm:"foreignKey:ReviewerID" json:"reviewer"`
	Status           string    `gorm:"size:30;not null" json:"status"`
	Notes            string    `gorm:"type:text;not null" json:"notes"`
	Recommendations  *string   `gorm:"type:text" json:"recommendations"`
	ReviewedAt       time.Time `gorm:"not null" json:"reviewed_at"`
	CreatedAt        time.Time `json:"created_at"`
}

func (BudgetReview) TableName() string {
	return "budget_reviews"
}
