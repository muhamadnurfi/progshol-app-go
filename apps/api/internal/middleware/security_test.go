package middleware

import (
	"net/http"
	"net/http/httptest"
	"regexp"
	"testing"

	"github.com/gin-gonic/gin"
)

var uuidV4Regex = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)

func TestSecurityHeadersAndRequestID(t *testing.T) {
	gin.SetMode(gin.TestMode)

	r := gin.New()
	r.Use(RequestID(), SecurityHeaders())
	r.GET("/ping", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"request_id": c.GetString(RequestIDKey)})
	})

	t.Run("generates UUID v4 when X-Request-Id header is absent and sets security headers", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/ping", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}

		reqID := w.Header().Get(RequestIDHeader)
		if !uuidV4Regex.MatchString(reqID) {
			t.Fatalf("expected valid UUID v4 in X-Request-Id, got %q", reqID)
		}

		if got := w.Header().Get("X-Content-Type-Options"); got != "nosniff" {
			t.Fatalf("expected X-Content-Type-Options=nosniff, got %q", got)
		}
		if got := w.Header().Get("X-Frame-Options"); got != "DENY" {
			t.Fatalf("expected X-Frame-Options=DENY, got %q", got)
		}
		if got := w.Header().Get("Referrer-Policy"); got != "strict-origin-when-cross-origin" {
			t.Fatalf("expected Referrer-Policy=strict-origin-when-cross-origin, got %q", got)
		}
		if got := w.Header().Get("Permissions-Policy"); got == "" {
			t.Fatalf("expected non-empty Permissions-Policy")
		}
	})

	t.Run("preserves valid incoming X-Request-Id", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/ping", nil)
		req.Header.Set(RequestIDHeader, "req-client-12345")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if got := w.Header().Get(RequestIDHeader); got != "req-client-12345" {
			t.Fatalf("expected preserved X-Request-Id, got %q", got)
		}
	})

	t.Run("replaces invalid incoming X-Request-Id containing whitespace", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/ping", nil)
		req.Header.Set(RequestIDHeader, "bad id\r\nX-Injected: 1")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		reqID := w.Header().Get(RequestIDHeader)
		if !uuidV4Regex.MatchString(reqID) {
			t.Fatalf("expected regenerated UUID v4, got %q", reqID)
		}
	})
}
