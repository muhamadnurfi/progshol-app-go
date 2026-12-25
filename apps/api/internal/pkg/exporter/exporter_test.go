package exporter

import (
	"bytes"
	"math"
	"strings"
	"testing"
	"time"

	"github.com/xuri/excelize/v2"
)

func TestFormatRupiah(t *testing.T) {
	tests := []struct {
		in   int64
		want string
	}{
		{0, "Rp 0"},
		{500, "Rp 500"},
		{1500, "Rp 1.500"},
		{1250000, "Rp 1.250.000"},
		{9876543210, "Rp 9.876.543.210"},
		{-250000, "-Rp 250.000"},
		{math.MinInt64, "-Rp 9.223.372.036.854.775.808"},
	}

	for _, tc := range tests {
		if got := FormatRupiah(tc.in); got != tc.want {
			t.Errorf("FormatRupiah(%d) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestBuildFilename(t *testing.T) {
	ts := time.Date(2026, 12, 25, 8, 30, 0, 0, time.UTC) // 15:30 WIB
	got := BuildFilename("laporan-program", "Tahun 2026 / Divisi!", ts, "xlsx")
	want := "progshol-laporan-program-tahun-2026-divisi-20261225-1530.xlsx"
	if got != want {
		t.Fatalf("BuildFilename() = %q, want %q", got, want)
	}
}

func TestGenerateXLSXAndPDF(t *testing.T) {
	doc := ReportDocument{
		Title:       "Laporan Program Amal Solih",
		Subtitle:    "Rekapitulasi Program & Anggaran",
		GeneratedAt: time.Date(2026, 12, 25, 15, 30, 0, 0, WIBZone),
		GeneratedBy: "Admin Progshol",
		Metadata: []MetaEntry{
			{Label: "Tahun Amal Solih", Value: "2026 (Aktif)"},
			{Label: "Divisi", Value: "Semua Divisi"},
		},
		Highlights: []SummaryItem{
			{Label: "Total Program", Value: "2 Program"},
			{Label: "Total Anggaran", Value: FormatRupiah(15000000)},
		},
		Sections: []Section{
			{
				SheetName: "Ringkasan Program",
				Title:     "Daftar Program",
				Columns: []Column{
					{Header: "Kode", Align: AlignLeft, Kind: CellText, PDFWeight: 1.2, XLSXWidth: 16},
					{Header: "Nama Program", Align: AlignLeft, Kind: CellText, PDFWeight: 3.0, XLSXWidth: 32},
					{Header: "Anggaran", Align: AlignRight, Kind: CellCurrency, PDFWeight: 1.8, XLSXWidth: 20},
					{Header: "Serapan", Align: AlignRight, Kind: CellPercent, PDFWeight: 1.1, XLSXWidth: 12},
				},
				Rows: []Row{
					{
						Cells: []Cell{
							TextCell("PRG-2026-001"),
							TextCell("Pengajian Rutin Bulanan — Evaluasi & Dokumentasi"),
							CurrencyCell(10000000),
							PercentCell(75.5),
						},
					},
					{
						Cells: []Cell{
							TextCell("PRG-2026-002"),
							TextCell("Santunan Anak Yatim"),
							CurrencyCell(5000000),
							PercentCell(100),
						},
					},
					{
						IsTotal: true,
						Cells: []Cell{
							TextCell("TOTAL"),
							TextCell("2 Program"),
							CurrencyCell(15000000),
							PercentCell(83.67),
						},
					},
				},
			},
			{
				SheetName: "Sheet Kedua: Test/Invalid*",
				Title:     "Kosong",
				Columns: []Column{
					{Header: "Kolom A", Align: AlignLeft, Kind: CellText, PDFWeight: 1},
				},
				Rows: nil,
			},
		},
	}

	xlsxBytes, err := GenerateXLSX(doc)
	if err != nil {
		t.Fatalf("GenerateXLSX() error = %v", err)
	}
	if len(xlsxBytes) < 4 || !bytes.Equal(xlsxBytes[:2], []byte("PK")) {
		t.Fatalf("expected valid zip/xlsx header PK, got len=%d", len(xlsxBytes))
	}

	wb, err := excelize.OpenReader(bytes.NewReader(xlsxBytes))
	if err != nil {
		t.Fatalf("excelize.OpenReader() error = %v", err)
	}
	defer func() { _ = wb.Close() }()

	if sheets := wb.GetSheetList(); len(sheets) != 2 {
		t.Fatalf("expected 2 sheets, got %d (%v)", len(sheets), sheets)
	}

	pdfBytes, err := GeneratePDF(doc)
	if err != nil {
		t.Fatalf("GeneratePDF() error = %v", err)
	}
	if !strings.HasPrefix(string(pdfBytes), "%PDF-") {
		t.Fatalf("expected valid %%PDF- header, got prefix %q", string(pdfBytes[:minInt(len(pdfBytes), 12)]))
	}
}
