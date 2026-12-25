package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/config"
	"github.com/muhamadnurfi/progshol-app/api/internal/middleware"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	jwtpkg "github.com/muhamadnurfi/progshol-app/api/internal/pkg/jwt"
	"github.com/muhamadnurfi/progshol-app/api/internal/testutil"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

const testJWTSecret = "progshol-integration-test-jwt-secret"

type integrationEnv struct {
	db       *gorm.DB
	cfg      *config.Config
	router   *gin.Engine
	fixtures *testutil.Fixtures
}

func setupIntegrationEnv(t *testing.T) *integrationEnv {
	t.Helper()
	gin.SetMode(gin.TestMode)

	db := testutil.SetupPostgresTestDB(t)
	fixtures := testutil.SeedFixtures(t, db)

	cfg := &config.Config{
		AppEnv:               "test",
		Port:                 "0",
		FrontendURL:          "http://localhost:3000",
		JWTSecret:            testJWTSecret,
		LoginRateLimitPerMin: 10,
	}

	router, rl := newRouter(db, cfg)
	t.Cleanup(func() {
		rl.Stop()
	})

	return &integrationEnv{
		db:       db,
		cfg:      cfg,
		router:   router,
		fixtures: fixtures,
	}
}

func (e *integrationEnv) cookieFor(t *testing.T, u models.User) *http.Cookie {
	t.Helper()
	tok, err := jwtpkg.GenerateToken(e.cfg.JWTSecret, u.ID, u.Email, u.Role.Code, u.DivisionID, time.Hour)
	require.NoError(t, err)
	return &http.Cookie{
		Name:  middleware.AccessTokenCookie,
		Value: tok,
	}
}

func (e *integrationEnv) doJSON(t *testing.T, method, path string, body any, cookie *http.Cookie, remoteAddr string) *httptest.ResponseRecorder {
	t.Helper()

	var reader *bytes.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		require.NoError(t, err)
		reader = bytes.NewReader(raw)
	} else {
		reader = bytes.NewReader(nil)
	}

	req := httptest.NewRequest(method, path, reader)
	req.Header.Set("Content-Type", "application/json")
	if remoteAddr != "" {
		req.RemoteAddr = remoteAddr
	} else {
		req.RemoteAddr = "198.51.100.10:12345"
	}
	if cookie != nil {
		req.AddCookie(cookie)
	}

	w := httptest.NewRecorder()
	e.router.ServeHTTP(w, req)
	return w
}

func decodeJSONMap(t *testing.T, w *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var out map[string]any
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &out), "respons bukan JSON valid: %s", w.Body.String())
	return out
}

func findCookie(cookies []*http.Cookie, name string) *http.Cookie {
	for _, c := range cookies {
		if c.Name == name {
			return c
		}
	}
	return nil
}

func (e *integrationEnv) createProgramViaAPI(
	t *testing.T,
	actor models.User,
	workYearID string,
	divisionID string,
	supportingDivIDs []string,
	name string,
) (programID string, firstBudgetID string) {
	t.Helper()

	payload := map[string]any{
		"name":                    name,
		"description":             "Deskripsi lengkap program amal solih untuk pengujian integrasi",
		"objective":               "Meningkatkan kegiatan positif organisasi sesuai target tahunan",
		"work_year_id":            workYearID,
		"division_id":             divisionID,
		"pic_user_id":             actor.ID,
		"start_date":              "2026-04-01",
		"end_date":                "2026-06-30",
		"target_audience":         "Seluruh warga organisasi",
		"expected_output":         "Laporan kegiatan dan dokumentasi lengkap",
		"supporting_division_ids": supportingDivIDs,
		"budgets": []map[string]any{
			{
				"item_name":   "Konsumsi Kegiatan",
				"description": "Snack dan makan siang peserta",
				"quantity":    100,
				"unit":        "paket",
				"unit_price":  50_000,
			},
			{
				"item_name":   "Sewa Sound System",
				"description": "Perlengkapan audio utama",
				"quantity":    2,
				"unit":        "hari",
				"unit_price":  1_500_000,
			},
		},
	}

	w := e.doJSON(t, http.MethodPost, "/api/v1/programs", payload, e.cookieFor(t, actor), "")
	require.Equal(t, http.StatusCreated, w.Code, "gagal create program: %s", w.Body.String())

	resp := decodeJSONMap(t, w)
	data := resp["data"].(map[string]any)
	programID = data["id"].(string)

	budgets := data["budgets"].([]any)
	require.NotEmpty(t, budgets)
	firstBudgetID = budgets[0].(map[string]any)["id"].(string)
	return programID, firstBudgetID
}
