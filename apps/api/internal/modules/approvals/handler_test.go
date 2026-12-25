package approvals

import (
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func strPtr(s string) *string {
	return &s
}

func TestCheckSelfApproval(t *testing.T) {
	program := &models.Program{
		ID:        "prog-1",
		CreatedBy: "keimaman-1",
	}

	t.Run("rejects creator deciding own program (BR-06)", func(t *testing.T) {
		creator := &models.User{ID: "keimaman-1", Role: models.Role{Code: "keimaman"}}
		assert.ErrorIs(t, checkSelfApproval(creator, program), errSelfApproval)
	})

	t.Run("allows different keimaman member to decide", func(t *testing.T) {
		other := &models.User{ID: "keimaman-2", Role: models.Role{Code: "keimaman"}}
		require.NoError(t, checkSelfApproval(other, program))
	})

	t.Run("rejects admin deciding program created by self", func(t *testing.T) {
		adminCreator := &models.User{ID: "admin-1", Role: models.Role{Code: "admin"}}
		adminProgram := &models.Program{ID: "prog-2", CreatedBy: "admin-1"}
		assert.ErrorIs(t, checkSelfApproval(adminCreator, adminProgram), errSelfApproval)
	})
}

func TestDecisionMetaTransitions(t *testing.T) {
	tests := []struct {
		decision   string
		wantStatus string
		wantAction string
	}{
		{"approved", "approved", "program.approved"},
		{"revision_requested", "revision", "program.revision_requested"},
		{"rejected", "rejected", "program.rejected"},
	}

	for _, tc := range tests {
		t.Run(tc.decision, func(t *testing.T) {
			nextStatus, auditAction, msg := decisionMeta(tc.decision)
			assert.Equal(t, tc.wantStatus, nextStatus)
			assert.Equal(t, tc.wantAction, auditAction)
			assert.NotEmpty(t, msg)
		})
	}
}

func TestSumBudgetAndCanViewProgram(t *testing.T) {
	total := sumBudget([]models.ProgramBudget{
		{TotalAmount: 4_500_000},
		{TotalAmount: 7_250_000},
	})
	assert.Equal(t, int64(11_750_000), total)

	divOwner := "div-a"
	divSupport := "div-b"
	divOther := "div-c"
	p := &models.Program{
		DivisionID: divOwner,
		SupportingDivisions: []models.ProgramSupportingDivision{
			{DivisionID: divSupport},
		},
	}

	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "keimaman"}}, p))
	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOwner)}, p))
	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divSupport)}, p))
	assert.False(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOther)}, p))
	assert.False(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: nil}, p))
}
