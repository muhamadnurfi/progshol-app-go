package approvals

import (
	"errors"
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
)

func TestCheckSelfApproval(t *testing.T) {
	program := &models.Program{
		ID:        "prog-1",
		CreatedBy: "keimaman-1",
	}

	t.Run("rejects creator deciding own program (BR-06)", func(t *testing.T) {
		creator := &models.User{ID: "keimaman-1", Role: models.Role{Code: "keimaman"}}
		err := checkSelfApproval(creator, program)
		if !errors.Is(err, errSelfApproval) {
			t.Fatalf("expected errSelfApproval, got %v", err)
		}
	})

	t.Run("allows different keimaman member to decide", func(t *testing.T) {
		other := &models.User{ID: "keimaman-2", Role: models.Role{Code: "keimaman"}}
		if err := checkSelfApproval(other, program); err != nil {
			t.Fatalf("expected nil error for different approver, got %v", err)
		}
	})

	t.Run("rejects admin deciding program created by self", func(t *testing.T) {
		adminCreator := &models.User{ID: "admin-1", Role: models.Role{Code: "admin"}}
		adminProgram := &models.Program{ID: "prog-2", CreatedBy: "admin-1"}
		err := checkSelfApproval(adminCreator, adminProgram)
		if !errors.Is(err, errSelfApproval) {
			t.Fatalf("expected errSelfApproval for admin creator, got %v", err)
		}
	})
}
