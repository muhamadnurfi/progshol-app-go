package programs

import (
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func strPtr(s string) *string {
	return &s
}

func TestPopulateTotalBudgetInt64(t *testing.T) {
	p := &models.Program{
		Budgets: []models.ProgramBudget{
			{Quantity: 50, UnitPrice: 150_000, TotalAmount: 7_500_000},
			{Quantity: 1000, UnitPrice: 2_500_000, TotalAmount: 2_500_000_000},
		},
	}
	populateTotalBudget(p)
	assert.Equal(t, int64(2_507_500_000), p.TotalBudget)

	empty := &models.Program{}
	populateTotalBudget(empty)
	assert.Equal(t, int64(0), empty.TotalBudget)
}

func TestCanViewProgram(t *testing.T) {
	divOwner := "div-penerobos"
	divSupport := "div-ppg"
	divOther := "div-muda"

	prog := &models.Program{
		ID:         "prog-1",
		DivisionID: divOwner,
		SupportingDivisions: []models.ProgramSupportingDivision{
			{DivisionID: divSupport},
		},
	}

	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "admin"}}, prog))
	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "keimaman"}}, prog))
	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "keuangan"}}, prog))
	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOwner)}, prog))
	assert.True(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divSupport)}, prog))
	assert.False(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOther)}, prog))
	assert.False(t, canViewProgram(&models.User{Role: models.Role{Code: "divisi"}, DivisionID: nil}, prog))
}

func TestCanMutateProgram(t *testing.T) {
	divA := "div-a"
	divB := "div-b"
	divKeimaman := "div-keimaman"

	programDivA := &models.Program{
		ID:         "prog-1",
		DivisionID: divA,
		CreatedBy:  "user-div-a",
		SupportingDivisions: []models.ProgramSupportingDivision{
			{DivisionID: divB},
		},
	}

	programKeimaman := &models.Program{
		ID:         "prog-2",
		DivisionID: divKeimaman,
		CreatedBy:  "user-keimaman-1",
	}

	tests := []struct {
		name    string
		user    *models.User
		program *models.Program
		want    bool
	}{
		{
			name:    "admin can mutate any program",
			user:    &models.User{ID: "admin-1", Role: models.Role{Code: "admin"}},
			program: programDivA,
			want:    true,
		},
		{
			name:    "divisi owner can mutate own division program",
			user:    &models.User{ID: "user-div-a-2", Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divA)},
			program: programDivA,
			want:    true,
		},
		{
			name:    "divisi supporting division cannot mutate program (BR-02)",
			user:    &models.User{ID: "user-div-b", Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divB)},
			program: programDivA,
			want:    false,
		},
		{
			name:    "keimaman creator can mutate own program",
			user:    &models.User{ID: "user-keimaman-1", Role: models.Role{Code: "keimaman"}, DivisionID: strPtr(divKeimaman)},
			program: programKeimaman,
			want:    true,
		},
		{
			name:    "keimaman non-creator cannot mutate another keimaman member program",
			user:    &models.User{ID: "user-keimaman-2", Role: models.Role{Code: "keimaman"}, DivisionID: strPtr(divKeimaman)},
			program: programKeimaman,
			want:    false,
		},
		{
			name:    "keimaman cannot mutate other division program",
			user:    &models.User{ID: "user-keimaman-1", Role: models.Role{Code: "keimaman"}, DivisionID: strPtr(divKeimaman)},
			program: programDivA,
			want:    false,
		},
		{
			name:    "keuangan cannot mutate any program",
			user:    &models.User{ID: "user-keu", Role: models.Role{Code: "keuangan"}},
			program: programDivA,
			want:    false,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			assert.Equal(t, tc.want, canMutateProgram(tc.user, tc.program))
		})
	}
}

func TestParseArchivedFilter(t *testing.T) {
	t.Run("defaults empty string to false", func(t *testing.T) {
		val, err := parseArchivedFilter("")
		require.NoError(t, err)
		require.NotNil(t, val)
		assert.False(t, *val)
	})

	t.Run("parses false", func(t *testing.T) {
		val, err := parseArchivedFilter("false")
		require.NoError(t, err)
		require.NotNil(t, val)
		assert.False(t, *val)
	})

	t.Run("parses true", func(t *testing.T) {
		val, err := parseArchivedFilter("TRUE")
		require.NoError(t, err)
		require.NotNil(t, val)
		assert.True(t, *val)
	})

	t.Run("parses all as nil pointer", func(t *testing.T) {
		val, err := parseArchivedFilter("all")
		require.NoError(t, err)
		assert.Nil(t, val)
	})

	t.Run("rejects invalid value", func(t *testing.T) {
		_, err := parseArchivedFilter("archived")
		assert.Error(t, err)
	})
}
