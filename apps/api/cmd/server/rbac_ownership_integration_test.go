package main

import (
	"fmt"
	"net/http"
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestIntegration_RBACAuditLogsAndExecutiveWidget(t *testing.T) {
	env := setupIntegrationEnv(t)

	// Buat minimal satu entri audit via login agar audit_logs tidak kosong
	wLogin := env.doJSON(t, http.MethodPost, "/api/v1/auth/login", map[string]any{
		"identifier": "admin",
		"password":   "Progshol2026!",
	}, nil, "203.0.113.50:20001")
	require.Equal(t, http.StatusOK, wLogin.Code)

	t.Run("/api/v1/audit-logs hanya mengizinkan admin (403 untuk keimaman, keuangan, divisi)", func(t *testing.T) {
		wUnauth := env.doJSON(t, http.MethodGet, "/api/v1/audit-logs", nil, nil, "")
		assert.Equal(t, http.StatusUnauthorized, wUnauth.Code)

		wAdmin := env.doJSON(t, http.MethodGet, "/api/v1/audit-logs", nil, env.cookieFor(t, env.fixtures.Admin), "")
		require.Equal(t, http.StatusOK, wAdmin.Code)
		adminBody := decodeJSONMap(t, wAdmin)
		assert.NotEmpty(t, adminBody["data"])

		for name, user := range map[string]models.User{
			"keimaman": env.fixtures.Keimaman1,
			"keuangan": env.fixtures.Keuangan,
			"divisi":   env.fixtures.DivisiPenerobos,
		} {
			t.Run(name, func(t *testing.T) {
				w := env.doJSON(t, http.MethodGet, "/api/v1/audit-logs", nil, env.cookieFor(t, user), "")
				assert.Equal(t, http.StatusForbidden, w.Code)
			})
		}
	})

	t.Run("dashboard executive recent_activities hanya muncul untuk admin", func(t *testing.T) {
		wAdmin := env.doJSON(t, http.MethodGet, "/api/v1/dashboard/executive", nil, env.cookieFor(t, env.fixtures.Admin), "")
		require.Equal(t, http.StatusOK, wAdmin.Code)
		adminData := decodeJSONMap(t, wAdmin)["data"].(map[string]any)
		assert.NotEmpty(t, adminData["recent_activities"])

		for _, user := range []models.User{env.fixtures.Keimaman1, env.fixtures.Keuangan, env.fixtures.DivisiPenerobos} {
			w := env.doJSON(t, http.MethodGet, "/api/v1/dashboard/executive", nil, env.cookieFor(t, user), "")
			require.Equal(t, http.StatusOK, w.Code)
			data := decodeJSONMap(t, w)["data"].(map[string]any)
			assert.Empty(t, data["recent_activities"], "role %s tidak boleh melihat recent_activities", user.Role.Code)
		}
	})
}

func TestIntegration_AntiSelfApprovalAndKeuanganGuard(t *testing.T) {
	env := setupIntegrationEnv(t)

	// Keimaman1 membuat dan mengajukan programnya sendiri
	progID, firstBudgetID := env.createProgramViaAPI(
		t,
		env.fixtures.Keimaman1,
		env.fixtures.ActiveWorkYear.ID,
		env.fixtures.Divisions["keimaman"].ID,
		nil,
		"Program Pembinaan Keimaman 2026",
	)

	wSubmit := env.doJSON(t, http.MethodPatch, fmt.Sprintf("/api/v1/programs/%s/submit", progID), nil, env.cookieFor(t, env.fixtures.Keimaman1), "")
	require.Equal(t, http.StatusOK, wSubmit.Code)

	// BR-07: Keuangan tidak boleh menyetujui/menolak program (403)
	wKeuApprove := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/approvals", progID), map[string]any{
		"decision": "approved",
		"notes":    "Keuangan mencoba menyetujui",
	}, env.cookieFor(t, env.fixtures.Keuangan), "")
	assert.Equal(t, http.StatusForbidden, wKeuApprove.Code)

	// BR-06: Keimaman1 tidak boleh menyetujui program yang dibuatnya sendiri (403)
	wSelfApprove := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/approvals", progID), map[string]any{
		"decision": "approved",
		"notes":    "Menyetujui program sendiri",
	}, env.cookieFor(t, env.fixtures.Keimaman1), "")
	assert.Equal(t, http.StatusForbidden, wSelfApprove.Code)

	// Anggota Keimaman lain (Keimaman2) boleh menyetujui (200)
	wOtherApprove := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/approvals", progID), map[string]any{
		"decision": "approved",
		"notes":    "Disetujui oleh anggota Keimaman lain",
	}, env.cookieFor(t, env.fixtures.Keimaman2), "")
	require.Equal(t, http.StatusOK, wOtherApprove.Code, wOtherApprove.Body.String())

	// BR-06 pada Budget Revision: Admin membuat revisi anggaran, lalu Admin yang sama ditolak memutuskan revisinya sendiri
	wCreateRev := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/budget-revisions", progID), map[string]any{
		"reason": "Penyesuaian jumlah peserta pembinaan tahunan",
		"proposed_items": []map[string]any{
			{
				"id":          firstBudgetID,
				"item_name":   "Konsumsi Kegiatan",
				"description": "Tambahan paket konsumsi",
				"quantity":    120,
				"unit":        "paket",
				"unit_price":  50_000,
			},
		},
	}, env.cookieFor(t, env.fixtures.Admin), "")
	require.Equal(t, http.StatusCreated, wCreateRev.Code, wCreateRev.Body.String())
	revID := decodeJSONMap(t, wCreateRev)["data"].(map[string]any)["id"].(string)

	wSelfRevApprove := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/budget-revisions/%s/approvals", revID), map[string]any{
		"decision": "approved",
		"notes":    "Admin mencoba menyetujui revisinya sendiri",
	}, env.cookieFor(t, env.fixtures.Admin), "")
	assert.Equal(t, http.StatusForbidden, wSelfRevApprove.Code)

	wKeimamanRevApprove := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/budget-revisions/%s/approvals", revID), map[string]any{
		"decision": "approved",
		"notes":    "Revisi wajar dan disetujui Keimaman",
	}, env.cookieFor(t, env.fixtures.Keimaman2), "")
	require.Equal(t, http.StatusOK, wKeimamanRevApprove.Code, wKeimamanRevApprove.Body.String())
}

func TestIntegration_DivisionOwnershipAndReportsRBAC(t *testing.T) {
	env := setupIntegrationEnv(t)

	divPenerobosID := env.fixtures.Divisions["penerobos"].ID
	divPPGID := env.fixtures.Divisions["ppg"].ID

	// Program milik Penerobos dengan PPG sebagai divisi pendukung (BR-02)
	progPenerobosID, _ := env.createProgramViaAPI(
		t,
		env.fixtures.DivisiPenerobos,
		env.fixtures.ActiveWorkYear.ID,
		divPenerobosID,
		[]string{divPPGID},
		"Pengajian Akbar Penerobos",
	)

	// Program milik PPG (Penerobos tidak terkait sama sekali)
	progPPGID, _ := env.createProgramViaAPI(
		t,
		env.fixtures.DivisiPPG,
		env.fixtures.ActiveWorkYear.ID,
		divPPGID,
		nil,
		"Festival Caberawit PPG",
	)

	// Penerobos tidak boleh melihat detail program PPG (403)
	wGetOther := env.doJSON(t, http.MethodGet, fmt.Sprintf("/api/v1/programs/%s", progPPGID), nil, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
	assert.Equal(t, http.StatusForbidden, wGetOther.Code)

	// PPG (divisi pendukung) boleh melihat detail program Penerobos (200), tapi tidak boleh mengubah/submit (403 - BR-02)
	wGetSupport := env.doJSON(t, http.MethodGet, fmt.Sprintf("/api/v1/programs/%s", progPenerobosID), nil, env.cookieFor(t, env.fixtures.DivisiPPG), "")
	assert.Equal(t, http.StatusOK, wGetSupport.Code)

	wSubmitSupport := env.doJSON(t, http.MethodPatch, fmt.Sprintf("/api/v1/programs/%s/submit", progPenerobosID), nil, env.cookieFor(t, env.fixtures.DivisiPPG), "")
	assert.Equal(t, http.StatusForbidden, wSubmitSupport.Code)

	// Selesaikan program Penerobos (submit -> approve -> progress 100%) untuk uji evaluasi lintas divisi
	require.Equal(t, http.StatusOK, env.doJSON(t, http.MethodPatch, fmt.Sprintf("/api/v1/programs/%s/submit", progPenerobosID), nil, env.cookieFor(t, env.fixtures.DivisiPenerobos), "").Code)
	require.Equal(t, http.StatusOK, env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/approvals", progPenerobosID), map[string]any{
		"decision": "approved",
		"notes":    "Disetujui Keimaman",
	}, env.cookieFor(t, env.fixtures.Keimaman1), "").Code)

	// Divisi lain (PPG) tidak boleh mencatat progres program Penerobos (403)
	wProgOther := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/progress", progPenerobosID), map[string]any{
		"progress_percent": 100,
		"progress_note":    "PPG mencoba melaporkan progres divisi lain",
	}, env.cookieFor(t, env.fixtures.DivisiPPG), "")
	assert.Equal(t, http.StatusForbidden, wProgOther.Code)

	// Penerobos melaporkan progres 100% -> status otomatis menjadi completed
	wProgOwner := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/progress", progPenerobosID), map[string]any{
		"progress_percent": 100,
		"progress_note":    "Seluruh rangkaian acara pengajian telah selesai dilaksanakan",
	}, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
	require.Equal(t, http.StatusCreated, wProgOwner.Code, wProgOwner.Body.String())

	// PPG (divisi pendukung) tidak boleh mengevaluasi program Penerobos (403)
	wEvalOther := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/evaluation", progPenerobosID), map[string]any{
		"status":           "completed",
		"execution_result": "Mencoba mengisi evaluasi program divisi lain",
		"achieved_targets": "Target tidak berwenang",
	}, env.cookieFor(t, env.fixtures.DivisiPPG), "")
	assert.Equal(t, http.StatusForbidden, wEvalOther.Code)

	// Penerobos berhasil mengevaluasi program divisinya sendiri (201)
	wEvalOwner := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/evaluation", progPenerobosID), map[string]any{
		"status":           "completed",
		"execution_result": "Pengajian berjalan tertib dan dihadiri 200 jamaah",
		"achieved_targets": "Seluruh target kehadiran dan materi tercapai 100%",
	}, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
	require.Equal(t, http.StatusCreated, wEvalOwner.Code, wEvalOwner.Body.String())

	// Reports RBAC: divisi ditolak (403) di /api/v1/reports/annual-summary, sedangkan admin/keimaman/keuangan boleh (200)
	wAnnualDivisi := env.doJSON(t, http.MethodGet, "/api/v1/reports/annual-summary", nil, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
	assert.Equal(t, http.StatusForbidden, wAnnualDivisi.Code)

	for _, allowed := range []models.User{env.fixtures.Admin, env.fixtures.Keimaman1, env.fixtures.Keuangan} {
		wAnnual := env.doJSON(t, http.MethodGet, "/api/v1/reports/annual-summary", nil, env.cookieFor(t, allowed), "")
		assert.Equal(t, http.StatusOK, wAnnual.Code, "role %s seharusnya dapat mengakses annual-summary", allowed.Role.Code)
	}

	// Divisi ditolak (403) jika mencoba override filter ?division_id= ke divisi lain di /api/v1/reports/programs
	wReportOverride := env.doJSON(
		t,
		http.MethodGet,
		fmt.Sprintf("/api/v1/reports/programs?division_id=%s", divPPGID),
		nil,
		env.cookieFor(t, env.fixtures.DivisiPenerobos),
		"",
	)
	assert.Equal(t, http.StatusForbidden, wReportOverride.Code)
}
