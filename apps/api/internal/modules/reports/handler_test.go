package reports

import (
	"net/http"
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func strPtr(s string) *string {
	return &s
}

func TestCanAccessReport(t *testing.T) {
	roles := []string{"admin", "keimaman", "keuangan", "divisi"}
	reportTypes := []string{
		ReportTypePrograms,
		ReportTypeBudgets,
		ReportTypeRealizations,
		ReportTypeEvaluations,
		ReportTypeAnnualSummary,
	}

	for _, role := range roles {
		u := &models.User{ID: "u-1", Role: models.Role{Code: role}}
		for _, rt := range reportTypes {
			want := !(role == "divisi" && rt == ReportTypeAnnualSummary)
			assert.Equal(t, want, canAccessReport(u, rt), "role=%s report=%s", role, rt)
		}
	}
}

func TestEnforceDivisionScope(t *testing.T) {
	divA := "11111111-1111-1111-1111-111111111111"
	divB := "22222222-2222-2222-2222-222222222222"

	divUser := &models.User{
		ID:         "user-div-a",
		Role:       models.Role{Code: "divisi"},
		DivisionID: strPtr(divA),
	}
	divUserNoDiv := &models.User{
		ID:   "user-div-none",
		Role: models.Role{Code: "divisi"},
	}
	adminUser := &models.User{
		ID:   "user-admin",
		Role: models.Role{Code: "admin"},
	}

	t.Run("divisi without query param locked to own division", func(t *testing.T) {
		got, err := enforceDivisionScope(divUser, "")
		require.Nil(t, err)
		assert.Equal(t, divA, got)
	})

	t.Run("divisi passing own division succeeds", func(t *testing.T) {
		got, err := enforceDivisionScope(divUser, divA)
		require.Nil(t, err)
		assert.Equal(t, divA, got)
	})

	t.Run("divisi attempting override to another division gets 403", func(t *testing.T) {
		_, err := enforceDivisionScope(divUser, divB)
		require.NotNil(t, err)
		assert.Equal(t, http.StatusForbidden, err.Status)
	})

	t.Run("divisi without assigned division gets 403", func(t *testing.T) {
		_, err := enforceDivisionScope(divUserNoDiv, "")
		require.NotNil(t, err)
		assert.Equal(t, http.StatusForbidden, err.Status)
	})

	t.Run("admin can filter any valid division or leave empty", func(t *testing.T) {
		got, err := enforceDivisionScope(adminUser, divB)
		require.Nil(t, err)
		assert.Equal(t, divB, got)

		gotEmpty, err := enforceDivisionScope(adminUser, "")
		require.Nil(t, err)
		assert.Equal(t, "", gotEmpty)
	})

	t.Run("invalid UUID rejected with 400", func(t *testing.T) {
		_, err := enforceDivisionScope(adminUser, "not-a-uuid")
		require.NotNil(t, err)
		assert.Equal(t, http.StatusBadRequest, err.Status)
	})
}

func TestValidateProgramScopeAccess(t *testing.T) {
	divA := "11111111-1111-1111-1111-111111111111"
	divB := "22222222-2222-2222-2222-222222222222"

	divUser := &models.User{ID: "u-div", Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divA)}
	keuUser := &models.User{ID: "u-keu", Role: models.Role{Code: "keuangan"}}

	t.Run("divisi cannot access program of another division", func(t *testing.T) {
		err := validateProgramScopeAccess(divUser, &models.Program{DivisionID: divB, Status: "approved"})
		require.NotNil(t, err)
		assert.Equal(t, http.StatusForbidden, err.Status)
	})

	t.Run("keuangan cannot access draft program", func(t *testing.T) {
		err := validateProgramScopeAccess(keuUser, &models.Program{DivisionID: divA, Status: "draft"})
		require.NotNil(t, err)
		assert.Equal(t, http.StatusForbidden, err.Status)
	})

	t.Run("keuangan can access approved program", func(t *testing.T) {
		assert.Nil(t, validateProgramScopeAccess(keuUser, &models.Program{DivisionID: divA, Status: "approved"}))
	})
}

func TestParseFormatAndArchivedParams(t *testing.T) {
	f, err := parseFormatParam("")
	require.NoError(t, err)
	assert.Equal(t, FormatJSON, f)

	f, err = parseFormatParam("XLSX")
	require.NoError(t, err)
	assert.Equal(t, FormatXLSX, f)

	f, err = parseFormatParam("pdf")
	require.NoError(t, err)
	assert.Equal(t, FormatPDF, f)

	_, err = parseFormatParam("csv")
	assert.Error(t, err)

	inc, err := parseIncludeArchivedParam("")
	require.NoError(t, err)
	assert.False(t, inc)

	inc, err = parseIncludeArchivedParam("true")
	require.NoError(t, err)
	assert.True(t, inc)

	_, err = parseIncludeArchivedParam("yes")
	assert.Error(t, err)
}

func TestSumProgramBudgetsAndCalcPercent(t *testing.T) {
	budgets := []models.ProgramBudget{
		{TotalAmount: 1_500_000_000},
		{TotalAmount: 2_750_000_000},
		{TotalAmount: 125_000_000},
	}
	assert.Equal(t, int64(4_375_000_000), sumProgramBudgets(budgets))
	assert.Equal(t, float64(0), calcPercent(100, 0))
	assert.Equal(t, 80.5, calcPercent(805, 1000))
}
