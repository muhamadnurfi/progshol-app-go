package auth

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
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
			if got := resolveLoginIdentifier(tc.req); got != tc.want {
				t.Fatalf("resolveLoginIdentifier() = %q, want %q", got, tc.want)
			}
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
		{
			name:    "valid alphanumeric password matching confirmation",
			newPw:   "Progshol2026!",
			confirm: "Progshol2026!",
			wantErr: false,
		},
		{
			name:    "too short",
			newPw:   "Abc1234",
			confirm: "Abc1234",
			wantErr: true,
		},
		{
			name:    "missing digits",
			newPw:   "ProgsholOnly",
			confirm: "ProgsholOnly",
			wantErr: true,
		},
		{
			name:    "missing letters",
			newPw:   "12345678",
			confirm: "12345678",
			wantErr: true,
		},
		{
			name:    "exceeds 72 bytes bcrypt limit",
			newPw:   strings.Repeat("a", 70) + "123",
			confirm: strings.Repeat("a", 70) + "123",
			wantErr: true,
		},
		{
			name:    "confirmation mismatch",
			newPw:   "Progshol2026",
			confirm: "Progshol2027",
			wantErr: true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := validateNewPassword(tc.newPw, tc.confirm)
			if tc.wantErr && got == "" {
				t.Fatalf("expected validation error, got empty string")
			}
			if !tc.wantErr && got != "" {
				t.Fatalf("expected no error, got %q", got)
			}
		})
	}
}

func TestAuditMetadataNeverContainsPassword(t *testing.T) {
	user := models.User{
		ID:           "user-1",
		Email:        "admin@progshol.local",
		Username:     strPtr("admin"),
		PasswordHash: "$2a$10$supersecrethashvalue",
		Role:         models.Role{Code: "admin"},
	}

	loginMeta := buildLoginAuditMetadata(user, "admin")
	if loginMeta["login_via"] != "username" {
		t.Fatalf("expected login_via=username, got %v", loginMeta["login_via"])
	}

	pwMeta := buildPasswordChangedAuditMetadata(user)

	for name, payload := range map[string]any{
		"login":    loginMeta,
		"password": pwMeta,
	} {
		raw, err := json.Marshal(payload)
		if err != nil {
			t.Fatalf("failed to marshal %s metadata: %v", name, err)
		}
		text := strings.ToLower(string(raw))
		if strings.Contains(text, "password") || strings.Contains(text, "supersecrethashvalue") {
			t.Fatalf("%s audit metadata must not contain password fields or hashes: %s", name, text)
		}
	}
}
