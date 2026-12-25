package exporter

import (
	"bytes"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/xuri/excelize/v2"
)

const (
	xlsxCurrencyFormat = `"Rp "#,##0;-"Rp "#,##0;"Rp "0`
	xlsxIntFormat      = `#,##0`
	xlsxPercentFormat  = `0.00"%"`
)

type xlsxStyleSet struct {
	orgBanner     int
	titleBanner   int
	subtitle      int
	metaLabel     int
	metaValue     int
	highlightLbl  int
	highlightVal  int
	sectionTitle  int
	tableHeader   map[ColumnAlign]int
	dataNormal    map[string]int
	dataAlt       map[string]int
	totalRow      map[string]int
	emptyRow      int
}

// GenerateXLSX merender ReportDocument menjadi file Excel (.xlsx) dengan styling rapi & format Rupiah int64.
func GenerateXLSX(doc ReportDocument) ([]byte, error) {
	f := excelize.NewFile()
	defer func() {
		_ = f.Close()
	}()

	if doc.Organization == "" {
		doc.Organization = "PROGSHOL — Sistem Manajemen Program Amal Solih Tahunan"
	}
	if doc.GeneratedAt.IsZero() {
		doc.GeneratedAt = time.Now().In(WIBZone)
	}

	styles, err := buildXLSXStyles(f)
	if err != nil {
		return nil, fmt.Errorf("gagal membuat style excel: %w", err)
	}

	sections := doc.Sections
	if len(sections) == 0 {
		sections = []Section{{SheetName: "Laporan", Title: doc.Title}}
	}

	usedSheetNames := make(map[string]int)

	for idx, sec := range sections {
		sheetName := uniqueSheetName(SanitizeSheetName(sec.SheetName), usedSheetNames)
		if idx == 0 {
			defaultSheet := f.GetSheetName(0)
			if err := f.SetSheetName(defaultSheet, sheetName); err != nil {
				return nil, fmt.Errorf("gagal mengubah nama sheet utama: %w", err)
			}
		} else {
			if _, err := f.NewSheet(sheetName); err != nil {
				return nil, fmt.Errorf("gagal menambah sheet %s: %w", sheetName, err)
			}
		}

		if err := renderXLSXSheet(f, sheetName, doc, sec, idx == 0, styles); err != nil {
			return nil, err
		}
	}

	f.SetActiveSheet(0)

	var buf bytes.Buffer
	if err := f.Write(&buf); err != nil {
		return nil, fmt.Errorf("gagal menulis output excel: %w", err)
	}
	return buf.Bytes(), nil
}

func uniqueSheetName(base string, used map[string]int) string {
	key := strings.ToLower(base)
	count := used[key]
	used[key] = count + 1
	if count == 0 {
		return base
	}
	suffix := fmt.Sprintf(" %d", count+1)
	runes := []rune(base)
	maxBase := 31 - len(suffix)
	if len(runes) > maxBase {
		base = strings.TrimSpace(string(runes[:maxBase]))
	}
	return base + suffix
}

func renderXLSXSheet(f *excelize.File, sheet string, doc ReportDocument, sec Section, isFirst bool, styles *xlsxStyleSet) error {
	colCount := len(sec.Columns)
	if colCount < 4 {
		colCount = 4
	}
	lastCol, err := excelize.ColumnNumberToName(colCount)
	if err != nil {
		return err
	}

	rowIdx := 1

	// Kop organisasi
	_ = f.MergeCell(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("%s%d", lastCol, rowIdx))
	_ = f.SetCellValue(sheet, fmt.Sprintf("A%d", rowIdx), doc.Organization)
	_ = f.SetCellStyle(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("%s%d", lastCol, rowIdx), styles.orgBanner)
	_ = f.SetRowHeight(sheet, rowIdx, 20)
	rowIdx++

	// Judul laporan / sheet
	titleText := strings.ToUpper(doc.Title)
	if !isFirst && sec.Title != "" {
		titleText = fmt.Sprintf("%s — %s", strings.ToUpper(doc.Title), strings.ToUpper(sec.Title))
	}
	_ = f.MergeCell(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("%s%d", lastCol, rowIdx))
	_ = f.SetCellValue(sheet, fmt.Sprintf("A%d", rowIdx), titleText)
	_ = f.SetCellStyle(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("%s%d", lastCol, rowIdx), styles.titleBanner)
	_ = f.SetRowHeight(sheet, rowIdx, 28)
	rowIdx++

	// Subjudul
	sub := doc.Subtitle
	if !isFirst && sec.Subtitle != "" {
		sub = sec.Subtitle
	}
	if sub != "" {
		_ = f.MergeCell(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("%s%d", lastCol, rowIdx))
		_ = f.SetCellValue(sheet, fmt.Sprintf("A%d", rowIdx), sub)
		_ = f.SetCellStyle(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("%s%d", lastCol, rowIdx), styles.subtitle)
		_ = f.SetRowHeight(sheet, rowIdx, 18)
		rowIdx++
	}

	rowIdx++ // spasi

	// Metadata filter aktif & info cetak
	metaList := make([]MetaEntry, 0, len(doc.Metadata)+2)
	metaList = append(metaList, doc.Metadata...)
	if doc.GeneratedBy != "" {
		metaList = append(metaList, MetaEntry{Label: "Dicetak Oleh", Value: doc.GeneratedBy})
	}
	metaList = append(metaList, MetaEntry{Label: "Tanggal Cetak", Value: FormatDateTimeID(doc.GeneratedAt)})

	for _, meta := range metaList {
		_ = f.SetCellValue(sheet, fmt.Sprintf("A%d", rowIdx), meta.Label)
		_ = f.SetCellStyle(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("A%d", rowIdx), styles.metaLabel)

		valStart := fmt.Sprintf("B%d", rowIdx)
		valEnd := fmt.Sprintf("%s%d", lastCol, rowIdx)
		_ = f.MergeCell(sheet, valStart, valEnd)
		_ = f.SetCellValue(sheet, valStart, meta.Value)
		_ = f.SetCellStyle(sheet, valStart, valEnd, styles.metaValue)
		_ = f.SetRowHeight(sheet, rowIdx, 19)
		rowIdx++
	}

	// Blok Ringkasan / KPI pada sheet pertama
	if isFirst && len(doc.Highlights) > 0 {
		rowIdx++
		_ = f.MergeCell(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("%s%d", lastCol, rowIdx))
		_ = f.SetCellValue(sheet, fmt.Sprintf("A%d", rowIdx), "RINGKASAN EKSEKUTIF")
		_ = f.SetCellStyle(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("%s%d", lastCol, rowIdx), styles.sectionTitle)
		_ = f.SetRowHeight(sheet, rowIdx, 22)
		rowIdx++

		for _, h := range doc.Highlights {
			_ = f.SetCellValue(sheet, fmt.Sprintf("A%d", rowIdx), h.Label)
			_ = f.SetCellStyle(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("A%d", rowIdx), styles.highlightLbl)

			valStart := fmt.Sprintf("B%d", rowIdx)
			valEnd := fmt.Sprintf("%s%d", lastCol, rowIdx)
			_ = f.MergeCell(sheet, valStart, valEnd)
			_ = f.SetCellValue(sheet, valStart, h.Value)
			_ = f.SetCellStyle(sheet, valStart, valEnd, styles.highlightVal)
			_ = f.SetRowHeight(sheet, rowIdx, 20)
			rowIdx++
		}
	}

	rowIdx++ // spasi sebelum tabel

	if sec.Title != "" {
		_ = f.MergeCell(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("%s%d", lastCol, rowIdx))
		_ = f.SetCellValue(sheet, fmt.Sprintf("A%d", rowIdx), strings.ToUpper(sec.Title))
		_ = f.SetCellStyle(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("%s%d", lastCol, rowIdx), styles.sectionTitle)
		_ = f.SetRowHeight(sheet, rowIdx, 22)
		rowIdx++
	}

	// Hitung lebar kolom adaptif
	colWidths := make([]float64, len(sec.Columns))
	for i, col := range sec.Columns {
		w := col.XLSXWidth
		if w <= 0 {
			w = float64(len([]rune(col.Header)) + 4)
		}
		if float64(len([]rune(col.Header))+4) > w {
			w = float64(len([]rune(col.Header)) + 4)
		}
		colWidths[i] = w
	}

	// Header tabel
	headerRow := rowIdx
	for i, col := range sec.Columns {
		colName, _ := excelize.ColumnNumberToName(i + 1)
		cellRef := fmt.Sprintf("%s%d", colName, rowIdx)
		_ = f.SetCellValue(sheet, cellRef, col.Header)

		align := col.Align
		if align == "" {
			align = AlignLeft
		}
		_ = f.SetCellStyle(sheet, cellRef, cellRef, styles.tableHeader[align])
	}
	_ = f.SetRowHeight(sheet, rowIdx, 26)
	rowIdx++

	// Freeze pane tepat di bawah header tabel agar nyaman di-scroll
	if len(sec.Columns) > 0 {
		_ = f.SetPanes(sheet, &excelize.Panes{
			Freeze:      true,
			Split:       false,
			XSplit:      0,
			YSplit:      headerRow,
			TopLeftCell: fmt.Sprintf("A%d", headerRow+1),
			ActivePane:  "bottomLeft",
		})
	}

	// Baris data
	if len(sec.Rows) == 0 && len(sec.Columns) > 0 {
		emptyText := sec.EmptyText
		if emptyText == "" {
			emptyText = "Tidak ada data untuk filter yang dipilih."
		}
		tableLastCol, _ := excelize.ColumnNumberToName(len(sec.Columns))
		_ = f.MergeCell(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("%s%d", tableLastCol, rowIdx))
		_ = f.SetCellValue(sheet, fmt.Sprintf("A%d", rowIdx), emptyText)
		_ = f.SetCellStyle(sheet, fmt.Sprintf("A%d", rowIdx), fmt.Sprintf("%s%d", tableLastCol, rowIdx), styles.emptyRow)
		_ = f.SetRowHeight(sheet, rowIdx, 24)
	} else {
		for rIdx, row := range sec.Rows {
			maxLines := 1
			for cIdx, col := range sec.Columns {
				colName, _ := excelize.ColumnNumberToName(cIdx + 1)
				cellRef := fmt.Sprintf("%s%d", colName, rowIdx)

				var cell Cell
				if cIdx < len(row.Cells) {
					cell = row.Cells[cIdx]
				}
				kind := cell.Kind
				if kind == "" {
					kind = col.Kind
				}
				if kind == "" {
					kind = CellText
				}

				align := col.Align
				if align == "" {
					if kind == CellCurrency || kind == CellInt || kind == CellPercent {
						align = AlignRight
					} else {
						align = AlignLeft
					}
				}

				var displayLen int
				switch kind {
				case CellCurrency:
					_ = f.SetCellValue(sheet, cellRef, cell.IntVal)
					displayLen = len(FormatRupiah(cell.IntVal)) + 2
				case CellInt:
					_ = f.SetCellValue(sheet, cellRef, cell.IntVal)
					displayLen = len(FormatInt(cell.IntVal)) + 2
				case CellPercent:
					_ = f.SetCellValue(sheet, cellRef, cell.FloatVal)
					displayLen = len(FormatPercent(cell.FloatVal)) + 2
				default:
					val := cell.Text
					if val == "" {
						val = "-"
					}
					_ = f.SetCellValue(sheet, cellRef, val)
					lines := estimateWrappedLines(val, math.Max(colWidths[cIdx], 24))
					if lines > maxLines {
						maxLines = lines
					}
					displayLen = minInt(len([]rune(val))+3, 46)
				}

				if float64(displayLen) > colWidths[cIdx] {
					colWidths[cIdx] = math.Min(float64(displayLen), 46)
				}

				styleKey := fmt.Sprintf("%s:%s", kind, align)
				var styleID int
				switch {
				case row.IsTotal:
					styleID = styles.totalRow[styleKey]
				case rIdx%2 == 1:
					styleID = styles.dataAlt[styleKey]
				default:
					styleID = styles.dataNormal[styleKey]
				}
				_ = f.SetCellStyle(sheet, cellRef, cellRef, styleID)
			}

			height := float64(maxLines)*15.5 + 6
			if row.IsTotal && height < 24 {
				height = 24
			}
			if height < 20 {
				height = 20
			}
			if height > 120 {
				height = 120
			}
			_ = f.SetRowHeight(sheet, rowIdx, height)
			rowIdx++
		}
	}

	// Terapkan lebar kolom
	for i, w := range colWidths {
		if i == 0 && w < 22 {
			// Kolom A dipakai juga untuk label metadata
			w = 22
		}
		if w < 10 {
			w = 10
		}
		if w > 48 {
			w = 48
		}
		colName, _ := excelize.ColumnNumberToName(i + 1)
		_ = f.SetColWidth(sheet, colName, colName, w)
	}

	// Page setup print-ready (A4 Landscape, fit to 1 page wide)
	orientation := "landscape"
	if strings.EqualFold(doc.Orientation, "P") {
		orientation = "portrait"
	}
	sizeA4 := 9
	fitWidth := 1
	fitHeight := 0
	_ = f.SetPageLayout(sheet, &excelize.PageLayoutOptions{
		Size:        &sizeA4,
		Orientation: &orientation,
		FitToWidth:  &fitWidth,
		FitToHeight: &fitHeight,
	})
	fitToPage := true
	_ = f.SetSheetProps(sheet, &excelize.SheetPropsOptions{
		FitToPage: &fitToPage,
	})

	return nil
}

func estimateWrappedLines(s string, colWidth float64) int {
	if s == "" {
		return 1
	}
	if colWidth < 10 {
		colWidth = 10
	}
	total := 0
	for _, part := range strings.Split(s, "\n") {
		n := len([]rune(part))
		if n == 0 {
			total++
			continue
		}
		lines := int(math.Ceil(float64(n) / (colWidth * 0.9)))
		if lines < 1 {
			lines = 1
		}
		total += lines
	}
	if total < 1 {
		return 1
	}
	return total
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}

func buildXLSXStyles(f *excelize.File) (*xlsxStyleSet, error) {
	s := &xlsxStyleSet{
		tableHeader: make(map[ColumnAlign]int),
		dataNormal:  make(map[string]int),
		dataAlt:     make(map[string]int),
		totalRow:    make(map[string]int),
	}

	thinBorder := []excelize.Border{
		{Type: "left", Color: "CBD5E1", Style: 1},
		{Type: "right", Color: "CBD5E1", Style: 1},
		{Type: "top", Color: "CBD5E1", Style: 1},
		{Type: "bottom", Color: "CBD5E1", Style: 1},
	}

	totalBorder := []excelize.Border{
		{Type: "left", Color: "94A3B8", Style: 1},
		{Type: "right", Color: "94A3B8", Style: 1},
		{Type: "top", Color: "0F4C3A", Style: 2},
		{Type: "bottom", Color: "0F4C3A", Style: 2},
	}

	var err error
	s.orgBanner, err = f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 10, Color: "D1FAE5", Family: "Calibri"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"0F4C3A"}, Pattern: 1},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	s.titleBanner, err = f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 14, Color: "FFFFFF", Family: "Calibri"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"0F4C3A"}, Pattern: 1},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	s.subtitle, err = f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Italic: true, Size: 10, Color: "334155", Family: "Calibri"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"F1F5F9"}, Pattern: 1},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	s.metaLabel, err = f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 10, Color: "1E293B", Family: "Calibri"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"F1F5F9"}, Pattern: 1},
		Border:    thinBorder,
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	s.metaValue, err = f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Size: 10, Color: "0F172A", Family: "Calibri"},
		Border:    thinBorder,
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center", WrapText: true},
	})
	if err != nil {
		return nil, err
	}

	s.highlightLbl, err = f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 10, Color: "065F46", Family: "Calibri"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"ECFDF5"}, Pattern: 1},
		Border:    thinBorder,
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	s.highlightVal, err = f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 10, Color: "0F172A", Family: "Calibri"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"FFFFFF"}, Pattern: 1},
		Border:    thinBorder,
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	s.sectionTitle, err = f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 11, Color: "0F4C3A", Family: "Calibri"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"ECFDF5"}, Pattern: 1},
		Border:    []excelize.Border{{Type: "bottom", Color: "0F4C3A", Style: 2}},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	s.emptyRow, err = f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Italic: true, Size: 10, Color: "64748B", Family: "Calibri"},
		Border:    thinBorder,
		Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	aligns := []ColumnAlign{AlignLeft, AlignCenter, AlignRight}
	for _, al := range aligns {
		id, styleErr := f.NewStyle(&excelize.Style{
			Font:      &excelize.Font{Bold: true, Size: 10, Color: "FFFFFF", Family: "Calibri"},
			Fill:      excelize.Fill{Type: "pattern", Color: []string{"1E293B"}, Pattern: 1},
			Border:    thinBorder,
			Alignment: &excelize.Alignment{Horizontal: string(al), Vertical: "center", WrapText: true},
		})
		if styleErr != nil {
			return nil, styleErr
		}
		s.tableHeader[al] = id
	}

	kinds := []CellKind{CellText, CellCurrency, CellInt, CellPercent}
	for _, kind := range kinds {
		var customFmt *string
		switch kind {
		case CellCurrency:
			cf := xlsxCurrencyFormat
			customFmt = &cf
		case CellInt:
			cf := xlsxIntFormat
			customFmt = &cf
		case CellPercent:
			cf := xlsxPercentFormat
			customFmt = &cf
		}

		for _, al := range aligns {
			key := fmt.Sprintf("%s:%s", kind, al)

			normID, styleErr := f.NewStyle(&excelize.Style{
				Font:         &excelize.Font{Size: 10, Color: "0F172A", Family: "Calibri"},
				Border:       thinBorder,
				CustomNumFmt: customFmt,
				Alignment:    &excelize.Alignment{Horizontal: string(al), Vertical: "top", WrapText: true},
			})
			if styleErr != nil {
				return nil, styleErr
			}
			s.dataNormal[key] = normID

			altID, styleErr := f.NewStyle(&excelize.Style{
				Font:         &excelize.Font{Size: 10, Color: "0F172A", Family: "Calibri"},
				Fill:         excelize.Fill{Type: "pattern", Color: []string{"F8FAFC"}, Pattern: 1},
				Border:       thinBorder,
				CustomNumFmt: customFmt,
				Alignment:    &excelize.Alignment{Horizontal: string(al), Vertical: "top", WrapText: true},
			})
			if styleErr != nil {
				return nil, styleErr
			}
			s.dataAlt[key] = altID

			totID, styleErr := f.NewStyle(&excelize.Style{
				Font:         &excelize.Font{Bold: true, Size: 10, Color: "064E3B", Family: "Calibri"},
				Fill:         excelize.Fill{Type: "pattern", Color: []string{"D1FAE5"}, Pattern: 1},
				Border:       totalBorder,
				CustomNumFmt: customFmt,
				Alignment:    &excelize.Alignment{Horizontal: string(al), Vertical: "center", WrapText: true},
			})
			if styleErr != nil {
				return nil, styleErr
			}
			s.totalRow[key] = totID
		}
	}

	return s, nil
}
