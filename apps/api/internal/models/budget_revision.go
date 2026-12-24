package models

import "time"

type BudgetItemSnapshot struct {
	ID          *string `json:"id,omitempty"`
	ItemName    string  `json:"item_name"`
	Description string  `json:"description"`
	Quantity    int     `json:"quantity"`
	Unit        string  `json:"unit"`
	UnitPrice   int64   `json:"unit_price"`
	TotalAmount int64   `json:"total_amount"`
}

type BudgetRevision struct {
	ID               string               `gorm:"type:uuid;default:gen_random_uuid();primaryKey" json:"id"`
	ProgramID        string               `gorm:"type:uuid;not null" json:"program_id"`
	Program          *Program             `gorm:"foreignKey:ProgramID" json:"program,omitempty"`
	RevisionNumber   int                  `gorm:"not null" json:"revision_number"`
	Reason           string               `gorm:"type:text;not null" json:"reason"`
	PreviousTotal    int64                `gorm:"type:bigint;not null" json:"previous_total"`
	ProposedTotal    int64                `gorm:"type:bigint;not null" json:"proposed_total"`
	PreviousItemsRaw string               `gorm:"column:previous_items;type:jsonb;not null" json:"-"`
	ProposedItemsRaw string               `gorm:"column:proposed_items;type:jsonb;not null" json:"-"`
	PreviousItems    []BudgetItemSnapshot `gorm:"-" json:"previous_items"`
	ProposedItems    []BudgetItemSnapshot `gorm:"-" json:"proposed_items"`
	Status           string               `gorm:"size:30;not null;default:pending" json:"status"`
	RequestedBy      string               `gorm:"type:uuid;not null" json:"requested_by"`
	Requester        User                 `gorm:"foreignKey:RequestedBy" json:"requester"`
	RequestedAt      time.Time            `gorm:"not null" json:"requested_at"`
	CreatedAt        time.Time            `json:"created_at"`
	UpdatedAt        time.Time            `json:"updated_at"`

	Approvals []BudgetRevisionApproval `gorm:"foreignKey:BudgetRevisionID" json:"approvals,omitempty"`
	Reviews   []BudgetReview           `gorm:"foreignKey:BudgetRevisionID" json:"reviews,omitempty"`
	Delta     int64                    `gorm:"-" json:"delta"`
}

func (BudgetRevision) TableName() string {
	return "budget_revisions"
}

type BudgetRevisionApproval struct {
	ID               string          `gorm:"type:uuid;default:gen_random_uuid();primaryKey" json:"id"`
	BudgetRevisionID string          `gorm:"type:uuid;not null" json:"budget_revision_id"`
	BudgetRevision   *BudgetRevision `gorm:"foreignKey:BudgetRevisionID" json:"budget_revision,omitempty"`
	ApproverID       string          `gorm:"type:uuid;not null" json:"approver_id"`
	Approver         User            `gorm:"foreignKey:ApproverID" json:"approver"`
	Decision         string          `gorm:"size:30;not null" json:"decision"`
	Notes            *string         `gorm:"type:text" json:"notes"`
	DecidedAt        time.Time       `gorm:"not null" json:"decided_at"`
	CreatedAt        time.Time       `json:"created_at"`
}

func (BudgetRevisionApproval) TableName() string {
	return "budget_revision_approvals"
}