package main

import (
	"net/http"
	"strings"
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/middleware"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/muhamadnurfi/progshol-app/api/internal/testutil"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestIntegration_AuthLoginChangePasswordLogoutAndAudit(t *testing.T) {
	env := setupIntegrationEnv(t)

	t.Run("login succeeds with email and username (case-insensitive) without leaking password_hash", func(t *testing.T) {
		// 1. Login via email
		wEmail := env.doJSON(t, http.MethodPost, "/api/v1/auth/login", map[string]any{
			"identifier": "ADMIN@Progshol.Local",
			"password":   testutil.DefaultTestPassword,
		}, nil, "203.0.113.1:10001")

		require.Equal(t, http.StatusOK, wEmail.Code, wEmail.Body.String())
		assert.NotContains(t, strings.ToLower(wEmail.Body.String()), "password_hash")
		assert.NotContains(t, wEmail.Body.String(), testutil.DefaultTestPassword)
		assert.NotEmpty(t, wEmail.Header().Get(middleware.RequestIDHeader))
		assert.Equal(t, "nosniff", wEmail.Header().Get("X-Content-Type-Options"))
		assert.Equal(t, "DENY", wEmail.Header().Get("X-Frame-Options"))

		cookieEmail := findCookie(wEmail.Result().Cookies(), middleware.AccessTokenCookie)
		require.NotNil(t, cookieEmail)
		assert.True(t, cookieEmail.HttpOnly)
		assert.NotEmpty(t, cookieEmail.Value)

		// 2. Login via username (case-insensitive)
		wUser := env.doJSON(t, http.MethodPost, "/api/v1/auth/login", map[string]any{
			"identifier": "PENEROBOS",
			"password":   testutil.DefaultTestPassword,
		}, nil, "203.0.113.2:10002")

		require.Equal(t, http.StatusOK, wUser.Code, wUser.Body.String())
		cookieUser := findCookie(wUser.Result().Cookies(), middleware.AccessTokenCookie)
		require.NotNil(t, cookieUser)

		// 3. Verifikasi /auth/me dengan cookie login
		wMe := env.doJSON(t, http.MethodGet, "/api/v1/auth/me", nil, cookieUser, "")
		require.Equal(t, http.StatusOK, wMe.Code)
		assert.Contains(t, wMe.Body.String(), env.fixtures.DivisiPenerobos.Email)
		assert.NotContains(t, strings.ToLower(wMe.Body.String()), "password")

		// 4. Logout & pastikan cookie dihapus dan tercatat di audit_logs
		wLogout := env.doJSON(t, http.MethodPost, "/api/v1/auth/logout", nil, cookieUser, "")
		require.Equal(t, http.StatusOK, wLogout.Code)
		cleared := findCookie(wLogout.Result().Cookies(), middleware.AccessTokenCookie)
		require.NotNil(t, cleared)
		assert.Equal(t, -1, cleared.MaxAge)
	})

	t.Run("rejects wrong password with 401 and inactive user with 403", func(t *testing.T) {
		wWrong := env.doJSON(t, http.MethodPost, "/api/v1/auth/login", map[string]any{
			"identifier": "admin",
			"password":   "PasswordSalah123!",
		}, nil, "203.0.113.3:10003")
		assert.Equal(t, http.StatusUnauthorized, wWrong.Code)

		wInactive := env.doJSON(t, http.MethodPost, "/api/v1/auth/login", map[string]any{
			"identifier": "nonaktif",
			"password":   testutil.DefaultTestPassword,
		}, nil, "203.0.113.4:10004")
		assert.Equal(t, http.StatusForbidden, wInactive.Code)
	})

	t.Run("self-service change-password validates current password, rejects identical password, and updates hash", func(t *testing.T) {
		cookie := env.cookieFor(t, env.fixtures.DivisiPPG)

		// Password lama salah -> 400
		wBadCurrent := env.doJSON(t, http.MethodPost, "/api/v1/auth/change-password", map[string]any{
			"current_password": "WrongOldPassword1!",
			"new_password":     "NewSecurePass2026!",
			"confirm_password": "NewSecurePass2026!",
		}, cookie, "")
		assert.Equal(t, http.StatusBadRequest, wBadCurrent.Code)

		// Password baru sama dengan password saat ini -> 400
		wSame := env.doJSON(t, http.MethodPost, "/api/v1/auth/change-password", map[string]any{
			"current_password": testutil.DefaultTestPassword,
			"new_password":     testutil.DefaultTestPassword,
			"confirm_password": testutil.DefaultTestPassword,
		}, cookie, "")
		assert.Equal(t, http.StatusBadRequest, wSame.Code)

		// Ganti password valid -> 200
		const updatedPassword = "PpgUpdatedPass2026!"
		wOK := env.doJSON(t, http.MethodPost, "/api/v1/auth/change-password", map[string]any{
			"current_password": testutil.DefaultTestPassword,
			"new_password":     updatedPassword,
			"confirm_password": updatedPassword,
		}, cookie, "")
		require.Equal(t, http.StatusOK, wOK.Code, wOK.Body.String())

		// Password lama tidak lagi diterima, password baru berhasil login
		wOldLogin := env.doJSON(t, http.MethodPost, "/api/v1/auth/login", map[string]any{
			"identifier": "ppg",
			"password":   testutil.DefaultTestPassword,
		}, nil, "203.0.113.5:10005")
		assert.Equal(t, http.StatusUnauthorized, wOldLogin.Code)

		wNewLogin := env.doJSON(t, http.MethodPost, "/api/v1/auth/login", map[string]any{
			"identifier": "ppg",
			"password":   updatedPassword,
		}, nil, "203.0.113.6:10006")
		assert.Equal(t, http.StatusOK, wNewLogin.Code)
	})

	t.Run("audit_logs record auth events without leaking passwords or hashes", func(t *testing.T) {
		var logs []models.AuditLog
		require.NoError(t, env.db.Where("action IN ?", []string{
			"auth.login",
			"auth.login_failed",
			"auth.logout",
			"auth.password_changed",
		}).Find(&logs).Error)

		actionsSeen := make(map[string]bool)
		for _, entry := range logs {
			actionsSeen[entry.Action] = true
			if entry.BeforeData != nil {
				lower := strings.ToLower(*entry.BeforeData)
				assert.NotContains(t, lower, "password")
				assert.NotContains(t, *entry.BeforeData, testutil.DefaultTestPassword)
				assert.NotContains(t, *entry.BeforeData, "$2a$")
			}
			if entry.AfterData != nil {
				lower := strings.ToLower(*entry.AfterData)
				assert.NotContains(t, lower, "password")
				assert.NotContains(t, *entry.AfterData, testutil.DefaultTestPassword)
				assert.NotContains(t, *entry.AfterData, "PpgUpdatedPass2026!")
				assert.NotContains(t, *entry.AfterData, "$2a$")
			}
		}

		assert.True(t, actionsSeen["auth.login"], "harus ada audit log auth.login")
		assert.True(t, actionsSeen["auth.login_failed"], "harus ada audit log auth.login_failed")
		assert.True(t, actionsSeen["auth.logout"], "harus ada audit log auth.logout")
		assert.True(t, actionsSeen["auth.password_changed"], "harus ada audit log auth.password_changed")
	})

	t.Run("login endpoint rate limits after 10 attempts per minute with 429 and Retry-After", func(t *testing.T) {
		const attackerIP = "198.51.100.99:44444"
		for i := 1; i <= 10; i++ {
			w := env.doJSON(t, http.MethodPost, "/api/v1/auth/login", map[string]any{
				"identifier": "admin",
				"password":   "WrongPassword123!",
			}, nil, attackerIP)
			require.Equal(t, http.StatusUnauthorized, w.Code, "percobaan ke-%d seharusnya mencapai handler login (401)", i)
		}

		// Percobaan ke-11 harus diblokir rate limiter dengan 429 + Retry-After
		wBlocked := env.doJSON(t, http.MethodPost, "/api/v1/auth/login", map[string]any{
			"identifier": "admin",
			"password":   testutil.DefaultTestPassword,
		}, nil, attackerIP)
		require.Equal(t, http.StatusTooManyRequests, wBlocked.Code)
		assert.NotEmpty(t, wBlocked.Header().Get("Retry-After"))
	})
}
