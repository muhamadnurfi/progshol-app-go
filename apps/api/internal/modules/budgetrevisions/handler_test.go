package budgetrevisions

import (
	"math"
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func strPtr(s string) *string {
	return &s
}

func TestCheckRevisionSelfApproval(t *testing.T) {
	rev := &models.BudgetRevision{
		ID:          "rev-1",
		RequestedBy: "user-1",
	}

	t.Run("rejects requester deciding own revision (BR-06)", func(t *testing.T) {
		requester := &models.User{ID: "user-1", Role: models.Role{Code: "keimaman"}}
		err := checkSelfApproval(requester, rev)
		assert.ErrorIs(t, err, errSelfApproval)
	})

	t.Run("allows another approver to decide revision", func(t *testing.T) {
		approver := &models.User{ID: "user-2", Role: models.Role{Code: "keimaman"}}
		require.NoError(t, checkSelfApproval(approver, rev))
	})
}

func TestSafeMultiplyInt64(t *testing.T) {
	t.Run("calculates exact int64 product", func(t *testing.T) {
		got, err := safeMultiply(150, 250_000)
		require.NoError(t, err)
		assert.Equal(t, int64(37_500_000), got)
	})

	t.Run("allows zero unit price", func(t *testing.T) {
		got, err := safeMultiply(10, 0)
		require.NoError(t, err)
		assert.Equal(t, int64(0), got)
	})

	t.Run("rejects zero or negative quantity", func(t *testing.T) {
		_, err := safeMultiply(0, 100_000)
		assert.Error(t, err)

		_, err = safeMultiply(-2, 100_000)
		assert.Error(t, err)
	})

	t.Run("rejects negative unit price", func(t *testing.T) {
		_, err := safeMultiply(2, -1)
		assert.Error(t, err)
	})

	t.Run("prevents int64 BIGINT overflow", func(t *testing.T) {
		_, err := safeMultiply(2, math.MaxInt64)
		assert.Error(t, err)
	})
}

func TestHydrateRevisionAndDeltaCalculation(t *testing.T) {
	t.Run("computes positive delta (budget increase) and unmarshals JSONB items", func(t *testing.T) {
		rev := models.BudgetRevision{
			PreviousTotal:    10_000_000,
			ProposedTotal:    14_500_000,
			PreviousItemsRaw: `[{"item_name":"Konsumsi","quantity":100,"unit":"paket","unit_price":100000,"total_amount":10000000}]`,
			ProposedItemsRaw: `[{"item_name":"Konsumsi","quantity":145,"unit":"paket","unit_price":100000,"total_amount":14500000}]`,
			Program: &models.Program{
				Budgets: []models.ProgramBudget{
					{TotalAmount: 10_000_000},
				},
			},
		}

		hydrateRevision(&rev)
		assert.Equal(t, int64(4_500_000), rev.Delta)
		require.Len(t, rev.PreviousItems, 1)
		require.Len(t, rev.ProposedItems, 1)
		assert.Equal(t, int64(14_500_000), rev.ProposedItems[0].TotalAmount)
		assert.Equal(t, int64(10_000_000), rev.Program.TotalBudget)
	})

	t.Run("computes negative delta (budget reduction) and handles empty raw JSON", func(t *testing.T) {
		rev := models.BudgetRevision{
			PreviousTotal: 15_000_000,
			ProposedTotal: 9_250_000,
		}

		hydrateRevision(&rev)
		assert.Equal(t, int64(-5_750_000), rev.Delta)
		assert.NotNil(t, rev.PreviousItems)
		assert.Empty(t, rev.PreviousItems)
		assert.NotNil(t, rev.ProposedItems)
		assert.Empty(t, rev.ProposedItems)
	})
}

func TestRevisableProgramStatusAndOwnership(t *testing.T) {
	assert.True(t, isRevisableProgramStatus("approved"))
	assert.True(t, isRevisableProgramStatus("in_progress"))
	for _, blocked := range []string{"draft", "submitted", "revision", "rejected", "completed"} {
		assert.False(t, isRevisableProgramStatus(blocked), "status %q tidak boleh revisi anggaran", blocked)
	}

	divOwner := "div-penerobos"
	divSupport := "div-ppg"
	prog := &models.Program{
		DivisionID: divOwner,
		SupportingDivisions: []models.ProgramSupportingDivision{
			{DivisionID: divSupport},
		},
	}

	assert.True(t, canMutateProgram(&models.User{Role: models.Role{Code: "admin"}}, prog))
	assert.True(t, canMutateProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOwner)}, prog))
	assert.False(t, canMutateProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divSupport)}, prog))
	assert.False(t, canMutateProgram(&models.User{Role: models.Role{Code: "keuangan"}}, prog))
	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divSupport)}, prog))
}
