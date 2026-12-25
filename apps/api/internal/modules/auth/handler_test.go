package auth

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func strPtr(s string) *string {
	return &s
}

func TestResolveLoginIdentifier(t *testing.T) {
	tests := []struct {
		name string
		req  loginRequest
		want string
	}{
		{
			name: "prefers identifier and trims/lowercases",
			req:  loginRequest{Identifier: "  Admin@Progshol.Local  ", Email: "ignored@progshol.local"},
			want: "admin@progshol.local",
		},
		{
			name: "accepts username via identifier",
			req:  loginRequest{Identifier: "  Admin_Keimaman  "},
			want: "admin_keimaman",
		},
		{
			name: "falls back to legacy email field when identifier is empty",
			req:  loginRequest{Email: "  USER@Progshol.Local "},
			want: "user@progshol.local",
		},
		{
			name: "returns empty when both are blank",
			req:  loginRequest{Identifier: "   ", Email: ""},
			want: "",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			assert.Equal(t, tc.want, resolveLoginIdentifier(tc.req))
		})
	}
}

func TestValidateNewPassword(t *testing.T) {
	tests := []struct {
		name    string
		newPw   string
		confirm string
		wantErr bool
	}{
		{"valid alphanumeric password matching confirmation", "Progshol2026!", "Progshol2026!", false},
		{"too short", "Abc1234", "Abc1234", true},
		{"missing digits", "ProgsholOnly", "ProgsholOnly", true},
		{"missing letters", "12345678", "12345678", true},
		{"exceeds 72 bytes bcrypt limit", strings.Repeat("a", 70) + "123", strings.Repeat("a", 70) + "123", true},
		{"confirmation mismatch", "Progshol2026", "Progshol2027", true},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := validateNewPassword(tc.newPw, tc.confirm)
			if tc.wantErr {
				assert.NotEmpty(t, got)
			} else {
				assert.Empty(t, got)
			}
		})
	}
}

func TestAuditMetadataAndUserJSONNeverLeakPassword(t *testing.T) {
	user := models.User{
		ID:           "user-1",
		Name:         "Admin Progshol",
		Email:        "admin@progshol.local",
		Username:     strPtr("admin"),
		PasswordHash: "$2a$10$supersecrethashvalue",
		Role:         models.Role{Code: "admin"},
	}

	// Pastikan models.User tidak pernah menserialisasi password_hash (AGENTS.md §3.6)
	userRaw, err := json.Marshal(user)
	require.NoError(t, err)
	assert.NotContains(t, strings.ToLower(string(userRaw)), "password")
	assert.NotContains(t, string(userRaw), "supersecrethashvalue")

	loginMeta := buildLoginAuditMetadata(user, "admin")
	assert.Equal(t, "username", loginMeta["login_via"])

	loginEmailMeta := buildLoginAuditMetadata(user, "admin@progshol.local")
	assert.Equal(t, "email", loginEmailMeta["login_via"])

	pwMeta := buildPasswordChangedAuditMetadata(user)

	for name, payload := range map[string]any{
		"login":    loginMeta,
		"password": pwMeta,
	} {
		raw, err := json.Marshal(payload)
		require.NoError(t, err)
		text := strings.ToLower(string(raw))
		assert.NotContains(t, text, "password", "%s metadata tidak boleh mengandung password", name)
		assert.NotContains(t, text, "supersecrethashvalue", "%s metadata tidak boleh mengandung hash", name)
	}
}
