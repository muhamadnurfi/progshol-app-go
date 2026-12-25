package finance

import (
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func strPtr(s string) *string {
	return &s
}

func TestSumBudgetInt64(t *testing.T) {
	t.Run("returns zero for empty slice", func(t *testing.T) {
		assert.Equal(t, int64(0), sumBudget(nil))
	})

	t.Run("sums large int64 amounts without precision loss (BR-10)", func(t *testing.T) {
		budgets := []models.ProgramBudget{
			{TotalAmount: 1_500_000_000},
			{TotalAmount: 2_750_000_000},
			{TotalAmount: 9_999_999_999},
		}
		assert.Equal(t, int64(14_249_999_999), sumBudget(budgets))
	})
}

func TestCalcUtilizationPercent(t *testing.T) {
	tests := []struct {
		name   string
		spent  int64
		budget int64
		want   float64
	}{
		{"zero budget returns 0", 500_000, 0, 0},
		{"negative budget returns 0", 500_000, -100, 0},
		{"zero spent returns 0", 0, 10_000_000, 0},
		{"exact half returns 50", 5_000_000, 10_000_000, 50},
		{"rounds to 2 decimal places", 1, 3, 33.33},
		{"full utilization returns 100", 15_000_000, 15_000_000, 100},
		{"over budget returns > 100", 12_500_000, 10_000_000, 125},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			assert.Equal(t, tc.want, calcUtilizationPercent(tc.spent, tc.budget))
		})
	}
}

func TestTransactionAndReviewStatusGuards(t *testing.T) {
	t.Run("transactions only writable on approved and in_progress (BR-14)", func(t *testing.T) {
		assert.True(t, isTransactionWritableStatus("approved"))
		assert.True(t, isTransactionWritableStatus("in_progress"))

		for _, blocked := range []string{"draft", "submitted", "revision", "rejected", "completed", ""} {
			assert.False(t, isTransactionWritableStatus(blocked), "status %q tidak boleh mencatat transaksi", blocked)
		}
	})

	t.Run("finance reviews allowed on submitted, revision, approved, in_progress (BR-08)", func(t *testing.T) {
		for _, allowed := range []string{"submitted", "revision", "approved", "in_progress"} {
			assert.True(t, isReviewableStatus(allowed), "status %q seharusnya dapat direview", allowed)
		}
		for _, blocked := range []string{"draft", "rejected", "completed", ""} {
			assert.False(t, isReviewableStatus(blocked), "status %q tidak boleh direview", blocked)
		}
	})
}

func TestValidateTransactionInput(t *testing.T) {
	validItemID := "11111111-1111-1111-1111-111111111111"

	t.Run("accepts valid transaction with https receipt URL", func(t *testing.T) {
		req := &transactionUpsertRequest{
			BudgetItemID:    "  " + validItemID + " ",
			TransactionDate: "2026-06-15",
			Description:     "  Pembelian konsumsi pengajian  ",
			Amount:          2_500_000,
			ReceiptURL:      "https://storage.progshol.local/nota-01.pdf",
		}

		itemID, txDate, desc, receipt, err := validateTransactionInput(req)
		require.NoError(t, err)
		assert.Equal(t, validItemID, itemID)
		assert.Equal(t, "2026-06-15", txDate.Format("2006-01-02"))
		assert.Equal(t, "Pembelian konsumsi pengajian", desc)
		require.NotNil(t, receipt)
		assert.Equal(t, "https://storage.progshol.local/nota-01.pdf", *receipt)
	})

	t.Run("accepts valid transaction with empty receipt URL", func(t *testing.T) {
		req := &transactionUpsertRequest{
			BudgetItemID:    validItemID,
			TransactionDate: "2026-06-15",
			Description:     "Transportasi pemateri",
			Amount:          350_000,
		}
		_, _, _, receipt, err := validateTransactionInput(req)
		require.NoError(t, err)
		assert.Nil(t, receipt)
	})

	invalidCases := []struct {
		name string
		req  transactionUpsertRequest
	}{
		{
			name: "invalid UUID",
			req: transactionUpsertRequest{
				BudgetItemID:    "not-a-uuid",
				TransactionDate: "2026-06-15",
				Description:     "Pembelian ATK",
				Amount:          100_000,
			},
		},
		{
			name: "invalid date format",
			req: transactionUpsertRequest{
				BudgetItemID:    validItemID,
				TransactionDate: "15-06-2026",
				Description:     "Pembelian ATK",
				Amount:          100_000,
			},
		},
		{
			name: "description shorter than 3 runes",
			req: transactionUpsertRequest{
				BudgetItemID:    validItemID,
				TransactionDate: "2026-06-15",
				Description:     "AB",
				Amount:          100_000,
			},
		},
		{
			name: "zero amount rejected",
			req: transactionUpsertRequest{
				BudgetItemID:    validItemID,
				TransactionDate: "2026-06-15",
				Description:     "Pembelian ATK",
				Amount:          0,
			},
		},
		{
			name: "negative amount rejected",
			req: transactionUpsertRequest{
				BudgetItemID:    validItemID,
				TransactionDate: "2026-06-15",
				Description:     "Pembelian ATK",
				Amount:          -50_000,
			},
		},
		{
			name: "non-http receipt URL rejected",
			req: transactionUpsertRequest{
				BudgetItemID:    validItemID,
				TransactionDate: "2026-06-15",
				Description:     "Pembelian ATK",
				Amount:          50_000,
				ReceiptURL:      "javascript:alert(1)",
			},
		},
	}

	for _, tc := range invalidCases {
		t.Run(tc.name, func(t *testing.T) {
			req := tc.req
			_, _, _, _, err := validateTransactionInput(&req)
			assert.Error(t, err)
		})
	}
}

func TestCanViewProgram_Finance(t *testing.T) {
	divOwner := "div-penerobos"
	divSupport := "div-ppg"
	divOther := "div-muda"

	p := &models.Program{
		ID:         "prog-1",
		DivisionID: divOwner,
		SupportingDivisions: []models.ProgramSupportingDivision{
			{DivisionID: divSupport},
		},
	}

	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "keuangan"}}, p))
	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "admin"}}, p))
	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "keimaman"}}, p))
	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOwner)}, p))
	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divSupport)}, p))
	assert.False(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOther)}, p))
	assert.False(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: nil}, p))
}
