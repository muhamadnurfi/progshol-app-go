package jwtpkg

import (
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func strPtr(s string) *string {
	return &s
}

func TestGenerateAndParseToken(t *testing.T) {
	const secret = "test-jwt-secret-key-progshol"

	t.Run("generates and parses valid token with division_id", func(t *testing.T) {
		divID := "11111111-1111-1111-1111-111111111111"
		token, err := GenerateToken(secret, "user-123", "divisi@progshol.local", "divisi", strPtr(divID), time.Hour)
		require.NoError(t, err)
		require.NotEmpty(t, token)

		claims, err := ParseToken(secret, token)
		require.NoError(t, err)
		assert.Equal(t, "user-123", claims.UserID)
		assert.Equal(t, "divisi@progshol.local", claims.Email)
		assert.Equal(t, "divisi", claims.RoleCode)
		require.NotNil(t, claims.DivisionID)
		assert.Equal(t, divID, *claims.DivisionID)
		assert.Equal(t, "progshol-api", claims.Issuer)
	})

	t.Run("generates and parses valid token without division_id", func(t *testing.T) {
		token, err := GenerateToken(secret, "admin-1", "admin@progshol.local", "admin", nil, time.Hour)
		require.NoError(t, err)

		claims, err := ParseToken(secret, token)
		require.NoError(t, err)
		assert.Equal(t, "admin-1", claims.UserID)
		assert.Equal(t, "admin", claims.RoleCode)
		assert.Nil(t, claims.DivisionID)
	})

	t.Run("rejects token signed with different secret", func(t *testing.T) {
		token, err := GenerateToken(secret, "admin-1", "admin@progshol.local", "admin", nil, time.Hour)
		require.NoError(t, err)

		claims, err := ParseToken("wrong-secret", token)
		assert.Error(t, err)
		assert.Nil(t, claims)
	})

	t.Run("rejects expired token", func(t *testing.T) {
		token, err := GenerateToken(secret, "admin-1", "admin@progshol.local", "admin", nil, -time.Minute)
		require.NoError(t, err)

		claims, err := ParseToken(secret, token)
		assert.Error(t, err)
		assert.Nil(t, claims)
	})

	t.Run("rejects malformed token", func(t *testing.T) {
		claims, err := ParseToken(secret, "not.a.valid.jwt")
		assert.Error(t, err)
		assert.Nil(t, claims)
	})

	t.Run("rejects non-HMAC signing method (alg=none)", func(t *testing.T) {
		unsigned := jwt.NewWithClaims(jwt.SigningMethodNone, Claims{
			UserID:   "attacker",
			Email:    "attacker@progshol.local",
			RoleCode: "admin",
		})
		tokenStr, err := unsigned.SignedString(jwt.UnsafeAllowNoneSignatureType)
		require.NoError(t, err)

		claims, err := ParseToken(secret, tokenStr)
		assert.Error(t, err)
		assert.Nil(t, claims)
	})
}
