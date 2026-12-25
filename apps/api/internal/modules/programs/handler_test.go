package programs

import (
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
)

func strPtr(s string) *string {
	return &s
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
			name:    "divisi supporting division cannot mutate program",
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
			if got := canMutateProgram(tc.user, tc.program); got != tc.want {
				t.Fatalf("canMutateProgram() = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestParseArchivedFilter(t *testing.T) {
	t.Run("defaults empty string to false", func(t *testing.T) {
		val, err := parseArchivedFilter("")
		if err != nil || val == nil || *val != false {
			t.Fatalf("expected false without error, got val=%v err=%v", val, err)
		}
	})

	t.Run("parses false", func(t *testing.T) {
		val, err := parseArchivedFilter("false")
		if err != nil || val == nil || *val != false {
			t.Fatalf("expected false without error, got val=%v err=%v", val, err)
		}
	})

	t.Run("parses true", func(t *testing.T) {
		val, err := parseArchivedFilter("true")
		if err != nil || val == nil || *val != true {
			t.Fatalf("expected true without error, got val=%v err=%v", val, err)
		}
	})

	t.Run("parses all as nil pointer", func(t *testing.T) {
		val, err := parseArchivedFilter("all")
		if err != nil || val != nil {
			t.Fatalf("expected nil without error, got val=%v err=%v", val, err)
		}
	})

	t.Run("rejects invalid value", func(t *testing.T) {
		if _, err := parseArchivedFilter("archived"); err == nil {
			t.Fatalf("expected error for invalid archived filter")
		}
	})
}
