package models

import "time"

type Program struct {
	ID              string     `gorm:"type:uuid;default:gen_random_uuid();primaryKey" json:"id"`
	Code            string     `gorm:"size:50;uniqueIndex;not null" json:"code"`
	Name            string     `gorm:"size:200;not null" json:"name"`
	Description     string     `gorm:"type:text;not null" json:"description"`
	Objective       string     `gorm:"type:text;not null" json:"objective"`
	WorkYearID      string     `gorm:"type:uuid;not null" json:"work_year_id"`
	WorkYear        WorkYear   `gorm:"foreignKey:WorkYearID" json:"work_year"`
	DivisionID      string     `gorm:"type:uuid;not null" json:"division_id"`
	Division        Division   `gorm:"foreignKey:DivisionID" json:"division"`
	PICUserID       string     `gorm:"type:uuid;not null" json:"pic_user_id"`
	PIC             User       `gorm:"foreignKey:PICUserID" json:"pic"`
	StartDate       time.Time  `gorm:"type:date;not null" json:"start_date"`
	EndDate         time.Time  `gorm:"type:date;not null" json:"end_date"`
	TargetAudience  string     `gorm:"type:text;not null" json:"target_audience"`
	ExpectedOutput  string     `gorm:"type:text;not null" json:"expected_output"`
	Status          string     `gorm:"size:30;not null;default:draft" json:"status"`
	ProgressPercent int16      `gorm:"not null;default:0" json:"progress_percent"`
	IsArchived      bool       `gorm:"not null;default:false" json:"is_archived"`
	CreatedBy       string     `gorm:"type:uuid;not null" json:"created_by"`
	Creator         User       `gorm:"foreignKey:CreatedBy" json:"creator"`
	SubmittedAt     *time.Time `json:"submitted_at"`
	ApprovedAt      *time.Time `json:"approved_at"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`

	SupportingDivisions []ProgramSupportingDivision `gorm:"foreignKey:ProgramID" json:"supporting_divisions"`
	Members             []ProgramMember             `gorm:"foreignKey:ProgramID" json:"members"`
	Budgets             []ProgramBudget             `gorm:"foreignKey:ProgramID" json:"budgets"`
	TotalBudget         int64                       `gorm:"-" json:"total_budget"`
}

func (Program) TableName() string {
	return "programs"
}

type ProgramSupportingDivision struct {
	ID         string    `gorm:"type:uuid;default:gen_random_uuid();primaryKey" json:"id"`
	ProgramID  string    `gorm:"type:uuid;not null" json:"program_id"`
	DivisionID string    `gorm:"type:uuid;not null" json:"division_id"`
	Division   Division  `gorm:"foreignKey:DivisionID" json:"division"`
	CreatedAt  time.Time `json:"created_at"`
}

func (ProgramSupportingDivision) TableName() string {
	return "program_supporting_divisions"
}

type ProgramMember struct {
	ID            string    `gorm:"type:uuid;default:gen_random_uuid();primaryKey" json:"id"`
	ProgramID     string    `gorm:"type:uuid;not null" json:"program_id"`
	UserID        *string   `gorm:"type:uuid" json:"user_id"`
	User          *User     `gorm:"foreignKey:UserID" json:"user,omitempty"`
	MemberName    string    `gorm:"size:150;not null" json:"member_name"`
	RoleInProgram string    `gorm:"size:100" json:"role_in_program"`
	CreatedAt     time.Time `json:"created_at"`
}

func (ProgramMember) TableName() string {
	return "program_members"
}

type ProgramBudget struct {
	ID          string    `gorm:"type:uuid;default:gen_random_uuid();primaryKey" json:"id"`
	ProgramID   string    `gorm:"type:uuid;not null" json:"program_id"`
	ItemName    string    `gorm:"size:150;not null" json:"item_name"`
	Description string    `gorm:"type:text" json:"description"`
	Quantity    int       `gorm:"not null" json:"quantity"`
	Unit        string    `gorm:"size:50;not null" json:"unit"`
	UnitPrice   int64     `gorm:"type:bigint;not null" json:"unit_price"`
	TotalAmount int64     `gorm:"type:bigint;not null" json:"total_amount"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

func (ProgramBudget) TableName() string {
	return "program_budgets"
}
