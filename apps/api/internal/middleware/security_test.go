package middleware

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

var uuidV4Regex = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)

func TestSecurityHeadersAndRequestID(t *testing.T) {
	gin.SetMode(gin.TestMode)

	r := gin.New()
	r.Use(RequestID(), SecurityHeaders())
	r.GET("/ping", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"request_id": c.GetString(RequestIDKey)})
	})

	t.Run("generates UUID v4 when X-Request-Id is absent and sets all security headers", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/ping", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)

		reqID := w.Header().Get(RequestIDHeader)
		assert.Regexp(t, uuidV4Regex, reqID)

		var payload map[string]string
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &payload))
		assert.Equal(t, reqID, payload["request_id"], "context request_id harus identik dengan response header")

		assert.Equal(t, "nosniff", w.Header().Get("X-Content-Type-Options"))
		assert.Equal(t, "DENY", w.Header().Get("X-Frame-Options"))
		assert.Equal(t, "strict-origin-when-cross-origin", w.Header().Get("Referrer-Policy"))
		assert.Equal(t, "camera=(), microphone=(), geolocation=(), payment=()", w.Header().Get("Permissions-Policy"))
	})

	t.Run("preserves valid incoming X-Request-Id", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/ping", nil)
		req.Header.Set(RequestIDHeader, "req-client-12345")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		assert.Equal(t, "req-client-12345", w.Header().Get(RequestIDHeader))
	})

	t.Run("replaces invalid incoming X-Request-Id values", func(t *testing.T) {
		invalidIDs := map[string]string{
			"whitespace_and_crlf": "bad id\r\nX-Injected: 1",
			"too_long":            strings.Repeat("a", 129),
			"non_ascii":           "req-🚀-id",
		}

		for name, badID := range invalidIDs {
			t.Run(name, func(t *testing.T) {
				req := httptest.NewRequest(http.MethodGet, "/ping", nil)
				req.Header.Set(RequestIDHeader, badID)
				w := httptest.NewRecorder()
				r.ServeHTTP(w, req)

				require.Equal(t, http.StatusOK, w.Code)
				reqID := w.Header().Get(RequestIDHeader)
				assert.Regexp(t, uuidV4Regex, reqID)
				assert.NotEqual(t, badID, reqID)
			})
		}
	})
}
