package exporter

import "time"

type ColumnAlign string

const (
	AlignLeft   ColumnAlign = "left"
	AlignCenter ColumnAlign = "center"
	AlignRight  ColumnAlign = "right"
)

type CellKind string

const (
	CellText     CellKind = "text"
	CellCurrency CellKind = "currency"
	CellInt      CellKind = "int"
	CellPercent  CellKind = "percent"
)

type Column struct {
	Header    string
	Align     ColumnAlign
	Kind      CellKind
	PDFWeight float64
	XLSXWidth float64
}

type Cell struct {
	Text     string
	IntVal   int64
	FloatVal float64
	Kind     CellKind
}

func TextCell(v string) Cell {
	return Cell{Text: v, Kind: CellText}
}

func CurrencyCell(v int64) Cell {
	return Cell{IntVal: v, Kind: CellCurrency}
}

func IntCell(v int64) Cell {
	return Cell{IntVal: v, Kind: CellInt}
}

func PercentCell(v float64) Cell {
	return Cell{FloatVal: v, Kind: CellPercent}
}

type Row struct {
	Cells   []Cell
	IsTotal bool
}

type MetaEntry struct {
	Label string
	Value string
}

type SummaryItem struct {
	Label string
	Value string
}

type Section struct {
	SheetName string
	Title     string
	Subtitle  string
	Columns   []Column
	Rows      []Row
	EmptyText string
}

type ReportDocument struct {
	Organization string
	Title        string
	Subtitle     string
	GeneratedAt  time.Time
	GeneratedBy  string
	Metadata     []MetaEntry
	Highlights   []SummaryItem
	Sections     []Section
	Orientation  string // "L" (landscape, default) atau "P" (portrait)
}
