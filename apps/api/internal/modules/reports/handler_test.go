package reports

import (
	"net/http"
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
)

func strPtr(s string) *string {
	return &s
}

func TestCanAccessReport(t *testing.T) {
	roles := []string{"admin", "keimaman", "keuangan", "divisi"}
	reportTypes := []string{
		ReportTypePrograms,
		ReportTypeBudgets,
		ReportTypeRealizations,
		ReportTypeEvaluations,
		ReportTypeAnnualSummary,
	}

	for _, role := range roles {
		u := &models.User{ID: "u-1", Role: models.Role{Code: role}}
		for _, rt := range reportTypes {
			got := canAccessReport(u, rt)
			want := true
			if role == "divisi" && rt == ReportTypeAnnualSummary {
				want = false
			}
			if got != want {
				t.Errorf("canAccessReport(role=%s, report=%s) = %v, want %v", role, rt, got, want)
			}
		}
	}
}

func TestEnforceDivisionScope(t *testing.T) {
	divA := "11111111-1111-1111-1111-111111111111"
	divB := "22222222-2222-2222-2222-222222222222"

	divUser := &models.User{
		ID:         "user-div-a",
		Role:       models.Role{Code: "divisi"},
		DivisionID: strPtr(divA),
	}
	divUserNoDiv := &models.User{
		ID:   "user-div-none",
		Role: models.Role{Code: "divisi"},
	}
	adminUser := &models.User{
		ID:   "user-admin",
		Role: models.Role{Code: "admin"},
	}

	t.Run("divisi without query param locked to own division", func(t *testing.T) {
		got, err := enforceDivisionScope(divUser, "")
		if err != nil {
			t.Fatalf("unexpected error: %+v", err)
		}
		if got != divA {
			t.Fatalf("got %q, want %q", got, divA)
		}
	})

	t.Run("divisi passing own division succeeds", func(t *testing.T) {
		got, err := enforceDivisionScope(divUser, divA)
		if err != nil {
			t.Fatalf("unexpected error: %+v", err)
		}
		if got != divA {
			t.Fatalf("got %q, want %q", got, divA)
		}
	})

	t.Run("divisi attempting override to another division gets 403", func(t *testing.T) {
		_, err := enforceDivisionScope(divUser, divB)
		if err == nil || err.Status != http.StatusForbidden {
			t.Fatalf("expected 403 Forbidden, got %+v", err)
		}
	})

	t.Run("divisi without assigned division gets 403", func(t *testing.T) {
		_, err := enforceDivisionScope(divUserNoDiv, "")
		if err == nil || err.Status != http.StatusForbidden {
			t.Fatalf("expected 403 Forbidden, got %+v", err)
		}
	})

	t.Run("admin can filter any valid division or leave empty", func(t *testing.T) {
		got, err := enforceDivisionScope(adminUser, divB)
		if err != nil || got != divB {
			t.Fatalf("expected divB without error, got %q err=%+v", got, err)
		}
		gotEmpty, err := enforceDivisionScope(adminUser, "")
		if err != nil || gotEmpty != "" {
			t.Fatalf("expected empty without error, got %q err=%+v", gotEmpty, err)
		}
	})

	t.Run("invalid UUID rejected with 400", func(t *testing.T) {
		_, err := enforceDivisionScope(adminUser, "not-a-uuid")
		if err == nil || err.Status != http.StatusBadRequest {
			t.Fatalf("expected 400 Bad Request, got %+v", err)
		}
	})
}

func TestValidateProgramScopeAccess(t *testing.T) {
	divA := "11111111-1111-1111-1111-111111111111"
	divB := "22222222-2222-2222-2222-222222222222"

	divUser := &models.User{ID: "u-div", Role: models.Role{Code: "divisi"}, DivisionID: strPtr(divA)}
	keuUser := &models.User{ID: "u-keu", Role: models.Role{Code: "keuangan"}}

	t.Run("divisi cannot access program of another division", func(t *testing.T) {
		err := validateProgramScopeAccess(divUser, &models.Program{DivisionID: divB, Status: "approved"})
		if err == nil || err.Status != http.StatusForbidden {
			t.Fatalf("expected 403 Forbidden, got %+v", err)
		}
	})

	t.Run("keuangan cannot access draft program", func(t *testing.T) {
		err := validateProgramScopeAccess(keuUser, &models.Program{DivisionID: divA, Status: "draft"})
		if err == nil || err.Status != http.StatusForbidden {
			t.Fatalf("expected 403 Forbidden, got %+v", err)
		}
	})

	t.Run("keuangan can access approved program", func(t *testing.T) {
		if err := validateProgramScopeAccess(keuUser, &models.Program{DivisionID: divA, Status: "approved"}); err != nil {
			t.Fatalf("unexpected error: %+v", err)
		}
	})
}

func TestParseFormatAndArchivedParams(t *testing.T) {
	if f, err := parseFormatParam(""); err != nil || f != FormatJSON {
		t.Fatalf("empty format should default to json, got %q err=%v", f, err)
	}
	if f, err := parseFormatParam("XLSX"); err != nil || f != FormatXLSX {
		t.Fatalf("XLSX format should parse to xlsx, got %q err=%v", f, err)
	}
	if f, err := parseFormatParam("pdf"); err != nil || f != FormatPDF {
		t.Fatalf("pdf format should parse to pdf, got %q err=%v", f, err)
	}
	if _, err := parseFormatParam("csv"); err == nil {
		t.Fatalf("expected error for unsupported format csv")
	}

	if inc, err := parseIncludeArchivedParam(""); err != nil || inc != false {
		t.Fatalf("empty include_archived should default false")
	}
	if inc, err := parseIncludeArchivedParam("true"); err != nil || inc != true {
		t.Fatalf("true include_archived should parse true")
	}
	if _, err := parseIncludeArchivedParam("yes"); err == nil {
		t.Fatalf("expected error for invalid include_archived")
	}
}

func TestSumProgramBudgetsInt64(t *testing.T) {
	budgets := []models.ProgramBudget{
		{TotalAmount: 1500000000},
		{TotalAmount: 2750000000},
		{TotalAmount: 125000000},
	}
	got := sumProgramBudgets(budgets)
	want := int64(4375000000)
	if got != want {
		t.Fatalf("sumProgramBudgets() = %d, want %d", got, want)
	}
}
