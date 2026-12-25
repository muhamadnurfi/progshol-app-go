package admin

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func strPtr(s string) *string {
	return &s
}

func TestNormalizeAndValidateUsername(t *testing.T) {
	t.Run("nil pointer returns nil without error", func(t *testing.T) {
		got, err := normalizeAndValidateUsername(nil)
		require.NoError(t, err)
		assert.Nil(t, got)
	})

	t.Run("empty or whitespace string normalizes to nil", func(t *testing.T) {
		got, err := normalizeAndValidateUsername(strPtr("   "))
		require.NoError(t, err)
		assert.Nil(t, got)
	})

	t.Run("valid username is trimmed and lowercased", func(t *testing.T) {
		got, err := normalizeAndValidateUsername(strPtr("  Ahmad.Fauzi_01-dev  "))
		require.NoError(t, err)
		require.NotNil(t, got)
		assert.Equal(t, "ahmad.fauzi_01-dev", *got)
	})

	t.Run("rejects invalid usernames", func(t *testing.T) {
		for _, bad := range []string{"ahmad fauzi", "ab", "ahmad@progshol"} {
			_, err := normalizeAndValidateUsername(strPtr(bad))
			assert.Error(t, err, "username %q seharusnya ditolak", bad)
		}
	})
}
