package main

import (
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestIntegration_ProgramLifecycleBudgetRealizationAndEvaluation(t *testing.T) {
	env := setupIntegrationEnv(t)

	divPenerobosID := env.fixtures.Divisions["penerobos"].ID
	progID, firstBudgetID := env.createProgramViaAPI(
		t,
		env.fixtures.DivisiPenerobos,
		env.fixtures.ActiveWorkYear.ID,
		divPenerobosID,
		nil,
		"Bakti Sosial Ramadhan",
	)

	// Transaksi tidak boleh dicatat saat status masih draft (409)
	wTxDraft := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/budget-transactions", progID), map[string]any{
		"budget_item_id":   firstBudgetID,
		"transaction_date": "2026-04-05",
		"description":      "Belanja awal sebelum disetujui",
		"amount":           500_000,
	}, env.cookieFor(t, env.fixtures.Keuangan), "")
	assert.Equal(t, http.StatusConflict, wTxDraft.Code)

	// Submit -> Approve
	require.Equal(t, http.StatusOK, env.doJSON(t, http.MethodPatch, fmt.Sprintf("/api/v1/programs/%s/submit", progID), nil, env.cookieFor(t, env.fixtures.DivisiPenerobos), "").Code)

	// Program berstatus submitted tidak boleh diedit langsung (400)
	wEditSubmitted := env.doJSON(t, http.MethodPut, fmt.Sprintf("/api/v1/programs/%s", progID), map[string]any{
		"name":            "Edit Saat Submitted",
		"description":     "Tidak boleh diubah saat menunggu persetujuan",
		"objective":       "Validasi kunci status submitted",
		"work_year_id":    env.fixtures.ActiveWorkYear.ID,
		"division_id":     divPenerobosID,
		"pic_user_id":     env.fixtures.DivisiPenerobos.ID,
		"start_date":      "2026-04-01",
		"end_date":        "2026-06-30",
		"target_audience": "Jamaah",
		"expected_output": "Output",
	}, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
	assert.Equal(t, http.StatusBadRequest, wEditSubmitted.Code)

	require.Equal(t, http.StatusOK, env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/approvals", progID), map[string]any{
		"decision": "approved",
		"notes":    "Disetujui untuk pelaksanaan",
	}, env.cookieFor(t, env.fixtures.Keimaman1), "").Code)

	// Keuangan mencatat transaksi valid (Rp 3.000.000 dari pagu item Rp 5.000.000)
	wTxOK := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/budget-transactions", progID), map[string]any{
		"budget_item_id":   firstBudgetID,
		"transaction_date": "2026-04-10",
		"description":      "Pembayaran DP konsumsi 60 paket",
		"amount":           3_000_000,
	}, env.cookieFor(t, env.fixtures.Keuangan), "")
	require.Equal(t, http.StatusCreated, wTxOK.Code, wTxOK.Body.String())

	// Transaksi melebihi sisa pagu Rp 2.000.000 harus ditolak (409)
	wTxOver := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/budget-transactions", progID), map[string]any{
		"budget_item_id":   firstBudgetID,
		"transaction_date": "2026-04-11",
		"description":      "Pengeluaran melebihi sisa pagu",
		"amount":           2_500_000,
	}, env.cookieFor(t, env.fixtures.Keuangan), "")
	assert.Equal(t, http.StatusConflict, wTxOver.Code)

	// Progres 50% -> in_progress, lalu 100% -> completed
	wProg50 := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/progress", progID), map[string]any{
		"progress_percent": 50,
		"progress_note":    "Persiapan tempat dan distribusi undangan selesai",
	}, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
	require.Equal(t, http.StatusCreated, wProg50.Code)
	assert.Equal(t, "in_progress", decodeJSONMap(t, wProg50)["program_state"].(map[string]any)["status"])

	// Evaluasi sebelum completed ditolak (409 - BR-16)
	wEvalEarly := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/evaluation", progID), map[string]any{
		"status":           "completed",
		"execution_result": "Mencoba evaluasi sebelum selesai",
		"achieved_targets": "Belum selesai",
	}, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
	assert.Equal(t, http.StatusConflict, wEvalEarly.Code)

	wProg100 := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/progress", progID), map[string]any{
		"progress_percent": 100,
		"progress_note":    "Kegiatan selesai dilaksanakan dengan tertib",
	}, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
	require.Equal(t, http.StatusCreated, wProg100.Code)
	assert.Equal(t, "completed", decodeJSONMap(t, wProg100)["program_state"].(map[string]any)["status"])

	// Evaluasi akhir otomatis mengambil total_realization = 3.000.000 dari budget_transactions
	wEvalDone := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/evaluation", progID), map[string]any{
		"status":           "completed",
		"execution_result": "Bakti sosial tersalurkan ke seluruh penerima manfaat",
		"achieved_targets": "100% paket bantuan terdistribusi tepat waktu",
	}, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
	require.Equal(t, http.StatusCreated, wEvalDone.Code, wEvalDone.Body.String())
	evalData := decodeJSONMap(t, wEvalDone)["data"].(map[string]any)
	assert.Equal(t, float64(3_000_000), evalData["total_realization"])
}

func TestIntegration_ArchivedWorkYearReadOnlyAndProgramArchiveFilter(t *testing.T) {
	env := setupIntegrationEnv(t)

	divPenerobosID := env.fixtures.Divisions["penerobos"].ID
	archivedWYID := env.fixtures.ArchivedWorkYear.ID

	t.Run("Tahun Amal Solih arsip (is_active=false) bersifat read-only pada seluruh mutasi", func(t *testing.T) {
		// 1. Create program pada Tahun Amal Solih arsip ditolak 403
		wCreate := env.doJSON(t, http.MethodPost, "/api/v1/programs", map[string]any{
			"name":            "Program Tahun Arsip",
			"description":     "Tidak boleh dibuat pada tahun yang sudah diarsipkan",
			"objective":       "Uji penguncian read-only tahun arsip",
			"work_year_id":    archivedWYID,
			"division_id":     divPenerobosID,
			"pic_user_id":     env.fixtures.DivisiPenerobos.ID,
			"start_date":      "2025-05-01",
			"end_date":        "2025-05-30",
			"target_audience": "Jamaah",
			"expected_output": "Laporan",
		}, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
		assert.Equal(t, http.StatusForbidden, wCreate.Code)

		// Seed program historis berstatus submitted dan approved di Tahun Amal Solih arsip (2025)
		histSubmitted := models.Program{
			Code:           "PRG-2025-001",
			Name:           "Program Historis Submitted 2025",
			Description:    "Program historis tahun lalu",
			Objective:      "Tujuan historis",
			WorkYearID:     archivedWYID,
			DivisionID:     divPenerobosID,
			PICUserID:      env.fixtures.DivisiPenerobos.ID,
			StartDate:      time.Date(2025, 2, 1, 0, 0, 0, 0, time.UTC),
			EndDate:        time.Date(2025, 3, 1, 0, 0, 0, 0, time.UTC),
			TargetAudience: "Jamaah",
			ExpectedOutput: "Output",
			Status:         "submitted",
			CreatedBy:      env.fixtures.DivisiPenerobos.ID,
		}
		require.NoError(t, env.db.Create(&histSubmitted).Error)

		histApproved := models.Program{
			Code:           "PRG-2025-002",
			Name:           "Program Historis Approved 2025",
			Description:    "Program historis disetujui tahun lalu",
			Objective:      "Tujuan historis",
			WorkYearID:     archivedWYID,
			DivisionID:     divPenerobosID,
			PICUserID:      env.fixtures.DivisiPenerobos.ID,
			StartDate:      time.Date(2025, 4, 1, 0, 0, 0, 0, time.UTC),
			EndDate:        time.Date(2025, 5, 1, 0, 0, 0, 0, time.UTC),
			TargetAudience: "Jamaah",
			ExpectedOutput: "Output",
			Status:         "approved",
			CreatedBy:      env.fixtures.DivisiPenerobos.ID,
		}
		require.NoError(t, env.db.Create(&histApproved).Error)

		histBudget := models.ProgramBudget{
			ProgramID:   histApproved.ID,
			ItemName:    "Komponen Historis",
			Quantity:    1,
			Unit:        "paket",
			UnitPrice:   1_000_000,
			TotalAmount: 1_000_000,
		}
		require.NoError(t, env.db.Create(&histBudget).Error)

		// 2. Approval pada tahun arsip ditolak 403
		wApprove := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/approvals", histSubmitted.ID), map[string]any{
			"decision": "approved",
			"notes":    "Mencoba approve tahun arsip",
		}, env.cookieFor(t, env.fixtures.Keimaman1), "")
		assert.Equal(t, http.StatusForbidden, wApprove.Code)

		// 3. Revisi anggaran pada tahun arsip ditolak 403
		wRev := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/budget-revisions", histApproved.ID), map[string]any{
			"reason":         "Mencoba revisi anggaran tahun arsip",
			"proposed_items": []map[string]any{},
		}, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
		assert.Equal(t, http.StatusForbidden, wRev.Code)

		// 4. Transaksi realisasi pada tahun arsip ditolak 403
		wTx := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/budget-transactions", histApproved.ID), map[string]any{
			"budget_item_id":   histBudget.ID,
			"transaction_date": "2025-04-15",
			"description":      "Mencoba catat transaksi tahun arsip",
			"amount":           100_000,
		}, env.cookieFor(t, env.fixtures.Keuangan), "")
		assert.Equal(t, http.StatusForbidden, wTx.Code)

		// 5. Progres pada tahun arsip ditolak 403
		wProg := env.doJSON(t, http.MethodPost, fmt.Sprintf("/api/v1/programs/%s/progress", histApproved.ID), map[string]any{
			"progress_percent": 50,
			"progress_note":    "Mencoba update progres tahun arsip",
		}, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
		assert.Equal(t, http.StatusForbidden, wProg.Code)

		// 6. Membaca (GET) program tahun arsip tetap diizinkan (read-only)
		wRead := env.doJSON(t, http.MethodGet, fmt.Sprintf("/api/v1/programs/%s", histApproved.ID), nil, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
		assert.Equal(t, http.StatusOK, wRead.Code)
	})

	t.Run("Archive program (is_archived) khusus admin dan filter ?archived=false|true|all bekerja akurat", func(t *testing.T) {
		activeProgID, _ := env.createProgramViaAPI(
			t,
			env.fixtures.DivisiPenerobos,
			env.fixtures.ActiveWorkYear.ID,
			divPenerobosID,
			nil,
			"Program Aktif Normal",
		)
		toArchiveProgID, _ := env.createProgramViaAPI(
			t,
			env.fixtures.DivisiPenerobos,
			env.fixtures.ActiveWorkYear.ID,
			divPenerobosID,
			nil,
			"Program Akan Diarsipkan",
		)

		// Non-admin (divisi/keimaman) ditolak 403 saat mencoba mengarsipkan program
		wNonAdminArchive := env.doJSON(t, http.MethodPatch, fmt.Sprintf("/api/v1/programs/%s/archive", toArchiveProgID), map[string]any{
			"is_archived": true,
		}, env.cookieFor(t, env.fixtures.Keimaman1), "")
		assert.Equal(t, http.StatusForbidden, wNonAdminArchive.Code)

		// Admin berhasil mengarsipkan program
		wAdminArchive := env.doJSON(t, http.MethodPatch, fmt.Sprintf("/api/v1/programs/%s/archive", toArchiveProgID), map[string]any{
			"is_archived": true,
		}, env.cookieFor(t, env.fixtures.Admin), "")
		require.Equal(t, http.StatusOK, wAdminArchive.Code)

		// Program yang sudah diarsipkan tidak bisa disubmit/diubah (400)
		wSubmitArchived := env.doJSON(t, http.MethodPatch, fmt.Sprintf("/api/v1/programs/%s/submit", toArchiveProgID), nil, env.cookieFor(t, env.fixtures.DivisiPenerobos), "")
		assert.Equal(t, http.StatusBadRequest, wSubmitArchived.Code)

		// Filter default (archived=false) menyembunyikan program arsip
		wDefault := env.doJSON(t, http.MethodGet, fmt.Sprintf("/api/v1/programs?work_year_id=%s", env.fixtures.ActiveWorkYear.ID), nil, env.cookieFor(t, env.fixtures.Admin), "")
		require.Equal(t, http.StatusOK, wDefault.Code)
		defaultItems := decodeJSONMap(t, wDefault)["data"].([]any)
		assert.Len(t, defaultItems, 1)
		assert.Equal(t, activeProgID, defaultItems[0].(map[string]any)["id"])

		// Filter ?archived=true hanya mengembalikan program arsip
		wOnlyArchived := env.doJSON(t, http.MethodGet, fmt.Sprintf("/api/v1/programs?work_year_id=%s&archived=true", env.fixtures.ActiveWorkYear.ID), nil, env.cookieFor(t, env.fixtures.Admin), "")
		require.Equal(t, http.StatusOK, wOnlyArchived.Code)
		archivedItems := decodeJSONMap(t, wOnlyArchived)["data"].([]any)
		assert.Len(t, archivedItems, 1)
		assert.Equal(t, toArchiveProgID, archivedItems[0].(map[string]any)["id"])

		// Filter ?archived=all mengembalikan keduanya
		wAll := env.doJSON(t, http.MethodGet, fmt.Sprintf("/api/v1/programs?work_year_id=%s&archived=all", env.fixtures.ActiveWorkYear.ID), nil, env.cookieFor(t, env.fixtures.Admin), "")
		require.Equal(t, http.StatusOK, wAll.Code)
		allItems := decodeJSONMap(t, wAll)["data"].([]any)
		assert.Len(t, allItems, 2)

		// Filter invalid ditolak 400
		wInvalid := env.doJSON(t, http.MethodGet, "/api/v1/programs?archived=invalid", nil, env.cookieFor(t, env.fixtures.Admin), "")
		assert.Equal(t, http.StatusBadRequest, wInvalid.Code)
	})
}
