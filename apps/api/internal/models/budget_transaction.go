package models

import "time"

type BudgetTransaction struct {
	ID              string         `gorm:"type:uuid;default:gen_random_uuid();primaryKey" json:"id"`
	ProgramID       string         `gorm:"type:uuid;not null" json:"program_id"`
	Program         *Program       `gorm:"foreignKey:ProgramID" json:"program,omitempty"`
	BudgetItemID    string         `gorm:"type:uuid;not null" json:"budget_item_id"`
	BudgetItem      *ProgramBudget `gorm:"foreignKey:BudgetItemID" json:"budget_item,omitempty"`
	TransactionDate time.Time      `gorm:"type:date;not null" json:"transaction_date"`
	Description     string         `gorm:"type:text;not null" json:"description"`
	Amount          int64          `gorm:"type:bigint;not null" json:"amount"`
	ReceiptURL      *string        `gorm:"type:text" json:"receipt_url"`
	RecordedBy      string         `gorm:"type:uuid;not null" json:"recorded_by"`
	Recorder        User           `gorm:"foreignKey:RecordedBy" json:"recorder"`
	CreatedAt       time.Time      `json:"created_at"`
	UpdatedAt       time.Time      `json:"updated_at"`
}

func (BudgetTransaction) TableName() string {
	return "budget_transactions"
}
