package monitoring

import (
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
)

func strPtr(s string) *string {
	return &s
}

func TestCanEvaluateProgram(t *testing.T) {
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

	tests := []struct {
		name string
		user *models.User
		want bool
	}{
		{
			name: "admin can evaluate any program",
			user: &models.User{ID: "admin-1", Role: models.Role{Code: "admin"}},
			want: true,
		},
		{
			name: "keimaman can evaluate any program",
			user: &models.User{ID: "keimaman-1", Role: models.Role{Code: "keimaman"}},
			want: true,
		},
		{
			name: "divisi owner can evaluate own division program",
			user: &models.User{ID: "div-1", Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOwner)},
			want: true,
		},
		{
			name: "divisi supporting division cannot evaluate program",
			user: &models.User{ID: "div-2", Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divSupport)},
			want: false,
		},
		{
			name: "other divisi cannot evaluate program",
			user: &models.User{ID: "div-3", Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divOther)},
			want: false,
		},
		{
			name: "divisi without division_id cannot evaluate program",
			user: &models.User{ID: "div-4", Role: models.Role{Code: "divisi"}, DivisionID: nil},
			want: false,
		},
		{
			name: "keuangan cannot evaluate program",
			user: &models.User{ID: "keu-1", Role: models.Role{Code: "keuangan"}},
			want: false,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := canEvaluateProgram(tc.user, program); got != tc.want {
				t.Fatalf("canEvaluateProgram() = %v, want %v", got, tc.want)
			}
		})
	}
}
