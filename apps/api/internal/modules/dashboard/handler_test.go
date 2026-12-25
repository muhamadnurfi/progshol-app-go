package dashboard

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func strPtr(s string) *string {
	return &s
}

func TestCalcPercent(t *testing.T) {
	assert.Equal(t, float64(0), calcPercent(1_000_000, 0))
	assert.Equal(t, float64(0), calcPercent(1_000_000, -50))
	assert.Equal(t, float64(50), calcPercent(5_000_000, 10_000_000))
	assert.Equal(t, 66.67, calcPercent(2, 3))
	assert.Equal(t, float64(100), calcPercent(10_000_000, 10_000_000))
}

func TestSumProgramBudgetInt64(t *testing.T) {
	budgets := []models.ProgramBudget{
		{TotalAmount: 3_250_000_000},
		{TotalAmount: 1_750_000_000},
	}
	assert.Equal(t, int64(5_000_000_000), sumProgramBudget(budgets))
	assert.Equal(t, int64(0), sumProgramBudget(nil))
}

func TestParseRawJSONAndAuditLogResponses(t *testing.T) {
	assert.Nil(t, parseRawJSON(nil))
	assert.Nil(t, parseRawJSON(strPtr("   ")))
	assert.Nil(t, parseRawJSON(strPtr("null")))

	valid := parseRawJSON(strPtr(`{"status":"approved"}`))
	assert.JSONEq(t, `{"status":"approved"}`, string(valid))

	plain := parseRawJSON(strPtr("non-json-text"))
	var decoded string
	require.NoError(t, json.Unmarshal(plain, &decoded))
	assert.Equal(t, "non-json-text", decoded)

	now := time.Now().UTC()
	logs := []models.AuditLog{
		{
			ID:         "log-1",
			UserID:     strPtr("user-1"),
			Action:     "auth.login",
			EntityType: "auth",
			EntityID:   strPtr("user-1"),
			AfterData:  strPtr(`{"email":"admin@progshol.local","login_via":"username"}`),
			IPAddress:  "127.0.0.1",
			UserAgent:  "test-agent",
			CreatedAt:  now,
		},
	}

	resp := toAuditLogResponses(logs)
	require.Len(t, resp, 1)
	assert.Equal(t, "auth.login", resp[0].Action)
	assert.Nil(t, resp[0].BeforeData)
	assert.JSONEq(t, `{"email":"admin@progshol.local","login_via":"username"}`, string(resp[0].AfterData))
}

func TestEmptyDashboardResponseAndUUIDValidator(t *testing.T) {
	wy := &models.WorkYear{ID: "11111111-1111-1111-1111-111111111111", Year: 2026, IsActive: true}
	resp := emptyDashboardResponse(wy)
	data, ok := resp["data"].(map[string]any)
	if !ok {
		// gin.H underlying type
		raw, err := json.Marshal(resp)
		require.NoError(t, err)
		var parsed map[string]map[string]any
		require.NoError(t, json.Unmarshal(raw, &parsed))
		data = parsed["data"]
	}
	assert.NotNil(t, data["selected_work_year"])
	assert.Empty(t, data["recent_activities"])

	// Regresi: recent_activities saat program kosong harus masuk ke data.recent_activities, bukan root JSON
	setDashboardRecentActivities(resp, []AuditLogResponse{
		{ID: "log-1", Action: "auth.login", EntityType: "auth"},
	})
	_, leakedAtRoot := resp["recent_activities"]
	assert.False(t, leakedAtRoot, "recent_activities tidak boleh berada di root JSON")

	rawAfter, err := json.Marshal(resp)
	require.NoError(t, err)
	var parsedAfter map[string]map[string]any
	require.NoError(t, json.Unmarshal(rawAfter, &parsedAfter))
	assert.Len(t, parsedAfter["data"]["recent_activities"], 1)

	assert.True(t, isValidUUID("11111111-1111-1111-1111-111111111111"))
	assert.False(t, isValidUUID("invalid-uuid"))
}
