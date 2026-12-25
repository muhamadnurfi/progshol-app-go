package workyear

import (
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestEnsureWorkYearWritable(t *testing.T) {
	t.Run("allows active work year", func(t *testing.T) {
		wy := &models.WorkYear{ID: "wy-2026", Year: 2026, IsActive: true}
		require.NoError(t, EnsureWorkYearWritable(wy))
	})

	t.Run("rejects inactive work year with ErrReadOnly", func(t *testing.T) {
		wy := &models.WorkYear{ID: "wy-2025", Year: 2025, IsActive: false}
		err := EnsureWorkYearWritable(wy)
		assert.ErrorIs(t, err, ErrReadOnly)
	})

	t.Run("rejects nil work year with ErrNotFound", func(t *testing.T) {
		err := EnsureWorkYearWritable(nil)
		assert.ErrorIs(t, err, ErrNotFound)
	})
}
