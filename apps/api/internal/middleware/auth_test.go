package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	jwtpkg "github.com/muhamadnurfi/progshol-app/api/internal/pkg/jwt"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRequireAuthMiddleware(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const secret = "middleware-test-secret"

	validToken, err := jwtpkg.GenerateToken(secret, "user-1", "admin@progshol.local", "admin", nil, time.Hour)
	require.NoError(t, err)

	expiredToken, err := jwtpkg.GenerateToken(secret, "user-1", "admin@progshol.local", "admin", nil, -time.Minute)
	require.NoError(t, err)

	r := gin.New()
	r.GET("/protected", RequireAuth(secret), func(c *gin.Context) {
		claims := c.MustGet(AuthUserKey).(*jwtpkg.Claims)
		c.JSON(http.StatusOK, gin.H{"user_id": claims.UserID, "role": claims.RoleCode})
	})

	t.Run("rejects request without cookie or authorization header", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/protected", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		assert.Equal(t, http.StatusUnauthorized, w.Code)
	})

	t.Run("accepts valid HTTP-only access_token cookie", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/protected", nil)
		req.AddCookie(&http.Cookie{Name: AccessTokenCookie, Value: validToken})
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		assert.Equal(t, http.StatusOK, w.Code)
		assert.Contains(t, w.Body.String(), `"user_id":"user-1"`)
	})

	t.Run("accepts valid Bearer token fallback when cookie is absent", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/protected", nil)
		req.Header.Set("Authorization", "Bearer "+validToken)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		assert.Equal(t, http.StatusOK, w.Code)
	})

	t.Run("rejects invalid or expired token", func(t *testing.T) {
		for name, tok := range map[string]string{
			"invalid": "broken.token.value",
			"expired": expiredToken,
		} {
			t.Run(name, func(t *testing.T) {
				req := httptest.NewRequest(http.MethodGet, "/protected", nil)
				req.AddCookie(&http.Cookie{Name: AccessTokenCookie, Value: tok})
				w := httptest.NewRecorder()
				r.ServeHTTP(w, req)

				assert.Equal(t, http.StatusUnauthorized, w.Code)
			})
		}
	})
}

func TestRequireRolesMiddleware(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const secret = "rbac-test-secret"

	r := gin.New()
	r.GET("/admin-only", RequireAuth(secret), RequireRoles("admin"), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"ok": true})
	})
	r.GET("/no-auth-context", RequireRoles("admin"), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"ok": true})
	})

	t.Run("returns 401 if RequireRoles runs without auth context", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/no-auth-context", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		assert.Equal(t, http.StatusUnauthorized, w.Code)
	})

	t.Run("allows admin and rejects keimaman, keuangan, and divisi with 403", func(t *testing.T) {
		cases := []struct {
			role     string
			wantCode int
		}{
			{"admin", http.StatusOK},
			{"keimaman", http.StatusForbidden},
			{"keuangan", http.StatusForbidden},
			{"divisi", http.StatusForbidden},
		}

		for _, tc := range cases {
			t.Run(tc.role, func(t *testing.T) {
				tok, err := jwtpkg.GenerateToken(secret, "u-"+tc.role, tc.role+"@progshol.local", tc.role, nil, time.Hour)
				require.NoError(t, err)

				req := httptest.NewRequest(http.MethodGet, "/admin-only", nil)
				req.AddCookie(&http.Cookie{Name: AccessTokenCookie, Value: tok})
				w := httptest.NewRecorder()
				r.ServeHTTP(w, req)

				assert.Equal(t, tc.wantCode, w.Code)
			})
		}
	})
}
