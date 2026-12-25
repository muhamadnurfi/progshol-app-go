package exporter

import (
	"bytes"
	"fmt"
	"strings"
	"time"

	"github.com/go-pdf/fpdf"
)

// GeneratePDF merender ReportDocument menjadi PDF A4 pure-Go dengan kop laporan, metadata filter, dan tabel multi-halaman.
func GeneratePDF(doc ReportDocument) ([]byte, error) {
	orientation := "L"
	if strings.EqualFold(doc.Orientation, "P") {
		orientation = "P"
	}

	if doc.Organization == "" {
		doc.Organization = "PROGSHOL - Sistem Manajemen Program Amal Solih Tahunan"
	}
	if doc.GeneratedAt.IsZero() {
		doc.GeneratedAt = time.Now().In(WIBZone)
	}

	pdf := fpdf.New(orientation, "mm", "A4", "")
	pdf.AliasNbPages("{nb}")

	const (
		marginLeft   = 10.0
		marginRight  = 10.0
		marginTop    = 12.0
		marginBottom = 14.0
	)
	pdf.SetMargins(marginLeft, marginTop, marginRight)
	pdf.SetAutoPageBreak(false, marginBottom)

	pageW, pageH := pdf.GetPageSize()
	usableW := pageW - marginLeft - marginRight
	bottomLimit := pageH - marginBottom

	orgTitle := SanitizePDFText(doc.Organization)
	docTitle := SanitizePDFText(strings.ToUpper(doc.Title))
	printedAt := SanitizePDFText(FormatDateTimeID(doc.GeneratedAt))

	// Running header pada halaman ke-2 dst.
	pdf.SetHeaderFuncMode(func() {
		if pdf.PageNo() == 1 {
			return
		}
		pdf.SetY(7)
		pdf.SetFont("Helvetica", "B", 8)
		pdf.SetTextColor(15, 76, 58)
		pdf.CellFormat(usableW*0.65, 5, fmt.Sprintf("%s  |  %s", orgTitle, docTitle), "", 0, "L", false, 0, "")
		pdf.SetFont("Helvetica", "", 7.5)
		pdf.SetTextColor(100, 116, 139)
		pdf.CellFormat(usableW*0.35, 5, "Dicetak: "+printedAt, "", 1, "R", false, 0, "")
		pdf.SetDrawColor(203, 213, 225)
		pdf.Line(marginLeft, 13, marginLeft+usableW, 13)
		pdf.SetY(16)
	}, true)

	// Footer di setiap halaman
	pdf.SetFooterFunc(func() {
		pdf.SetY(pageH - 10)
		pdf.SetDrawColor(203, 213, 225)
		pdf.Line(marginLeft, pageH-11, marginLeft+usableW, pageH-11)
		pdf.SetFont("Helvetica", "", 7.5)
		pdf.SetTextColor(100, 116, 139)
		footerLeft := "Progshol - Laporan Resmi"
		if doc.GeneratedBy != "" {
			footerLeft = fmt.Sprintf("Progshol | Dicetak oleh %s | %s", SanitizePDFText(doc.GeneratedBy), printedAt)
		}
		pdf.CellFormat(usableW*0.75, 5, footerLeft, "", 0, "L", false, 0, "")
		pdf.CellFormat(usableW*0.25, 5, fmt.Sprintf("Halaman %d dari {nb}", pdf.PageNo()), "", 0, "R", false, 0, "")
	})

	pdf.AddPage()

	// === Kop Laporan Halaman 1 ===
	renderPDFHeaderBanner(pdf, marginLeft, usableW, orgTitle, docTitle, SanitizePDFText(doc.Subtitle))
	renderPDFMetadataBox(pdf, marginLeft, usableW, doc)

	if len(doc.Highlights) > 0 {
		renderPDFHighlights(pdf, marginLeft, usableW, doc.Highlights)
	}

	// === Render Setiap Section / Tabel ===
	for sIdx, sec := range doc.Sections {
		if sIdx > 0 {
			if pdf.GetY()+34 > bottomLimit {
				pdf.AddPage()
			} else {
				pdf.Ln(5)
			}
		}
		renderPDFSection(pdf, marginLeft, usableW, bottomLimit, sec)
	}

	if err := pdf.Error(); err != nil {
		return nil, fmt.Errorf("gagal menyusun dokumen pdf: %w", err)
	}

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		return nil, fmt.Errorf("gagal menghasilkan output pdf: %w", err)
	}
	return buf.Bytes(), nil
}

func renderPDFHeaderBanner(pdf *fpdf.Fpdf, marginLeft, usableW float64, orgTitle, docTitle, subtitle string) {
	y := pdf.GetY()
	bannerH := 18.0
	if subtitle != "" {
		bannerH = 22.0
	}

	pdf.SetFillColor(15, 76, 58) // Deep Emerald
	pdf.Rect(marginLeft, y, usableW, bannerH, "F")

	pdf.SetXY(marginLeft+4, y+2.5)
	pdf.SetFont("Helvetica", "B", 8)
	pdf.SetTextColor(209, 250, 229)
	pdf.CellFormat(usableW-8, 4, orgTitle, "", 1, "L", false, 0, "")

	pdf.SetX(marginLeft + 4)
	pdf.SetFont("Helvetica", "B", 13)
	pdf.SetTextColor(255, 255, 255)
	pdf.CellFormat(usableW-8, 7, docTitle, "", 1, "L", false, 0, "")

	if subtitle != "" {
		pdf.SetX(marginLeft + 4)
		pdf.SetFont("Helvetica", "I", 8.5)
		pdf.SetTextColor(226, 232, 240)
		pdf.CellFormat(usableW-8, 5, subtitle, "", 1, "L", false, 0, "")
	}

	pdf.SetY(y + bannerH + 3)
}

func renderPDFMetadataBox(pdf *fpdf.Fpdf, marginLeft, usableW float64, doc ReportDocument) {
	entries := make([]MetaEntry, 0, len(doc.Metadata)+2)
	entries = append(entries, doc.Metadata...)
	if doc.GeneratedBy != "" {
		entries = append(entries, MetaEntry{Label: "Dicetak Oleh", Value: doc.GeneratedBy})
	}
	entries = append(entries, MetaEntry{Label: "Tanggal Cetak", Value: FormatDateTimeID(doc.GeneratedAt)})

	if len(entries) == 0 {
		return
	}

	startY := pdf.GetY()
	rowH := 5.2
	rows := (len(entries) + 1) / 2
	boxH := float64(rows)*rowH + 3.0

	pdf.SetFillColor(248, 250, 252)
	pdf.SetDrawColor(203, 213, 225)
	pdf.Rect(marginLeft, startY, usableW, boxH, "DF")

	halfW := (usableW - 6) / 2
	lblW := 34.0
	valW := halfW - lblW

	for i, entry := range entries {
		row := i / 2
		col := i % 2
		x := marginLeft + 3 + float64(col)*(halfW+2)
		y := startY + 1.5 + float64(row)*rowH

		pdf.SetXY(x, y)
		pdf.SetFont("Helvetica", "B", 8)
		pdf.SetTextColor(51, 65, 85)
		pdf.CellFormat(lblW, rowH, SanitizePDFText(entry.Label)+":", "", 0, "L", false, 0, "")

		pdf.SetFont("Helvetica", "", 8)
		pdf.SetTextColor(15, 23, 42)
		pdf.CellFormat(valW, rowH, truncatePDFSingleLine(pdf, SanitizePDFText(entry.Value), valW-1), "", 0, "L", false, 0, "")
	}

	pdf.SetY(startY + boxH + 3.5)
}

func renderPDFHighlights(pdf *fpdf.Fpdf, marginLeft, usableW float64, items []SummaryItem) {
	const maxPerRow = 4
	gap := 3.0
	cardH := 13.5

	for start := 0; start < len(items); start += maxPerRow {
		end := start + maxPerRow
		if end > len(items) {
			end = len(items)
		}
		chunk := items[start:end]
		cardW := (usableW - gap*float64(len(chunk)-1)) / float64(len(chunk))
		y := pdf.GetY()

		for i, item := range chunk {
			x := marginLeft + float64(i)*(cardW+gap)
			pdf.SetFillColor(236, 253, 245)
			pdf.SetDrawColor(167, 243, 208)
			pdf.Rect(x, y, cardW, cardH, "DF")

			// Aksen garis emerald di sisi kiri kartu
			pdf.SetFillColor(15, 76, 58)
			pdf.Rect(x, y, 1.4, cardH, "F")

			pdf.SetXY(x+3, y+2)
			pdf.SetFont("Helvetica", "", 7.2)
			pdf.SetTextColor(6, 95, 70)
			pdf.CellFormat(cardW-4.5, 4, truncatePDFSingleLine(pdf, SanitizePDFText(item.Label), cardW-5), "", 1, "L", false, 0, "")

			pdf.SetXY(x+3, y+6.5)
			pdf.SetFont("Helvetica", "B", 9.5)
			pdf.SetTextColor(15, 23, 42)
			pdf.CellFormat(cardW-4.5, 5, truncatePDFSingleLine(pdf, SanitizePDFText(item.Value), cardW-5), "", 0, "L", false, 0, "")
		}

		pdf.SetY(y + cardH + 3)
	}
}

func renderPDFSection(pdf *fpdf.Fpdf, marginLeft, usableW, bottomLimit float64, sec Section) {
	if sec.Title != "" {
		if pdf.GetY()+20 > bottomLimit {
			pdf.AddPage()
		}
		pdf.SetFont("Helvetica", "B", 10)
		pdf.SetTextColor(15, 76, 58)
		pdf.CellFormat(usableW, 6.5, SanitizePDFText(strings.ToUpper(sec.Title)), "", 1, "L", false, 0, "")
		if sec.Subtitle != "" {
			pdf.SetFont("Helvetica", "I", 8)
			pdf.SetTextColor(100, 116, 139)
			pdf.CellFormat(usableW, 4.5, SanitizePDFText(sec.Subtitle), "", 1, "L", false, 0, "")
		}
		pdf.Ln(1)
	}

	if len(sec.Columns) == 0 {
		return
	}

	colWidths := computePDFColumnWidths(sec.Columns, usableW)

	drawTableHeader := func() {
		headerLineH := 4.0
		maxHeaderLines := 1
		pdf.SetFont("Helvetica", "B", 7.8)

		headerLines := make([][]string, len(sec.Columns))
		for i, col := range sec.Columns {
			lines := splitPDFText(pdf, SanitizePDFText(col.Header), colWidths[i]-2.0)
			if len(lines) > maxHeaderLines {
				maxHeaderLines = len(lines)
			}
			headerLines[i] = lines
		}

		rowH := float64(maxHeaderLines)*headerLineH + 3.0
		if pdf.GetY()+rowH > bottomLimit {
			pdf.AddPage()
		}

		y := pdf.GetY()
		x := marginLeft
		pdf.SetFillColor(30, 41, 59) // Slate 800
		pdf.SetDrawColor(30, 41, 59)
		pdf.SetTextColor(255, 255, 255)
		pdf.SetFont("Helvetica", "B", 7.8)

		for i, col := range sec.Columns {
			w := colWidths[i]
			pdf.Rect(x, y, w, rowH, "DF")

			lines := headerLines[i]
			textBlockH := float64(len(lines)) * headerLineH
			startTextY := y + (rowH-textBlockH)/2
			align := pdfAlignCode(col.Align, col.Kind)

			for lIdx, line := range lines {
				pdf.SetXY(x+1.0, startTextY+float64(lIdx)*headerLineH)
				pdf.CellFormat(w-2.0, headerLineH, line, "", 0, align, false, 0, "")
			}
			x += w
		}
		pdf.SetY(y + rowH)
	}

	drawTableHeader()

	if len(sec.Rows) == 0 {
		emptyText := sec.EmptyText
		if emptyText == "" {
			emptyText = "Tidak ada data untuk filter yang dipilih."
		}
		pdf.SetFillColor(248, 250, 252)
		pdf.SetDrawColor(203, 213, 225)
		pdf.SetTextColor(100, 116, 139)
		pdf.SetFont("Helvetica", "I", 8.5)
		pdf.SetX(marginLeft)
		pdf.CellFormat(usableW, 9, SanitizePDFText(emptyText), "1", 1, "C", true, 0, "")
		return
	}

	const lineH = 3.9
	const cellPadY = 2.4

	for rIdx, row := range sec.Rows {
		fontStyle := ""
		fontSize := 7.6
		if row.IsTotal {
			fontStyle = "B"
			fontSize = 8.0
		}
		pdf.SetFont("Helvetica", fontStyle, fontSize)

		cellLines := make([][]string, len(sec.Columns))
		maxLines := 1
		for cIdx, col := range sec.Columns {
			var cell Cell
			if cIdx < len(row.Cells) {
				cell = row.Cells[cIdx]
			}
			text := SanitizePDFText(formatCellDisplay(cell, col.Kind))
			lines := splitPDFText(pdf, text, colWidths[cIdx]-2.0)
			if len(lines) > maxLines {
				maxLines = len(lines)
			}
			cellLines[cIdx] = lines
		}

		rowH := float64(maxLines)*lineH + cellPadY
		if row.IsTotal && rowH < 7.0 {
			rowH = 7.0
		}

		// Pindah halaman otomatis & cetak ulang header tabel
		if pdf.GetY()+rowH > bottomLimit {
			pdf.AddPage()
			drawTableHeader()
			pdf.SetFont("Helvetica", fontStyle, fontSize)
		}

		y := pdf.GetY()
		x := marginLeft

		switch {
		case row.IsTotal:
			pdf.SetFillColor(209, 250, 229) // Emerald 100
			pdf.SetDrawColor(15, 76, 58)
			pdf.SetTextColor(6, 78, 59)
		case rIdx%2 == 1:
			pdf.SetFillColor(248, 250, 252) // Slate 50
			pdf.SetDrawColor(203, 213, 225)
			pdf.SetTextColor(15, 23, 42)
		default:
			pdf.SetFillColor(255, 255, 255)
			pdf.SetDrawColor(203, 213, 225)
			pdf.SetTextColor(15, 23, 42)
		}

		for cIdx, col := range sec.Columns {
			w := colWidths[cIdx]
			pdf.Rect(x, y, w, rowH, "DF")

			var cell Cell
			if cIdx < len(row.Cells) {
				cell = row.Cells[cIdx]
			}
			kind := cell.Kind
			if kind == "" {
				kind = col.Kind
			}
			align := pdfAlignCode(col.Align, kind)

			lines := cellLines[cIdx]
			startTextY := y + cellPadY/2
			if row.IsTotal {
				blockH := float64(len(lines)) * lineH
				startTextY = y + (rowH-blockH)/2
			}
			for lIdx, line := range lines {
				pdf.SetXY(x+1.0, startTextY+float64(lIdx)*lineH)
				pdf.CellFormat(w-2.0, lineH, line, "", 0, align, false, 0, "")
			}
			x += w
		}

		pdf.SetY(y + rowH)
	}
}

func computePDFColumnWidths(cols []Column, usableW float64) []float64 {
	widths := make([]float64, len(cols))
	var totalWeight float64
	for _, col := range cols {
		w := col.PDFWeight
		if w <= 0 {
			w = 1
		}
		totalWeight += w
	}
	if totalWeight <= 0 {
		totalWeight = float64(len(cols))
	}
	for i, col := range cols {
		w := col.PDFWeight
		if w <= 0 {
			w = 1
		}
		widths[i] = usableW * (w / totalWeight)
	}
	return widths
}

func pdfAlignCode(align ColumnAlign, kind CellKind) string {
	switch align {
	case AlignRight:
		return "R"
	case AlignCenter:
		return "C"
	case AlignLeft:
		return "L"
	default:
		if kind == CellCurrency || kind == CellInt || kind == CellPercent {
			return "R"
		}
		return "L"
	}
}

func splitPDFText(pdf *fpdf.Fpdf, text string, maxWidth float64) []string {
	if maxWidth < 4 {
		maxWidth = 4
	}
	if text == "" {
		return []string{"-"}
	}
	rawLines := pdf.SplitLines([]byte(text), maxWidth)
	if len(rawLines) == 0 {
		return []string{"-"}
	}
	out := make([]string, 0, len(rawLines))
	for _, l := range rawLines {
		out = append(out, string(l))
	}
	return out
}

func truncatePDFSingleLine(pdf *fpdf.Fpdf, text string, maxWidth float64) string {
	if pdf.GetStringWidth(text) <= maxWidth {
		return text
	}
	ellipsis := "..."
	runes := []rune(text)
	for len(runes) > 0 {
		candidate := string(runes) + ellipsis
		if pdf.GetStringWidth(candidate) <= maxWidth {
			return candidate
		}
		runes = runes[:len(runes)-1]
	}
	return ellipsis
}
