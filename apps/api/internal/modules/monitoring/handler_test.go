package monitoring

import (
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func strPtr(s string) *string {
	return &s
}

func TestCanEvaluateAndMutateProgram(t *testing.T) {
	divOwner := "div-penerobos"
	divSupport := "div-ppg"
	divOther := "div-muda"

	program := &models.Program{
		ID:         "prog-1",
		DivisionID: divOwner,
		SupportingDivisions: []models.ProgramSupportingDivision{
			{DivisionID: divSupport},
		},
	}

	evalTests := []struct {
		name string
		user *models.User
		want bool
	}{
		{"admin can evaluate any program", &models.User{ID: "admin-1", Role: models.Role{Code: "admin"}}, true},
		{"keimaman can evaluate any program", &models.User{ID: "keimaman-1", Role: models.Role{Code: "keimaman"}}, true},
		{"divisi owner can evaluate own division program", &models.User{ID: "div-1", Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOwner)}, true},
		{"divisi supporting division cannot evaluate program (BR-02)", &models.User{ID: "div-2", Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divSupport)}, false},
		{"other divisi cannot evaluate program", &models.User{ID: "div-3", Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOther)}, false},
		{"divisi without division_id cannot evaluate program", &models.User{ID: "div-4", Role: models.Role{Code: "divisi"}, DivisionID: nil}, false},
		{"keuangan cannot evaluate program", &models.User{ID: "keu-1", Role: models.Role{Code: "keuangan"}}, false},
	}

	for _, tc := range evalTests {
		t.Run(tc.name, func(t *testing.T) {
			assert.Equal(t, tc.want, canEvaluateProgram(tc.user, program))
		})
	}

	// Progress mutation hanya admin & divisi pemilik (BR-15)
	assert.True(t, canMutateProgram(&models.User{Role: models.Role{Code: "admin"}}, program))
	assert.True(t, canMutateProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOwner)}, program))
	assert.False(t, canMutateProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divSupport)}, program))
	assert.False(t, canMutateProgram(&models.User{Role: models.Role{Code: "keimaman"}}, program))
	assert.False(t, canMutateProgram(&models.User{Role: models.Role{Code: "keuangan"}}, program))

	// View allows supporting division
	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divSupport)}, program))
	assert.False(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOther)}, program))
}

func TestValidateEvaluationInput(t *testing.T) {
	t.Run("completed requires execution_result and achieved_targets min 5 chars", func(t *testing.T) {
		valid, err := validateEvaluationInput(&evaluationUpsertRequest{
			Status:          "completed",
			ExecutionResult: "Kegiatan berjalan lancar dengan 150 peserta",
			AchievedTargets: "Target kehadiran 100% tercapai",
		})
		require.NoError(t, err)
		assert.Equal(t, "completed", valid.status)
		require.NotNil(t, valid.executionResult)
		require.NotNil(t, valid.achievedTargets)

		_, err = validateEvaluationInput(&evaluationUpsertRequest{
			Status:          "completed",
			ExecutionResult: "OK",
			AchievedTargets: "Target tercapai",
		})
		assert.Error(t, err)

		_, err = validateEvaluationInput(&evaluationUpsertRequest{
			Status:          "completed",
			ExecutionResult: "Kegiatan berjalan lancar",
			AchievedTargets: "1234",
		})
		assert.Error(t, err)
	})

	t.Run("in_progress requires at least one note", func(t *testing.T) {
		_, err := validateEvaluationInput(&evaluationUpsertRequest{Status: "in_progress"})
		assert.Error(t, err)

		got, err := validateEvaluationInput(&evaluationUpsertRequest{
			Status:    "in_progress",
			Obstacles: "Masih merekap daftar hadir",
		})
		require.NoError(t, err)
		assert.Equal(t, "in_progress", got.status)
	})

	t.Run("not_evaluated allows empty fields", func(t *testing.T) {
		got, err := validateEvaluationInput(&evaluationUpsertRequest{Status: "not_evaluated"})
		require.NoError(t, err)
		assert.Equal(t, "not_evaluated", got.status)
	})

	t.Run("rejects invalid documentation URL", func(t *testing.T) {
		_, err := validateEvaluationInput(&evaluationUpsertRequest{
			Status:           "not_evaluated",
			DocumentationURL: "ftp://example.com/file.pdf",
		})
		assert.Error(t, err)
	})
}

func TestMonitoringHelpers(t *testing.T) {
	assert.Equal(t, int64(8_500_000), sumBudget([]models.ProgramBudget{
		{TotalAmount: 3_500_000},
		{TotalAmount: 5_000_000},
	}))
	assert.Equal(t, float64(0), calcUtilizationPercent(1_000_000, 0))
	assert.Equal(t, 75.5, calcUtilizationPercent(7_550_000, 10_000_000))

	urlPtr, err := validateOptionalURL("https://drive.google.com/file/d/123")
	require.NoError(t, err)
	require.NotNil(t, urlPtr)

	_, err = validateOptionalURL("not-a-url")
	assert.Error(t, err)

	parsedRFC, err := parseOptionalRecordedAt("2026-07-10T09:00:00+07:00")
	require.NoError(t, err)
	assert.Equal(t, 2026, parsedRFC.Year())

	parsedDate, err := parseOptionalRecordedAt("2026-07-10")
	require.NoError(t, err)
	assert.Equal(t, 10, parsedDate.Day())

	_, err = parseOptionalRecordedAt("10/07/2026")
	assert.Error(t, err)
}
