package models

import "time"

type ProgramProgress struct {
	ID               string    `gorm:"type:uuid;default:gen_random_uuid();primaryKey" json:"id"`
	ProgramID        string    `gorm:"type:uuid;not null" json:"program_id"`
	Program          *Program  `gorm:"foreignKey:ProgramID" json:"program,omitempty"`
	ProgressPercent  int16     `gorm:"not null" json:"progress_percent"`
	ProgressNote     string    `gorm:"type:text;not null" json:"progress_note"`
	Obstacles        *string   `gorm:"type:text" json:"obstacles"`
	DocumentationURL *string   `gorm:"type:text" json:"documentation_url"`
	RecordedBy       string    `gorm:"type:uuid;not null" json:"recorded_by"`
	Recorder         User      `gorm:"foreignKey:RecordedBy" json:"recorder"`
	RecordedAt       time.Time `gorm:"not null" json:"recorded_at"`
	CreatedAt        time.Time `json:"created_at"`
}

func (ProgramProgress) TableName() string {
	return "program_progress"
}

type ProgramEvaluation struct {
	ID                     string     `gorm:"type:uuid;default:gen_random_uuid();primaryKey" json:"id"`
	ProgramID              string     `gorm:"type:uuid;uniqueIndex;not null" json:"program_id"`
	Program                *Program   `gorm:"foreignKey:ProgramID" json:"program,omitempty"`
	Status                 string     `gorm:"size:30;not null;default:not_evaluated" json:"status"`
	ExecutionResult        *string    `gorm:"type:text" json:"execution_result"`
	AchievedTargets        *string    `gorm:"type:text" json:"achieved_targets"`
	UnachievedTargets      *string    `gorm:"type:text" json:"unachieved_targets"`
	Obstacles              *string    `gorm:"type:text" json:"obstacles"`
	ImprovementSuggestions *string    `gorm:"type:text" json:"improvement_suggestions"`
	TotalRealization       int64      `gorm:"type:bigint;not null;default:0" json:"total_realization"`
	DocumentationURL       *string    `gorm:"type:text" json:"documentation_url"`
	EvaluatedBy            *string    `gorm:"type:uuid" json:"evaluated_by"`
	Evaluator              *User      `gorm:"foreignKey:EvaluatedBy" json:"evaluator,omitempty"`
	EvaluatedAt            *time.Time `json:"evaluated_at"`
	CreatedAt              time.Time  `json:"created_at"`
	UpdatedAt              time.Time  `json:"updated_at"`
}

func (ProgramEvaluation) TableName() string {
	return "program_evaluations"
}
