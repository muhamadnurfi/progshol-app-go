package workyear

import (
	"errors"
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
)

func TestEnsureWorkYearWritable(t *testing.T) {
	t.Run("allows active work year", func(t *testing.T) {
		wy := &models.WorkYear{ID: "wy-2026", Year: 2026, IsActive: true}
		if err := EnsureWorkYearWritable(wy); err != nil {
			t.Fatalf("expected nil error for active work year, got %v", err)
		}
	})

	t.Run("rejects inactive work year with ErrReadOnly", func(t *testing.T) {
		wy := &models.WorkYear{ID: "wy-2025", Year: 2025, IsActive: false}
		err := EnsureWorkYearWritable(wy)
		if !errors.Is(err, ErrReadOnly) {
			t.Fatalf("expected ErrReadOnly for inactive work year, got %v", err)
		}
	})

	t.Run("rejects nil work year with ErrNotFound", func(t *testing.T) {
		err := EnsureWorkYearWritable(nil)
		if !errors.Is(err, ErrNotFound) {
			t.Fatalf("expected ErrNotFound for nil work year, got %v", err)
		}
	})
}
