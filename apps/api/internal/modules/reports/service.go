package reports

import (
	"fmt"
	"math"
	"sort"
	"strings"
	"time"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/muhamadnurfi/progshol-app/api/internal/pkg/exporter"
	"gorm.io/gorm"
)

type Service struct {
	db *gorm.DB
}

func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

type programSpendRow struct {
	ProgramID  string `gorm:"column:program_id"`
	TotalSpent int64  `gorm:"column:total_spent"`
	TxCount    int    `gorm:"column:tx_count"`
}

type itemSpendRow struct {
	ProgramID    string `gorm:"column:program_id"`
	BudgetItemID string `gorm:"column:budget_item_id"`
	TotalSpent   int64  `gorm:"column:total_spent"`
}

type programBudgetAggRow struct {
	ProgramID   string `gorm:"column:program_id"`
	TotalBudget int64  `gorm:"column:total_budget"`
}

type revStatusCountRow struct {
	Status string `gorm:"column:status"`
	Count  int    `gorm:"column:count"`
}

func calcPercent(numerator, denominator int64) float64 {
	if denominator <= 0 {
		return 0
	}
	return math.Round((float64(numerator)/float64(denominator))*10000) / 100
}

func sumProgramBudgets(budgets []models.ProgramBudget) int64 {
	var total int64
	for _, b := range budgets {
		total += b.TotalAmount
	}
	return total
}

func derefString(p *string) string {
	if p == nil {
		return ""
	}
	return strings.TrimSpace(*p)
}

func (s *Service) applyProgramScope(q *gorm.DB, f *ParsedFilter, user *models.User, applyDateOverlap bool) *gorm.DB {
	if !f.IncludeArchived {
		q = q.Where("programs.is_archived = ?", false)
	}
	if f.SelectedWorkYear != nil {
		q = q.Where("programs.work_year_id = ?", f.SelectedWorkYear.ID)
	}
	if f.EffectiveDivisionID != "" {
		q = q.Where("programs.division_id = ?", f.EffectiveDivisionID)
	}
	if f.ProgramID != "" {
		q = q.Where("programs.id = ?", f.ProgramID)
	}
	if user.Role.Code == "keuangan" {
		q = q.Where("programs.status IN ?", keuanganAllowedStatuses)
	}
	if f.Status != "" {
		q = q.Where("programs.status = ?", f.Status)
	}
	if applyDateOverlap {
		if f.StartDate != nil {
			q = q.Where("programs.end_date >= ?", f.StartDateRaw)
		}
		if f.EndDate != nil {
			q = q.Where("programs.start_date <= ?", f.EndDateRaw)
		}
	}
	return q
}

func (s *Service) batchProgramSpend(programIDs []string) (map[string]programSpendRow, error) {
	result := make(map[string]programSpendRow)
	if len(programIDs) == 0 {
		return result, nil
	}
	var rows []programSpendRow
	if err := s.db.Table("budget_transactions").
		Select("program_id, COALESCE(SUM(amount), 0) AS total_spent, COUNT(*) AS tx_count").
		Where("program_id IN ?", programIDs).
		Group("program_id").
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	for _, r := range rows {
		result[r.ProgramID] = r
	}
	return result, nil
}

func (s *Service) batchItemSpend(programIDs []string) (map[string]int64, map[string]int64, error) {
	itemMap := make(map[string]int64)
	progMap := make(map[string]int64)
	if len(programIDs) == 0 {
		return itemMap, progMap, nil
	}
	var rows []itemSpendRow
	if err := s.db.Table("budget_transactions").
		Select("program_id, budget_item_id, COALESCE(SUM(amount), 0) AS total_spent").
		Where("program_id IN ?", programIDs).
		Group("program_id, budget_item_id").
		Scan(&rows).Error; err != nil {
		return nil, nil, err
	}
	for _, r := range rows {
		itemMap[r.BudgetItemID] = r.TotalSpent
		progMap[r.ProgramID] += r.TotalSpent
	}
	return itemMap, progMap, nil
}

func (s *Service) batchProgramEvaluations(programIDs []string) (map[string]models.ProgramEvaluation, error) {
	result := make(map[string]models.ProgramEvaluation)
	if len(programIDs) == 0 {
		return result, nil
	}
	var evals []models.ProgramEvaluation
	if err := s.db.
		Preload("Evaluator").
		Where("program_id IN ?", programIDs).
		Find(&evals).Error; err != nil {
		return nil, err
	}
	for _, e := range evals {
		result[e.ProgramID] = e
	}
	return result, nil
}

// ============================================================================
// 1. LAPORAN PROGRAM AMAL SOLIH
// ============================================================================

func (s *Service) BuildProgramsReport(f *ParsedFilter, user *models.User, now time.Time) (ReportEnvelope, exporter.ReportDocument, int, error) {
	q := s.db.Model(&models.Program{}).
		Preload("WorkYear").
		Preload("Division").
		Preload("PIC").
		Preload("SupportingDivisions").
		Preload("SupportingDivisions.Division").
		Preload("Budgets").
		Order("programs.code ASC")

	q = s.applyProgramScope(q, f, user, true)

	var programs []models.Program
	if err := q.Find(&programs).Error; err != nil {
		return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
	}

	programIDs := make([]string, 0, len(programs))
	for _, p := range programs {
		programIDs = append(programIDs, p.ID)
	}

	spendMap, err := s.batchProgramSpend(programIDs)
	if err != nil {
		return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
	}
	evalMap, err := s.batchProgramEvaluations(programIDs)
	if err != nil {
		return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
	}

	items := make([]ProgramReportItem, 0, len(programs))
	var summary ProgramReportSummary
	progressSum := 0

	for _, p := range programs {
		evalStatus := "not_evaluated"
		if ev, ok := evalMap[p.ID]; ok && ev.Status != "" {
			evalStatus = ev.Status
		}
		if f.EvaluationStatus != "" && evalStatus != f.EvaluationStatus {
			continue
		}

		totalBudget := sumProgramBudgets(p.Budgets)
		totalSpent := spendMap[p.ID].TotalSpent
		totalRemaining := totalBudget - totalSpent

		supDivs := make([]string, 0, len(p.SupportingDivisions))
		for _, sd := range p.SupportingDivisions {
			if sd.Division.Name != "" {
				supDivs = append(supDivs, sd.Division.Name)
			}
		}

		items = append(items, ProgramReportItem{
			ProgramID:           p.ID,
			Code:                p.Code,
			Name:                p.Name,
			WorkYear:            p.WorkYear.Year,
			DivisionID:          p.DivisionID,
			DivisionName:        p.Division.Name,
			SupportingDivisions: supDivs,
			PICName:             p.PIC.Name,
			StartDate:           p.StartDate.Format("2006-01-02"),
			EndDate:             p.EndDate.Format("2006-01-02"),
			Status:              p.Status,
			StatusLabel:         programStatusLabel(p.Status),
			ProgressPercent:     p.ProgressPercent,
			IsArchived:          p.IsArchived,
			EvaluationStatus:    evalStatus,
			TotalBudget:         totalBudget,
			TotalSpent:          totalSpent,
			TotalRemaining:      totalRemaining,
			UtilizationPercent:  calcPercent(totalSpent, totalBudget),
		})

		summary.TotalPrograms++
		if p.Status == "approved" || p.Status == "in_progress" {
			summary.ActivePrograms++
		}
		if p.Status == "completed" {
			summary.CompletedPrograms++
		}
		if p.IsArchived {
			summary.ArchivedPrograms++
		}
		summary.TotalBudget += totalBudget
		summary.TotalSpent += totalSpent
		progressSum += int(p.ProgressPercent)
	}

	summary.TotalRemaining = summary.TotalBudget - summary.TotalSpent
	summary.UtilizationPercent = calcPercent(summary.TotalSpent, summary.TotalBudget)
	if summary.TotalPrograms > 0 {
		summary.AvgProgressPercent = math.Round((float64(progressSum)/float64(summary.TotalPrograms))*100) / 100
	}

	title := "Laporan Program Amal Solih"
	envelope := ReportEnvelope{
		ReportType:  ReportTypePrograms,
		Title:       title,
		GeneratedAt: now,
		GeneratedBy: user.Name,
		Filters:     f.toAppliedFilters(),
		Summary:     summary,
		Items:       items,
	}

	rows := make([]exporter.Row, 0, len(items)+1)
	for i, it := range items {
		periode := fmt.Sprintf("%s s.d. %s", it.StartDate, it.EndDate)
		statusDisp := it.StatusLabel
		if it.IsArchived {
			statusDisp += " (Arsip)"
		}
		rows = append(rows, exporter.Row{
			Cells: []exporter.Cell{
				exporter.IntCell(int64(i + 1)),
				exporter.TextCell(it.Code),
				exporter.TextCell(it.Name),
				exporter.TextCell(it.DivisionName),
				exporter.TextCell(it.PICName),
				exporter.TextCell(periode),
				exporter.TextCell(statusDisp),
				exporter.PercentCell(float64(it.ProgressPercent)),
				exporter.CurrencyCell(it.TotalBudget),
				exporter.CurrencyCell(it.TotalSpent),
				exporter.CurrencyCell(it.TotalRemaining),
			},
		})
	}
	if len(items) > 0 {
		rows = append(rows, exporter.Row{
			IsTotal: true,
			Cells: []exporter.Cell{
				exporter.TextCell(""),
				exporter.TextCell("TOTAL"),
				exporter.TextCell(fmt.Sprintf("%d Program", summary.TotalPrograms)),
				exporter.TextCell(""),
				exporter.TextCell(""),
				exporter.TextCell(""),
				exporter.TextCell(""),
				exporter.PercentCell(summary.AvgProgressPercent),
				exporter.CurrencyCell(summary.TotalBudget),
				exporter.CurrencyCell(summary.TotalSpent),
				exporter.CurrencyCell(summary.TotalRemaining),
			},
		})
	}

	doc := exporter.ReportDocument{
		Title:       title,
		Subtitle:    "Rekapitulasi Program Amal Solih, Progres Pelaksanaan, dan Serapan Anggaran",
		GeneratedAt: now,
		GeneratedBy: user.Name,
		Metadata:    f.toMetadataEntries(),
		Highlights: []exporter.SummaryItem{
			{Label: "Total Program", Value: fmt.Sprintf("%d Program (%d Selesai)", summary.TotalPrograms, summary.CompletedPrograms)},
			{Label: "Total Anggaran", Value: exporter.FormatRupiah(summary.TotalBudget)},
			{Label: "Total Realisasi", Value: exporter.FormatRupiah(summary.TotalSpent)},
			{Label: "Sisa Anggaran", Value: fmt.Sprintf("%s (%s)", exporter.FormatRupiah(summary.TotalRemaining), exporter.FormatPercent(summary.UtilizationPercent))},
		},
		Orientation: "L",
		Sections: []exporter.Section{
			{
				SheetName: "Laporan Program",
				Title:     "Daftar Program Amal Solih",
				Columns: []exporter.Column{
					{Header: "No", Align: exporter.AlignCenter, Kind: exporter.CellInt, PDFWeight: 0.5, XLSXWidth: 6},
					{Header: "Kode", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.3, XLSXWidth: 16},
					{Header: "Nama Program", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 2.6, XLSXWidth: 32},
					{Header: "Divisi", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.4, XLSXWidth: 18},
					{Header: "PIC", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.4, XLSXWidth: 18},
					{Header: "Periode", Align: exporter.AlignCenter, Kind: exporter.CellText, PDFWeight: 1.7, XLSXWidth: 24},
					{Header: "Status", Align: exporter.AlignCenter, Kind: exporter.CellText, PDFWeight: 1.1, XLSXWidth: 15},
					{Header: "Progres", Align: exporter.AlignRight, Kind: exporter.CellPercent, PDFWeight: 0.9, XLSXWidth: 11},
					{Header: "Anggaran", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.6, XLSXWidth: 20},
					{Header: "Realisasi", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.6, XLSXWidth: 20},
					{Header: "Sisa", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.6, XLSXWidth: 20},
				},
				Rows: rows,
			},
		},
	}

	return envelope, doc, len(items), nil
}

// ============================================================================
// 2. LAPORAN ANGGARAN (PAGU, KOMPONEN, & REVISI ANGGARAN)
// ============================================================================

func (s *Service) BuildBudgetsReport(f *ParsedFilter, user *models.User, now time.Time) (ReportEnvelope, exporter.ReportDocument, int, error) {
	q := s.db.Model(&models.Program{}).
		Preload("WorkYear").
		Preload("Division").
		Preload("Budgets", func(db *gorm.DB) *gorm.DB {
			return db.Order("created_at ASC, id ASC")
		}).
		Order("programs.code ASC")

	q = s.applyProgramScope(q, f, user, true)

	var programs []models.Program
	if err := q.Find(&programs).Error; err != nil {
		return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
	}

	programIDs := make([]string, 0, len(programs))
	progIndex := make(map[string]models.Program, len(programs))
	for _, p := range programs {
		programIDs = append(programIDs, p.ID)
		progIndex[p.ID] = p
	}

	itemSpendMap, progSpendMap, err := s.batchItemSpend(programIDs)
	if err != nil {
		return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
	}

	var revisions []models.BudgetRevision
	if len(programIDs) > 0 {
		if err := s.db.
			Preload("Requester").
			Where("program_id IN ?", programIDs).
			Order("requested_at DESC, revision_number DESC").
			Find(&revisions).Error; err != nil {
			return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
		}
	}

	revCountByProg := make(map[string][3]int) // [total, approved, pending]
	revRows := make([]BudgetRevisionRow, 0, len(revisions))
	var summary BudgetReportSummary

	for _, r := range revisions {
		p := progIndex[r.ProgramID]
		delta := r.ProposedTotal - r.PreviousTotal
		revRows = append(revRows, BudgetRevisionRow{
			RevisionID:     r.ID,
			ProgramID:      r.ProgramID,
			ProgramCode:    p.Code,
			ProgramName:    p.Name,
			DivisionName:   p.Division.Name,
			RevisionNumber: r.RevisionNumber,
			Reason:         r.Reason,
			PreviousTotal:  r.PreviousTotal,
			ProposedTotal:  r.ProposedTotal,
			Delta:          delta,
			Status:         r.Status,
			StatusLabel:    revisionStatusLabel(r.Status),
			RequesterName:  r.Requester.Name,
			RequestedAt:    r.RequestedAt,
		})

		counts := revCountByProg[r.ProgramID]
		counts[0]++
		summary.TotalRevisions++
		switch r.Status {
		case "approved":
			counts[1]++
			summary.ApprovedRevisions++
			summary.TotalApprovedDelta += delta
		case "pending":
			counts[2]++
			summary.PendingRevisions++
		case "rejected":
			summary.RejectedRevisions++
		}
		revCountByProg[r.ProgramID] = counts
	}

	progRows := make([]BudgetProgramRow, 0, len(programs))
	compRows := make([]BudgetComponentRow, 0)

	for _, p := range programs {
		totalBudget := sumProgramBudgets(p.Budgets)
		totalSpent := progSpendMap[p.ID]
		remaining := totalBudget - totalSpent
		rc := revCountByProg[p.ID]

		progRows = append(progRows, BudgetProgramRow{
			ProgramID:             p.ID,
			ProgramCode:           p.Code,
			ProgramName:           p.Name,
			WorkYear:              p.WorkYear.Year,
			DivisionName:          p.Division.Name,
			Status:                p.Status,
			StatusLabel:           programStatusLabel(p.Status),
			IsArchived:            p.IsArchived,
			BudgetItemCount:       len(p.Budgets),
			RevisionCount:         rc[0],
			ApprovedRevisionCount: rc[1],
			PendingRevisionCount:  rc[2],
			TotalBudget:           totalBudget,
			TotalSpent:            totalSpent,
			TotalRemaining:        remaining,
			UtilizationPercent:    calcPercent(totalSpent, totalBudget),
			IsOverBudget:          totalSpent > totalBudget,
		})

		summary.TotalPrograms++
		summary.TotalBudgetItems += len(p.Budgets)
		summary.TotalBudget += totalBudget
		summary.TotalSpent += totalSpent

		for _, b := range p.Budgets {
			itemSpent := itemSpendMap[b.ID]
			compRows = append(compRows, BudgetComponentRow{
				BudgetItemID:       b.ID,
				ProgramID:          p.ID,
				ProgramCode:        p.Code,
				ProgramName:        p.Name,
				DivisionName:       p.Division.Name,
				ItemName:           b.ItemName,
				Description:        b.Description,
				Quantity:           b.Quantity,
				Unit:               b.Unit,
				UnitPrice:          b.UnitPrice,
				BudgetAmount:       b.TotalAmount,
				SpentAmount:        itemSpent,
				RemainingAmount:    b.TotalAmount - itemSpent,
				UtilizationPercent: calcPercent(itemSpent, b.TotalAmount),
			})
		}
	}

	summary.TotalRemaining = summary.TotalBudget - summary.TotalSpent
	summary.UtilizationPercent = calcPercent(summary.TotalSpent, summary.TotalBudget)

	title := "Laporan Anggaran Program"
	data := BudgetReportData{
		Programs:   progRows,
		Components: compRows,
		Revisions:  revRows,
	}

	envelope := ReportEnvelope{
		ReportType:  ReportTypeBudgets,
		Title:       title,
		GeneratedAt: now,
		GeneratedBy: user.Name,
		Filters:     f.toAppliedFilters(),
		Summary:     summary,
		Items:       data,
	}

	// Sheet 1: Ringkasan Anggaran per Program
	s1Rows := make([]exporter.Row, 0, len(progRows)+1)
	for i, r := range progRows {
		s1Rows = append(s1Rows, exporter.Row{
			Cells: []exporter.Cell{
				exporter.IntCell(int64(i + 1)),
				exporter.TextCell(r.ProgramCode),
				exporter.TextCell(r.ProgramName),
				exporter.TextCell(r.DivisionName),
				exporter.TextCell(r.StatusLabel),
				exporter.IntCell(int64(r.BudgetItemCount)),
				exporter.IntCell(int64(r.ApprovedRevisionCount)),
				exporter.CurrencyCell(r.TotalBudget),
				exporter.CurrencyCell(r.TotalSpent),
				exporter.CurrencyCell(r.TotalRemaining),
				exporter.PercentCell(r.UtilizationPercent),
			},
		})
	}
	if len(progRows) > 0 {
		s1Rows = append(s1Rows, exporter.Row{
			IsTotal: true,
			Cells: []exporter.Cell{
				exporter.TextCell(""),
				exporter.TextCell("TOTAL"),
				exporter.TextCell(fmt.Sprintf("%d Program", summary.TotalPrograms)),
				exporter.TextCell(""),
				exporter.TextCell(""),
				exporter.IntCell(int64(summary.TotalBudgetItems)),
				exporter.IntCell(int64(summary.ApprovedRevisions)),
				exporter.CurrencyCell(summary.TotalBudget),
				exporter.CurrencyCell(summary.TotalSpent),
				exporter.CurrencyCell(summary.TotalRemaining),
				exporter.PercentCell(summary.UtilizationPercent),
			},
		})
	}

	// Sheet 2: Rincian Komponen Anggaran
	s2Rows := make([]exporter.Row, 0, len(compRows)+1)
	for i, c := range compRows {
		s2Rows = append(s2Rows, exporter.Row{
			Cells: []exporter.Cell{
				exporter.IntCell(int64(i + 1)),
				exporter.TextCell(c.ProgramCode),
				exporter.TextCell(c.DivisionName),
				exporter.TextCell(c.ItemName),
				exporter.TextCell(fmt.Sprintf("%d %s", c.Quantity, c.Unit)),
				exporter.CurrencyCell(c.UnitPrice),
				exporter.CurrencyCell(c.BudgetAmount),
				exporter.CurrencyCell(c.SpentAmount),
				exporter.CurrencyCell(c.RemainingAmount),
				exporter.PercentCell(c.UtilizationPercent),
			},
		})
	}
	if len(compRows) > 0 {
		s2Rows = append(s2Rows, exporter.Row{
			IsTotal: true,
			Cells: []exporter.Cell{
				exporter.TextCell(""),
				exporter.TextCell("TOTAL"),
				exporter.TextCell(""),
				exporter.TextCell(fmt.Sprintf("%d Komponen", summary.TotalBudgetItems)),
				exporter.TextCell(""),
				exporter.TextCell(""),
				exporter.CurrencyCell(summary.TotalBudget),
				exporter.CurrencyCell(summary.TotalSpent),
				exporter.CurrencyCell(summary.TotalRemaining),
				exporter.PercentCell(summary.UtilizationPercent),
			},
		})
	}

	// Sheet 3: Riwayat Revisi Anggaran
	s3Rows := make([]exporter.Row, 0, len(revRows)+1)
	var sumRevPrev, sumRevProp, sumRevDelta int64
	for i, r := range revRows {
		sumRevPrev += r.PreviousTotal
		sumRevProp += r.ProposedTotal
		sumRevDelta += r.Delta
		s3Rows = append(s3Rows, exporter.Row{
			Cells: []exporter.Cell{
				exporter.IntCell(int64(i + 1)),
				exporter.TextCell(r.ProgramCode),
				exporter.TextCell(r.ProgramName),
				exporter.IntCell(int64(r.RevisionNumber)),
				exporter.TextCell(r.Reason),
				exporter.CurrencyCell(r.PreviousTotal),
				exporter.CurrencyCell(r.ProposedTotal),
				exporter.CurrencyCell(r.Delta),
				exporter.TextCell(r.StatusLabel),
				exporter.TextCell(exporter.FormatDateID(r.RequestedAt.In(exporter.WIBZone))),
			},
		})
	}
	if len(revRows) > 0 {
		s3Rows = append(s3Rows, exporter.Row{
			IsTotal: true,
			Cells: []exporter.Cell{
				exporter.TextCell(""),
				exporter.TextCell("TOTAL"),
				exporter.TextCell(fmt.Sprintf("%d Revisi (%d Disetujui)", summary.TotalRevisions, summary.ApprovedRevisions)),
				exporter.TextCell(""),
				exporter.TextCell(""),
				exporter.CurrencyCell(sumRevPrev),
				exporter.CurrencyCell(sumRevProp),
				exporter.CurrencyCell(sumRevDelta),
				exporter.TextCell(""),
				exporter.TextCell(""),
			},
		})
	}

	doc := exporter.ReportDocument{
		Title:       title,
		Subtitle:    "Rekapitulasi Pagu Aktif, Rincian Komponen Kebutuhan, dan Riwayat Revisi Anggaran",
		GeneratedAt: now,
		GeneratedBy: user.Name,
		Metadata:    f.toMetadataEntries(),
		Highlights: []exporter.SummaryItem{
			{Label: "Total Pagu Aktif", Value: exporter.FormatRupiah(summary.TotalBudget)},
			{Label: "Total Realisasi", Value: exporter.FormatRupiah(summary.TotalSpent)},
			{Label: "Sisa Anggaran", Value: fmt.Sprintf("%s (%s)", exporter.FormatRupiah(summary.TotalRemaining), exporter.FormatPercent(summary.UtilizationPercent))},
			{Label: "Revisi Anggaran", Value: fmt.Sprintf("%d Total (%d Disetujui)", summary.TotalRevisions, summary.ApprovedRevisions)},
		},
		Orientation: "L",
		Sections: []exporter.Section{
			{
				SheetName: "Ringkasan Anggaran",
				Title:     "Ringkasan Anggaran per Program",
				Columns: []exporter.Column{
					{Header: "No", Align: exporter.AlignCenter, Kind: exporter.CellInt, PDFWeight: 0.5, XLSXWidth: 6},
					{Header: "Kode", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.3, XLSXWidth: 16},
					{Header: "Nama Program", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 2.5, XLSXWidth: 32},
					{Header: "Divisi", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.4, XLSXWidth: 18},
					{Header: "Status", Align: exporter.AlignCenter, Kind: exporter.CellText, PDFWeight: 1.0, XLSXWidth: 14},
					{Header: "Item", Align: exporter.AlignRight, Kind: exporter.CellInt, PDFWeight: 0.7, XLSXWidth: 9},
					{Header: "Rev.", Align: exporter.AlignRight, Kind: exporter.CellInt, PDFWeight: 0.7, XLSXWidth: 9},
					{Header: "Pagu Aktif", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.6, XLSXWidth: 20},
					{Header: "Realisasi", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.6, XLSXWidth: 20},
					{Header: "Sisa", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.6, XLSXWidth: 20},
					{Header: "Serapan", Align: exporter.AlignRight, Kind: exporter.CellPercent, PDFWeight: 1.0, XLSXWidth: 12},
				},
				Rows: s1Rows,
			},
			{
				SheetName: "Rincian Komponen",
				Title:     "Rincian Komponen Anggaran Aktif",
				Columns: []exporter.Column{
					{Header: "No", Align: exporter.AlignCenter, Kind: exporter.CellInt, PDFWeight: 0.5, XLSXWidth: 6},
					{Header: "Kode Program", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.3, XLSXWidth: 16},
					{Header: "Divisi", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.3, XLSXWidth: 18},
					{Header: "Nama Komponen", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 2.3, XLSXWidth: 28},
					{Header: "Volume", Align: exporter.AlignCenter, Kind: exporter.CellText, PDFWeight: 1.1, XLSXWidth: 14},
					{Header: "Harga Satuan", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.5, XLSXWidth: 18},
					{Header: "Total Pagu", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.5, XLSXWidth: 20},
					{Header: "Realisasi", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.5, XLSXWidth: 20},
					{Header: "Sisa", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.5, XLSXWidth: 20},
					{Header: "Serapan", Align: exporter.AlignRight, Kind: exporter.CellPercent, PDFWeight: 0.9, XLSXWidth: 12},
				},
				Rows: s2Rows,
			},
			{
				SheetName: "Revisi Anggaran",
				Title:     "Riwayat Revisi Anggaran",
				EmptyText: "Belum ada pengajuan revisi anggaran pada filter yang dipilih.",
				Columns: []exporter.Column{
					{Header: "No", Align: exporter.AlignCenter, Kind: exporter.CellInt, PDFWeight: 0.5, XLSXWidth: 6},
					{Header: "Kode", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.3, XLSXWidth: 16},
					{Header: "Nama Program", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 2.0, XLSXWidth: 28},
					{Header: "Ke-", Align: exporter.AlignCenter, Kind: exporter.CellInt, PDFWeight: 0.6, XLSXWidth: 8},
					{Header: "Alasan Revisi", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 2.4, XLSXWidth: 32},
					{Header: "Pagu Sebelum", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.5, XLSXWidth: 19},
					{Header: "Pagu Usulan", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.5, XLSXWidth: 19},
					{Header: "Selisih", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.4, XLSXWidth: 19},
					{Header: "Status", Align: exporter.AlignCenter, Kind: exporter.CellText, PDFWeight: 1.2, XLSXWidth: 18},
					{Header: "Tanggal", Align: exporter.AlignCenter, Kind: exporter.CellText, PDFWeight: 1.1, XLSXWidth: 14},
				},
				Rows: s3Rows,
			},
		},
	}

	return envelope, doc, len(progRows), nil
}

// ============================================================================
// 3. LAPORAN REALISASI PENGELUARAN
// ============================================================================

func (s *Service) BuildRealizationsReport(f *ParsedFilter, user *models.User, now time.Time) (ReportEnvelope, exporter.ReportDocument, int, error) {
	q := s.db.Model(&models.BudgetTransaction{}).
		Joins("JOIN programs ON programs.id = budget_transactions.program_id").
		Preload("Program").
		Preload("Program.WorkYear").
		Preload("Program.Division").
		Preload("BudgetItem").
		Preload("Recorder").
		Order("budget_transactions.transaction_date DESC, budget_transactions.created_at DESC")

	q = s.applyProgramScope(q, f, user, false)
	if f.StartDate != nil {
		q = q.Where("budget_transactions.transaction_date >= ?", f.StartDateRaw)
	}
	if f.EndDate != nil {
		q = q.Where("budget_transactions.transaction_date <= ?", f.EndDateRaw)
	}

	var transactions []models.BudgetTransaction
	if err := q.Find(&transactions).Error; err != nil {
		return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
	}

	rows := make([]RealizationTransactionRow, 0, len(transactions))
	uniqueProgMap := make(map[string]struct{})
	var totalSpent int64

	for _, tx := range transactions {
		var progCode, progName, divName, itemName string
		var wy int16
		if tx.Program != nil {
			progCode = tx.Program.Code
			progName = tx.Program.Name
			wy = tx.Program.WorkYear.Year
			divName = tx.Program.Division.Name
		}
		if tx.BudgetItem != nil {
			itemName = tx.BudgetItem.ItemName
		}

		rows = append(rows, RealizationTransactionRow{
			TransactionID:   tx.ID,
			TransactionDate: tx.TransactionDate.Format("2006-01-02"),
			ProgramID:       tx.ProgramID,
			ProgramCode:     progCode,
			ProgramName:     progName,
			WorkYear:        wy,
			DivisionName:    divName,
			BudgetItemID:    tx.BudgetItemID,
			BudgetItemName:  itemName,
			Description:     tx.Description,
			Amount:          tx.Amount,
			ReceiptURL:      tx.ReceiptURL,
			RecorderName:    tx.Recorder.Name,
			CreatedAt:       tx.CreatedAt,
		})

		totalSpent += tx.Amount
		uniqueProgMap[tx.ProgramID] = struct{}{}
	}

	// Batched query total pagu program yang terlibat (tanpa N+1)
	progIDs := make([]string, 0, len(uniqueProgMap))
	for pid := range uniqueProgMap {
		progIDs = append(progIDs, pid)
	}
	if f.ProgramID != "" {
		if _, exists := uniqueProgMap[f.ProgramID]; !exists {
			progIDs = append(progIDs, f.ProgramID)
		}
	}

	var totalProgramBudget int64
	if len(progIDs) > 0 {
		var budgetAggs []programBudgetAggRow
		if err := s.db.Table("program_budgets").
			Select("program_id, COALESCE(SUM(total_amount), 0) AS total_budget").
			Where("program_id IN ?", progIDs).
			Group("program_id").
			Scan(&budgetAggs).Error; err != nil {
			return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
		}
		for _, agg := range budgetAggs {
			totalProgramBudget += agg.TotalBudget
		}
	}

	summary := RealizationReportSummary{
		TotalTransactions:     len(rows),
		TotalPrograms:         len(uniqueProgMap),
		TotalSpent:            totalSpent,
		TotalProgramBudget:    totalProgramBudget,
		TotalProgramRemaining: totalProgramBudget - totalSpent,
		UtilizationPercent:    calcPercent(totalSpent, totalProgramBudget),
	}

	title := "Laporan Realisasi Pengeluaran"
	envelope := ReportEnvelope{
		ReportType:  ReportTypeRealizations,
		Title:       title,
		GeneratedAt: now,
		GeneratedBy: user.Name,
		Filters:     f.toAppliedFilters(),
		Summary:     summary,
		Items:       rows,
	}

	tableRows := make([]exporter.Row, 0, len(rows)+1)
	for i, r := range rows {
		tableRows = append(tableRows, exporter.Row{
			Cells: []exporter.Cell{
				exporter.IntCell(int64(i + 1)),
				exporter.TextCell(r.TransactionDate),
				exporter.TextCell(r.ProgramCode),
				exporter.TextCell(r.ProgramName),
				exporter.TextCell(r.DivisionName),
				exporter.TextCell(r.BudgetItemName),
				exporter.TextCell(r.Description),
				exporter.TextCell(r.RecorderName),
				exporter.CurrencyCell(r.Amount),
			},
		})
	}
	if len(rows) > 0 {
		tableRows = append(tableRows, exporter.Row{
			IsTotal: true,
			Cells: []exporter.Cell{
				exporter.TextCell(""),
				exporter.TextCell("TOTAL"),
				exporter.TextCell(fmt.Sprintf("%d Transaksi", summary.TotalTransactions)),
				exporter.TextCell(fmt.Sprintf("%d Program", summary.TotalPrograms)),
				exporter.TextCell(""),
				exporter.TextCell(""),
				exporter.TextCell("Total Realisasi Pengeluaran"),
				exporter.TextCell(""),
				exporter.CurrencyCell(summary.TotalSpent),
			},
		})
	}

	doc := exporter.ReportDocument{
		Title:       title,
		Subtitle:    "Buku Besar Transaksi Realisasi Pengeluaran Anggaran Program Amal Solih",
		GeneratedAt: now,
		GeneratedBy: user.Name,
		Metadata:    f.toMetadataEntries(),
		Highlights: []exporter.SummaryItem{
			{Label: "Total Transaksi", Value: fmt.Sprintf("%d Transaksi (%d Program)", summary.TotalTransactions, summary.TotalPrograms)},
			{Label: "Total Pengeluaran", Value: exporter.FormatRupiah(summary.TotalSpent)},
			{Label: "Pagu Program Terkait", Value: exporter.FormatRupiah(summary.TotalProgramBudget)},
			{Label: "Sisa Pagu Terkait", Value: fmt.Sprintf("%s (%s)", exporter.FormatRupiah(summary.TotalProgramRemaining), exporter.FormatPercent(summary.UtilizationPercent))},
		},
		Orientation: "L",
		Sections: []exporter.Section{
			{
				SheetName: "Realisasi Pengeluaran",
				Title:     "Daftar Transaksi Pengeluaran",
				EmptyText: "Belum ada transaksi realisasi pengeluaran pada filter yang dipilih.",
				Columns: []exporter.Column{
					{Header: "No", Align: exporter.AlignCenter, Kind: exporter.CellInt, PDFWeight: 0.5, XLSXWidth: 6},
					{Header: "Tanggal", Align: exporter.AlignCenter, Kind: exporter.CellText, PDFWeight: 1.1, XLSXWidth: 14},
					{Header: "Kode", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.3, XLSXWidth: 16},
					{Header: "Nama Program", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 2.0, XLSXWidth: 26},
					{Header: "Divisi", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.3, XLSXWidth: 16},
					{Header: "Komponen Anggaran", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.8, XLSXWidth: 22},
					{Header: "Deskripsi Transaksi", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 2.6, XLSXWidth: 34},
					{Header: "Dicatat Oleh", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.3, XLSXWidth: 18},
					{Header: "Nominal", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.6, XLSXWidth: 20},
				},
				Rows: tableRows,
			},
		},
	}

	return envelope, doc, len(rows), nil
}

// ============================================================================
// 4. LAPORAN EVALUASI PROGRAM
// ============================================================================

func (s *Service) BuildEvaluationsReport(f *ParsedFilter, user *models.User, now time.Time) (ReportEnvelope, exporter.ReportDocument, int, error) {
	q := s.db.Model(&models.Program{}).
		Preload("WorkYear").
		Preload("Division").
		Preload("PIC").
		Preload("Budgets").
		Order("programs.code ASC")

	q = s.applyProgramScope(q, f, user, true)

	// Default Laporan Evaluasi menampilkan program berstatus completed atau yang sudah memiliki baris evaluasi
	if f.Status == "" {
		q = q.Where("programs.status = ? OR programs.id IN (SELECT program_id FROM program_evaluations)", "completed")
	}

	var programs []models.Program
	if err := q.Find(&programs).Error; err != nil {
		return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
	}

	programIDs := make([]string, 0, len(programs))
	for _, p := range programs {
		programIDs = append(programIDs, p.ID)
	}

	evalMap, err := s.batchProgramEvaluations(programIDs)
	if err != nil {
		return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
	}
	spendMap, err := s.batchProgramSpend(programIDs)
	if err != nil {
		return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
	}

	rows := make([]EvaluationReportRow, 0, len(programs))
	var summary EvaluationReportSummary

	for _, p := range programs {
		ev, hasEval := evalMap[p.ID]
		evalStatus := "not_evaluated"
		var evalID *string
		var execResult, achieved, unachieved, obstacles, suggestions, evaluatorName string
		var evaluatedAt *time.Time

		if hasEval {
			if ev.Status != "" {
				evalStatus = ev.Status
			}
			idCopy := ev.ID
			evalID = &idCopy
			execResult = derefString(ev.ExecutionResult)
			achieved = derefString(ev.AchievedTargets)
			unachieved = derefString(ev.UnachievedTargets)
			obstacles = derefString(ev.Obstacles)
			suggestions = derefString(ev.ImprovementSuggestions)
			if ev.Evaluator != nil {
				evaluatorName = ev.Evaluator.Name
			}
			evaluatedAt = ev.EvaluatedAt
		}

		if f.EvaluationStatus != "" && evalStatus != f.EvaluationStatus {
			continue
		}

		totalBudget := sumProgramBudgets(p.Budgets)
		// Sesuai PRD §4.8: total realisasi selalu diambil otomatis dari data transaksi
		totalRealization := spendMap[p.ID].TotalSpent
		remaining := totalBudget - totalRealization

		rows = append(rows, EvaluationReportRow{
			EvaluationID:           evalID,
			ProgramID:              p.ID,
			ProgramCode:            p.Code,
			ProgramName:            p.Name,
			WorkYear:               p.WorkYear.Year,
			DivisionName:           p.Division.Name,
			PICName:                p.PIC.Name,
			ProgramStatus:          p.Status,
			ProgramStatusLabel:     programStatusLabel(p.Status),
			EvaluationStatus:       evalStatus,
			EvaluationStatusLabel:  evaluationStatusLabel(evalStatus),
			ExecutionResult:        execResult,
			AchievedTargets:        achieved,
			UnachievedTargets:      unachieved,
			Obstacles:              obstacles,
			ImprovementSuggestions: suggestions,
			TotalBudget:            totalBudget,
			TotalRealization:       totalRealization,
			RemainingBudget:        remaining,
			UtilizationPercent:     calcPercent(totalRealization, totalBudget),
			EvaluatorName:          evaluatorName,
			EvaluatedAt:            evaluatedAt,
		})

		summary.TotalPrograms++
		summary.TotalBudget += totalBudget
		summary.TotalRealization += totalRealization
		switch evalStatus {
		case "completed":
			summary.CompletedEvaluations++
		case "in_progress":
			summary.InProgressEvaluations++
		default:
			summary.NotEvaluatedCount++
		}
	}

	summary.CompletionRatePercent = calcPercent(int64(summary.CompletedEvaluations), int64(summary.TotalPrograms))

	title := "Laporan Evaluasi Program"
	envelope := ReportEnvelope{
		ReportType:  ReportTypeEvaluations,
		Title:       title,
		GeneratedAt: now,
		GeneratedBy: user.Name,
		Filters:     f.toAppliedFilters(),
		Summary:     summary,
		Items:       rows,
	}

	tableRows := make([]exporter.Row, 0, len(rows)+1)
	for i, r := range rows {
		evalDateStr := "-"
		if r.EvaluatedAt != nil {
			evalDateStr = exporter.FormatDateID(r.EvaluatedAt.In(exporter.WIBZone))
		}
		tableRows = append(tableRows, exporter.Row{
			Cells: []exporter.Cell{
				exporter.IntCell(int64(i + 1)),
				exporter.TextCell(r.ProgramCode),
				exporter.TextCell(r.ProgramName),
				exporter.TextCell(r.DivisionName),
				exporter.TextCell(r.EvaluationStatusLabel),
				exporter.TextCell(r.ExecutionResult),
				exporter.TextCell(r.AchievedTargets),
				exporter.TextCell(r.Obstacles),
				exporter.TextCell(r.ImprovementSuggestions),
				exporter.CurrencyCell(r.TotalRealization),
				exporter.TextCell(evalDateStr),
			},
		})
	}
	if len(rows) > 0 {
		tableRows = append(tableRows, exporter.Row{
			IsTotal: true,
			Cells: []exporter.Cell{
				exporter.TextCell(""),
				exporter.TextCell("TOTAL"),
				exporter.TextCell(fmt.Sprintf("%d Program (%d Selesai Dievaluasi)", summary.TotalPrograms, summary.CompletedEvaluations)),
				exporter.TextCell(""),
				exporter.PercentCell(summary.CompletionRatePercent),
				exporter.TextCell(""),
				exporter.TextCell(""),
				exporter.TextCell(""),
				exporter.TextCell("Total Realisasi"),
				exporter.CurrencyCell(summary.TotalRealization),
				exporter.TextCell(""),
			},
		})
	}

	doc := exporter.ReportDocument{
		Title:       title,
		Subtitle:    "Dokumentasi Hasil Pelaksanaan, Pencapaian Target, Kendala, Saran Perbaikan, dan Realisasi Anggaran",
		GeneratedAt: now,
		GeneratedBy: user.Name,
		Metadata:    f.toMetadataEntries(),
		Highlights: []exporter.SummaryItem{
			{Label: "Total Program Selesai", Value: fmt.Sprintf("%d Program", summary.TotalPrograms)},
			{Label: "Selesai Dievaluasi", Value: fmt.Sprintf("%d Program (%s)", summary.CompletedEvaluations, exporter.FormatPercent(summary.CompletionRatePercent))},
			{Label: "Belum / Dalam Proses", Value: fmt.Sprintf("%d Belum, %d Proses", summary.NotEvaluatedCount, summary.InProgressEvaluations)},
			{Label: "Total Realisasi", Value: exporter.FormatRupiah(summary.TotalRealization)},
		},
		Orientation: "L",
		Sections: []exporter.Section{
			{
				SheetName: "Evaluasi Program",
				Title:     "Rekapitulasi Evaluasi Akhir Program",
				EmptyText: "Belum ada data evaluasi program untuk filter yang dipilih.",
				Columns: []exporter.Column{
					{Header: "No", Align: exporter.AlignCenter, Kind: exporter.CellInt, PDFWeight: 0.45, XLSXWidth: 6},
					{Header: "Kode", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.2, XLSXWidth: 16},
					{Header: "Nama Program", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.8, XLSXWidth: 26},
					{Header: "Divisi", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.2, XLSXWidth: 16},
					{Header: "Status Evaluasi", Align: exporter.AlignCenter, Kind: exporter.CellText, PDFWeight: 1.2, XLSXWidth: 18},
					{Header: "Hasil Pelaksanaan", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 2.0, XLSXWidth: 30},
					{Header: "Target Tercapai", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.8, XLSXWidth: 28},
					{Header: "Kendala", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.6, XLSXWidth: 26},
					{Header: "Saran Perbaikan", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 1.6, XLSXWidth: 26},
					{Header: "Total Realisasi", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.45, XLSXWidth: 20},
					{Header: "Tgl Evaluasi", Align: exporter.AlignCenter, Kind: exporter.CellText, PDFWeight: 1.0, XLSXWidth: 14},
				},
				Rows: tableRows,
			},
		},
	}

	return envelope, doc, len(rows), nil
}

// ============================================================================
// 5. LAPORAN RINGKASAN TAHUNAN (KHUSUS ADMIN, KEIMAMAN, KEUANGAN)
// ============================================================================

func (s *Service) BuildAnnualSummaryReport(f *ParsedFilter, user *models.User, now time.Time) (ReportEnvelope, exporter.ReportDocument, int, error) {
	q := s.db.Model(&models.Program{}).
		Preload("WorkYear").
		Preload("Division").
		Preload("Budgets").
		Order("programs.code ASC")

	q = s.applyProgramScope(q, f, user, true)

	var programs []models.Program
	if err := q.Find(&programs).Error; err != nil {
		return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
	}

	programIDs := make([]string, 0, len(programs))
	for _, p := range programs {
		programIDs = append(programIDs, p.ID)
	}

	spendMap, err := s.batchProgramSpend(programIDs)
	if err != nil {
		return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
	}
	evalMap, err := s.batchProgramEvaluations(programIDs)
	if err != nil {
		return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
	}

	var revCounts []revStatusCountRow
	if len(programIDs) > 0 {
		if err := s.db.Table("budget_revisions").
			Select("status, COUNT(*) AS count").
			Where("program_id IN ?", programIDs).
			Group("status").
			Scan(&revCounts).Error; err != nil {
			return ReportEnvelope{}, exporter.ReportDocument{}, 0, err
		}
	}

	var kpis AnnualSummaryKPIs
	for _, rc := range revCounts {
		kpis.TotalRevisions += rc.Count
		switch rc.Status {
		case "approved":
			kpis.ApprovedRevisions = rc.Count
		case "pending":
			kpis.PendingRevisions = rc.Count
		}
	}

	statusBudget := make(map[string]int64)
	statusSpent := make(map[string]int64)
	statusCount := make(map[string]int)

	type divAccum struct {
		row         DivisionRecapRow
		execCount   int
		progressSum int
	}
	divMap := make(map[string]*divAccum)
	execCount := 0
	execProgressSum := 0

	for _, p := range programs {
		evalStatus := "not_evaluated"
		if ev, ok := evalMap[p.ID]; ok && ev.Status != "" {
			evalStatus = ev.Status
		}
		if f.EvaluationStatus != "" && evalStatus != f.EvaluationStatus {
			continue
		}

		progBudget := sumProgramBudgets(p.Budgets)
		progSpent := spendMap[p.ID].TotalSpent

		kpis.TotalPrograms++
		if p.IsArchived {
			kpis.ArchivedPrograms++
		}
		statusCount[p.Status]++
		statusBudget[p.Status] += progBudget
		statusSpent[p.Status] += progSpent

		if p.Status != "rejected" {
			kpis.TotalBudget += progBudget
		}
		kpis.TotalSpent += progSpent

		acc, exists := divMap[p.DivisionID]
		if !exists {
			acc = &divAccum{
				row: DivisionRecapRow{
					DivisionID:   p.DivisionID,
					DivisionName: p.Division.Name,
				},
			}
			divMap[p.DivisionID] = acc
		}
		acc.row.ProgramCount++
		if p.Status != "rejected" {
			acc.row.TotalBudget += progBudget
		}
		acc.row.TotalSpent += progSpent

		switch p.Status {
		case "draft":
			kpis.DraftPrograms++
		case "submitted":
			kpis.SubmittedPrograms++
		case "revision":
			kpis.RevisionPrograms++
		case "approved":
			kpis.ApprovedPrograms++
			acc.row.ActiveCount++
			execCount++
			execProgressSum += int(p.ProgressPercent)
			acc.execCount++
			acc.progressSum += int(p.ProgressPercent)
		case "in_progress":
			kpis.InProgressPrograms++
			acc.row.ActiveCount++
			execCount++
			execProgressSum += int(p.ProgressPercent)
			acc.execCount++
			acc.progressSum += int(p.ProgressPercent)
		case "completed":
			kpis.CompletedPrograms++
			acc.row.CompletedCount++
			execCount++
			execProgressSum += int(p.ProgressPercent)
			acc.execCount++
			acc.progressSum += int(p.ProgressPercent)
			if evalStatus == "completed" {
				kpis.EvaluatedPrograms++
				acc.row.EvaluatedCount++
			} else {
				kpis.PendingEvaluationPrograms++
			}
		case "rejected":
			kpis.RejectedPrograms++
		}
	}

	kpis.TotalRemaining = kpis.TotalBudget - kpis.TotalSpent
	kpis.UtilizationPercent = calcPercent(kpis.TotalSpent, kpis.TotalBudget)
	if execCount > 0 {
		kpis.AvgProgressPercent = math.Round((float64(execProgressSum)/float64(execCount))*100) / 100
	}

	statusBreakdown := make([]StatusBreakdownRow, 0, len(validProgramStatuses))
	for _, st := range validProgramStatuses {
		if user.Role.Code == "keuangan" && !isKeuanganAllowedStatus(st) {
			continue
		}
		statusBreakdown = append(statusBreakdown, StatusBreakdownRow{
			Status:      st,
			StatusLabel: programStatusLabel(st),
			Count:       statusCount[st],
			TotalBudget: statusBudget[st],
			TotalSpent:  statusSpent[st],
		})
	}

	divRecap := make([]DivisionRecapRow, 0, len(divMap))
	for _, acc := range divMap {
		row := acc.row
		row.TotalRemaining = row.TotalBudget - row.TotalSpent
		row.UtilizationPercent = calcPercent(row.TotalSpent, row.TotalBudget)
		if acc.execCount > 0 {
			row.AvgProgressPercent = math.Round((float64(acc.progressSum)/float64(acc.execCount))*100) / 100
		}
		divRecap = append(divRecap, row)
	}
	sort.Slice(divRecap, func(i, j int) bool {
		if divRecap[i].TotalBudget == divRecap[j].TotalBudget {
			return divRecap[i].DivisionName < divRecap[j].DivisionName
		}
		return divRecap[i].TotalBudget > divRecap[j].TotalBudget
	})

	title := "Laporan Ringkasan Tahunan"
	data := AnnualSummaryData{
		StatusBreakdown: statusBreakdown,
		DivisionRecap:   divRecap,
	}

	envelope := ReportEnvelope{
		ReportType:  ReportTypeAnnualSummary,
		Title:       title,
		GeneratedAt: now,
		GeneratedBy: user.Name,
		Filters:     f.toAppliedFilters(),
		Summary:     kpis,
		Items:       data,
	}

	// Sheet 1: Rekap Per Divisi
	divRows := make([]exporter.Row, 0, len(divRecap)+1)
	for i, d := range divRecap {
		divRows = append(divRows, exporter.Row{
			Cells: []exporter.Cell{
				exporter.IntCell(int64(i + 1)),
				exporter.TextCell(d.DivisionName),
				exporter.IntCell(int64(d.ProgramCount)),
				exporter.IntCell(int64(d.ActiveCount)),
				exporter.IntCell(int64(d.CompletedCount)),
				exporter.IntCell(int64(d.EvaluatedCount)),
				exporter.CurrencyCell(d.TotalBudget),
				exporter.CurrencyCell(d.TotalSpent),
				exporter.CurrencyCell(d.TotalRemaining),
				exporter.PercentCell(d.UtilizationPercent),
				exporter.PercentCell(d.AvgProgressPercent),
			},
		})
	}
	if len(divRecap) > 0 {
		divRows = append(divRows, exporter.Row{
			IsTotal: true,
			Cells: []exporter.Cell{
				exporter.TextCell(""),
				exporter.TextCell("TOTAL ORGANISASI"),
				exporter.IntCell(int64(kpis.TotalPrograms)),
				exporter.IntCell(int64(kpis.ApprovedPrograms + kpis.InProgressPrograms)),
				exporter.IntCell(int64(kpis.CompletedPrograms)),
				exporter.IntCell(int64(kpis.EvaluatedPrograms)),
				exporter.CurrencyCell(kpis.TotalBudget),
				exporter.CurrencyCell(kpis.TotalSpent),
				exporter.CurrencyCell(kpis.TotalRemaining),
				exporter.PercentCell(kpis.UtilizationPercent),
				exporter.PercentCell(kpis.AvgProgressPercent),
			},
		})
	}

	// Sheet 2: Distribusi Status Program
	stRows := make([]exporter.Row, 0, len(statusBreakdown)+1)
	var sumStBudget, sumStSpent int64
	for i, st := range statusBreakdown {
		sumStBudget += st.TotalBudget
		sumStSpent += st.TotalSpent
		stRows = append(stRows, exporter.Row{
			Cells: []exporter.Cell{
				exporter.IntCell(int64(i + 1)),
				exporter.TextCell(st.StatusLabel),
				exporter.IntCell(int64(st.Count)),
				exporter.PercentCell(calcPercent(int64(st.Count), int64(kpis.TotalPrograms))),
				exporter.CurrencyCell(st.TotalBudget),
				exporter.CurrencyCell(st.TotalSpent),
			},
		})
	}
	if len(statusBreakdown) > 0 {
		stRows = append(stRows, exporter.Row{
			IsTotal: true,
			Cells: []exporter.Cell{
				exporter.TextCell(""),
				exporter.TextCell("TOTAL"),
				exporter.IntCell(int64(kpis.TotalPrograms)),
				exporter.PercentCell(100),
				exporter.CurrencyCell(sumStBudget),
				exporter.CurrencyCell(sumStSpent),
			},
		})
	}

	doc := exporter.ReportDocument{
		Title:       title,
		Subtitle:    "Ringkasan Eksekutif Kinerja Program Amal Solih, Serapan Anggaran, dan Evaluasi Tahunan",
		GeneratedAt: now,
		GeneratedBy: user.Name,
		Metadata:    f.toMetadataEntries(),
		Highlights: []exporter.SummaryItem{
			{Label: "Total Program", Value: fmt.Sprintf("%d Program (%d Selesai)", kpis.TotalPrograms, kpis.CompletedPrograms)},
			{Label: "Total Pagu Aktif", Value: exporter.FormatRupiah(kpis.TotalBudget)},
			{Label: "Total Realisasi", Value: fmt.Sprintf("%s (%s)", exporter.FormatRupiah(kpis.TotalSpent), exporter.FormatPercent(kpis.UtilizationPercent))},
			{Label: "Evaluasi & Progres", Value: fmt.Sprintf("%d/%d Evaluasi | Avg %s", kpis.EvaluatedPrograms, kpis.CompletedPrograms, exporter.FormatPercent(kpis.AvgProgressPercent))},
		},
		Orientation: "L",
		Sections: []exporter.Section{
			{
				SheetName: "Rekap Per Divisi",
				Title:     "Rekapitulasi Program & Anggaran per Divisi",
				Columns: []exporter.Column{
					{Header: "No", Align: exporter.AlignCenter, Kind: exporter.CellInt, PDFWeight: 0.5, XLSXWidth: 6},
					{Header: "Divisi", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 2.2, XLSXWidth: 24},
					{Header: "Program", Align: exporter.AlignRight, Kind: exporter.CellInt, PDFWeight: 0.9, XLSXWidth: 11},
					{Header: "Aktif", Align: exporter.AlignRight, Kind: exporter.CellInt, PDFWeight: 0.8, XLSXWidth: 10},
					{Header: "Selesai", Align: exporter.AlignRight, Kind: exporter.CellInt, PDFWeight: 0.9, XLSXWidth: 10},
					{Header: "Evaluasi", Align: exporter.AlignRight, Kind: exporter.CellInt, PDFWeight: 0.9, XLSXWidth: 10},
					{Header: "Total Pagu", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.7, XLSXWidth: 20},
					{Header: "Realisasi", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.7, XLSXWidth: 20},
					{Header: "Sisa Anggaran", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 1.7, XLSXWidth: 20},
					{Header: "Serapan", Align: exporter.AlignRight, Kind: exporter.CellPercent, PDFWeight: 1.0, XLSXWidth: 12},
					{Header: "Avg Progres", Align: exporter.AlignRight, Kind: exporter.CellPercent, PDFWeight: 1.1, XLSXWidth: 13},
				},
				Rows: divRows,
			},
			{
				SheetName: "Distribusi Status",
				Title:     "Distribusi Program Berdasarkan Status",
				Columns: []exporter.Column{
					{Header: "No", Align: exporter.AlignCenter, Kind: exporter.CellInt, PDFWeight: 0.5, XLSXWidth: 6},
					{Header: "Status Program", Align: exporter.AlignLeft, Kind: exporter.CellText, PDFWeight: 2.4, XLSXWidth: 24},
					{Header: "Jumlah Program", Align: exporter.AlignRight, Kind: exporter.CellInt, PDFWeight: 1.3, XLSXWidth: 16},
					{Header: "Proporsi", Align: exporter.AlignRight, Kind: exporter.CellPercent, PDFWeight: 1.2, XLSXWidth: 14},
					{Header: "Total Pagu", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 2.0, XLSXWidth: 22},
					{Header: "Total Realisasi", Align: exporter.AlignRight, Kind: exporter.CellCurrency, PDFWeight: 2.0, XLSXWidth: 22},
				},
				Rows: stRows,
			},
		},
	}

	return envelope, doc, kpis.TotalPrograms, nil
}
