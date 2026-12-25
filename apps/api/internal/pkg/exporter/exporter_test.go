package exporter

import (
	"bytes"
	"math"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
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
		assert.Equal(t, tc.want, FormatRupiah(tc.in))
	}
}

func TestBuildFilename(t *testing.T) {
	ts := time.Date(2026, 12, 25, 8, 30, 0, 0, time.UTC) // 15:30 WIB
	got := BuildFilename("laporan-program", "Tahun 2026 / Divisi!", ts, "xlsx")
	assert.Equal(t, "progshol-laporan-program-tahun-2026-divisi-20261225-1530.xlsx", got)
}

func TestGenerateXLSXAndPDF_Smoke(t *testing.T) {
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

	var xlsxBytes []byte
	var err error
	require.NotPanics(t, func() {
		xlsxBytes, err = GenerateXLSX(doc)
	})
	require.NoError(t, err)
	require.Greater(t, len(xlsxBytes), 100)
	assert.True(t, bytes.HasPrefix(xlsxBytes, []byte("PK")), "XLSX harus memiliki ZIP magic header PK")

	wb, err := excelize.OpenReader(bytes.NewReader(xlsxBytes))
	require.NoError(t, err)
	defer func() { _ = wb.Close() }()

	sheets := wb.GetSheetList()
	assert.Len(t, sheets, 2)

	var pdfBytes []byte
	require.NotPanics(t, func() {
		pdfBytes, err = GeneratePDF(doc)
	})
	require.NoError(t, err)
	require.Greater(t, len(pdfBytes), 100)
	assert.True(t, strings.HasPrefix(string(pdfBytes), "%PDF-"), "PDF harus memiliki magic header %PDF-")
	assert.Contains(t, string(pdfBytes), "%%EOF")
}

func TestGenerateXLSXAndPDF_EmptyDocumentNoPanic(t *testing.T) {
	emptyDoc := ReportDocument{
		Title:       "Laporan Kosong",
		GeneratedAt: time.Date(2026, 12, 25, 15, 30, 0, 0, WIBZone),
		GeneratedBy: "Sistem",
		Sections:    nil,
	}

	require.NotPanics(t, func() {
		xlsxBytes, err := GenerateXLSX(emptyDoc)
		require.NoError(t, err)
		assert.True(t, bytes.HasPrefix(xlsxBytes, []byte("PK")))
	})

	require.NotPanics(t, func() {
		pdfBytes, err := GeneratePDF(emptyDoc)
		require.NoError(t, err)
		assert.True(t, strings.HasPrefix(string(pdfBytes), "%PDF-"))
	})
}
