package exporter

import (
	"fmt"
	"math"
	"strings"
	"time"
	"unicode"
)

var (
	WIBZone = time.FixedZone("WIB", 7*3600)

	monthsID = [...]string{
		"",
		"Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
		"Jul", "Agu", "Sep", "Okt", "Nov", "Des",
	}

	pdfReplacer = strings.NewReplacer(
		"\r\n", "\n",
		"\r", "\n",
		"\t", "  ",
		"—", "-",
		"–", "-",
		"−", "-",
		"“", "\"",
		"”", "\"",
		"‘", "'",
		"’", "'",
		"•", "-",
		"→", "->",
		"←", "<-",
		"≤", "<=",
		"≥", ">=",
		"×", "x",
		"\u00a0", " ",
	)
)

// FormatRupiah memformat nominal int64 (BIGINT) ke format Rupiah Indonesia tanpa floating-point.
func FormatRupiah(amount int64) string {
	if amount == 0 {
		return "Rp 0"
	}

	negative := amount < 0
	var absVal uint64
	if negative {
		if amount == math.MinInt64 {
			absVal = uint64(math.MaxInt64) + 1
		} else {
			absVal = uint64(-amount)
		}
	} else {
		absVal = uint64(amount)
	}

	formatted := formatUintWithDots(absVal)
	if negative {
		return "-Rp " + formatted
	}
	return "Rp " + formatted
}

// FormatInt memformat bilangan bulat int64 dengan pemisah ribuan titik.
func FormatInt(n int64) string {
	if n == 0 {
		return "0"
	}
	negative := n < 0
	var absVal uint64
	if negative {
		if n == math.MinInt64 {
			absVal = uint64(math.MaxInt64) + 1
		} else {
			absVal = uint64(-n)
		}
	} else {
		absVal = uint64(n)
	}
	formatted := formatUintWithDots(absVal)
	if negative {
		return "-" + formatted
	}
	return formatted
}

func formatUintWithDots(n uint64) string {
	raw := fmt.Sprintf("%d", n)
	if len(raw) <= 3 {
		return raw
	}

	var b strings.Builder
	b.Grow(len(raw) + len(raw)/3)
	rem := len(raw) % 3
	if rem > 0 {
		b.WriteString(raw[:rem])
	}
	for i := rem; i < len(raw); i += 3 {
		if b.Len() > 0 {
			b.WriteByte('.')
		}
		b.WriteString(raw[i : i+3])
	}
	return b.String()
}

// FormatPercent memformat persentase dengan koma desimal ala Indonesia (contoh: 75,50%).
func FormatPercent(p float64) string {
	return strings.ReplaceAll(fmt.Sprintf("%.2f%%", p), ".", ",")
}

// FormatDateID memformat tanggal ke format ringkas Indonesia (contoh: 25 Des 2026).
func FormatDateID(t time.Time) string {
	if t.IsZero() {
		return "-"
	}
	m := int(t.Month())
	if m < 1 || m > 12 {
		return t.Format("2006-01-02")
	}
	return fmt.Sprintf("%02d %s %04d", t.Day(), monthsID[m], t.Year())
}

// FormatDateTimeID memformat waktu ke WIB (contoh: 25 Des 2026, 15:30 WIB).
func FormatDateTimeID(t time.Time) string {
	if t.IsZero() {
		return "-"
	}
	wib := t.In(WIBZone)
	return fmt.Sprintf("%s, %02d:%02d WIB", FormatDateID(wib), wib.Hour(), wib.Minute())
}

// SanitizeSheetName membersihkan nama sheet agar memenuhi aturan Excel (maks 31 karakter).
func SanitizeSheetName(name string) string {
	cleaned := strings.TrimSpace(name)
	if cleaned == "" {
		return "Laporan"
	}

	var b strings.Builder
	for _, r := range cleaned {
		switch r {
		case '\\', '/', '?', '*', '[', ']', ':':
			b.WriteRune(' ')
		default:
			b.WriteRune(r)
		}
	}

	res := strings.TrimSpace(b.String())
	if res == "" {
		return "Laporan"
	}
	runes := []rune(res)
	if len(runes) > 31 {
		res = strings.TrimSpace(string(runes[:31]))
	}
	return res
}

// SanitizePDFText menormalisasi karakter Unicode ke rentang Latin-1 yang aman untuk font standar fpdf.
func SanitizePDFText(s string) string {
	if s == "" {
		return ""
	}
	s = pdfReplacer.Replace(s)
	var b strings.Builder
	b.Grow(len(s))
	for _, r := range s {
		if r == '\n' || (r >= 0x20 && r <= 0x7E) || (r >= 0xA0 && r <= 0xFF) {
			b.WriteRune(r)
		} else if unicode.IsSpace(r) {
			b.WriteByte(' ')
		} else {
			b.WriteByte('?')
		}
	}
	return b.String()
}

// BuildFilename menghasilkan nama file unduhan yang bersih, deterministik, dan aman untuk Content-Disposition.
func BuildFilename(slug, scopeLabel string, generatedAt time.Time, ext string) string {
	cleanSlug := sanitizeFilenamePart(slug)
	if cleanSlug == "" {
		cleanSlug = "laporan"
	}
	cleanScope := sanitizeFilenamePart(scopeLabel)
	cleanExt := strings.TrimPrefix(strings.ToLower(strings.TrimSpace(ext)), ".")
	if cleanExt == "" {
		cleanExt = "bin"
	}

	ts := generatedAt.In(WIBZone).Format("20060102-1504")
	if cleanScope != "" {
		return fmt.Sprintf("progshol-%s-%s-%s.%s", cleanSlug, cleanScope, ts, cleanExt)
	}
	return fmt.Sprintf("progshol-%s-%s.%s", cleanSlug, ts, cleanExt)
}

func sanitizeFilenamePart(raw string) string {
	lower := strings.ToLower(strings.TrimSpace(raw))
	var b strings.Builder
	lastDash := false
	for _, r := range lower {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			lastDash = false
		} else if !lastDash && b.Len() > 0 {
			b.WriteByte('-')
			lastDash = true
		}
	}
	return strings.Trim(b.String(), "-")
}

func formatCellDisplay(cell Cell, fallbackKind CellKind) string {
	kind := cell.Kind
	if kind == "" {
		kind = fallbackKind
	}
	switch kind {
	case CellCurrency:
		return FormatRupiah(cell.IntVal)
	case CellInt:
		return FormatInt(cell.IntVal)
	case CellPercent:
		return FormatPercent(cell.FloatVal)
	default:
		if cell.Text == "" {
			return "-"
		}
		return cell.Text
	}
}
