package admin

import "testing"

func strPtr(s string) *string {
	return &s
}

func TestNormalizeAndValidateUsername(t *testing.T) {
	t.Run("nil pointer returns nil without error", func(t *testing.T) {
		got, err := normalizeAndValidateUsername(nil)
		if err != nil || got != nil {
			t.Fatalf("expected (nil, nil), got (%v, %v)", got, err)
		}
	})

	t.Run("empty or whitespace string normalizes to nil", func(t *testing.T) {
		got, err := normalizeAndValidateUsername(strPtr("   "))
		if err != nil || got != nil {
			t.Fatalf("expected (nil, nil), got (%v, %v)", got, err)
		}
	})

	t.Run("valid username is trimmed and lowercased", func(t *testing.T) {
		got, err := normalizeAndValidateUsername(strPtr("  Ahmad.Fauzi_01-dev  "))
		if err != nil || got == nil || *got != "ahmad.fauzi_01-dev" {
			t.Fatalf("expected ahmad.fauzi_01-dev, got (%v, %v)", got, err)
		}
	})

	t.Run("rejects username with spaces", func(t *testing.T) {
		if _, err := normalizeAndValidateUsername(strPtr("ahmad fauzi")); err == nil {
			t.Fatalf("expected error for username containing space")
		}
	})

	t.Run("rejects username too short", func(t *testing.T) {
		if _, err := normalizeAndValidateUsername(strPtr("ab")); err == nil {
			t.Fatalf("expected error for username shorter than 3 chars")
		}
	})

	t.Run("rejects username with @ symbol", func(t *testing.T) {
		if _, err := normalizeAndValidateUsername(strPtr("ahmad@progshol")); err == nil {
			t.Fatalf("expected error for username containing @")
		}
	})
}
