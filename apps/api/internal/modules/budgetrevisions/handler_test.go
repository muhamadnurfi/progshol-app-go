package budgetrevisions

import (
	"errors"
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
)

func TestCheckRevisionSelfApproval(t *testing.T) {
	rev := &models.BudgetRevision{
		ID:          "rev-1",
		RequestedBy: "user-1",
	}

	t.Run("rejects requester deciding own revision (BR-06)", func(t *testing.T) {
		requester := &models.User{ID: "user-1", Role: models.Role{Code: "keimaman"}}
		err := checkSelfApproval(requester, rev)
		if !errors.Is(err, errSelfApproval) {
			t.Fatalf("expected errSelfApproval, got %v", err)
		}
	})

	t.Run("allows another approver to decide revision", func(t *testing.T) {
		approver := &models.User{ID: "user-2", Role: models.Role{Code: "keimaman"}}
		if err := checkSelfApproval(approver, rev); err != nil {
			t.Fatalf("expected nil error for different approver, got %v", err)
		}
	})
}
