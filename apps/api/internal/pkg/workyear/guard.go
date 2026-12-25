package workyear

import (
	"errors"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"gorm.io/gorm"
)

var (
	ErrNotFound = errors.New("Tahun Amal Solih tidak ditemukan")
	ErrReadOnly = errors.New("Tahun Amal Solih sudah ditutup/diarsipkan (read-only); perubahan data hanya diizinkan pada Tahun Amal Solih aktif")
)

// EnsureWorkYearWritable memastikan Tahun Amal Solih yang diberikan berstatus aktif (bukan arsip/read-only).
func EnsureWorkYearWritable(wy *models.WorkYear) error {
	if wy == nil {
		return ErrNotFound
	}
	if !wy.IsActive {
		return ErrReadOnly
	}
	return nil
}

// EnsureActive memuat Tahun Amal Solih berdasarkan ID lalu memastikan statusnya aktif.
func EnsureActive(db *gorm.DB, workYearID string) error {
	var wy models.WorkYear
	if err := db.Select("id, year, is_active").First(&wy, "id = ?", workYearID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return err
	}
	return EnsureWorkYearWritable(&wy)
}
