package main

import (
	"log"

	"github.com/muhamadnurfi/progshol-app/api/internal/config"
	"github.com/muhamadnurfi/progshol-app/api/internal/database"
	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm/clause"
)

func main() {
	cfg := config.Load()
	db := database.Connect(cfg.DatabaseURL, cfg.AppEnv)

	// 1. Seed Roles
	roles := []models.Role{
		{Code: "admin", Name: "Admin", Description: "Pengelola penuh sistem, pengguna, divisi, dan tahun amal solih"},
		{Code: "keimaman", Name: "Keimaman", Description: "Pengawas seluruh program dan pemberi persetujuan program/revisi anggaran"},
		{Code: "keuangan", Name: "Keuangan", Description: "Pemeriksa kelayakan anggaran dan pencatat realisasi pengeluaran"},
		{Code: "divisi", Name: "User Divisi", Description: "Pengaju dan pelaksana program amal solih divisi"},
	}
	if err := db.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "code"}}, DoNothing: true}).Create(&roles).Error; err != nil {
		log.Fatalf("Gagal seed roles: %v", err)
	}

	// 2. Seed Divisions (5 divisi sesuai PRD)
	divisions := []models.Division{
		{Code: "keimaman", Name: "Keimaman", Description: "Mengawasi seluruh program dan memberikan persetujuan program amal solih"},
		{Code: "keuangan", Name: "Keuangan", Description: "Memeriksa, mengevaluasi, dan memantau anggaran program"},
		{Code: "penerobos", Name: "Penerobos", Description: "Mengelola program pengajian dan kegiatan keagamaan"},
		{Code: "muda_mudi", Name: "Pengurus Muda-mudi", Description: "Mengelola program dan kegiatan kepemudaan"},
		{Code: "ppg", Name: "PPG", Description: "Mengelola program caberawit dan kegiatan anak-anak"},
	}
	if err := db.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "code"}}, DoNothing: true}).Create(&divisions).Error; err != nil {
		log.Fatalf("Gagal seed divisions: %v", err)
	}

	// 3. Seed Work Years (2026 aktif, 2027 persiapan)
	workYears := []models.WorkYear{
		{Year: 2026, IsActive: true},
		{Year: 2027, IsActive: false},
	}
	if err := db.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "year"}}, DoNothing: true}).Create(&workYears).Error; err != nil {
		log.Fatalf("Gagal seed work_years: %v", err)
	}

	// 4. Seed Admin Default
	var adminRole models.Role
	if err := db.Where("code = ?", "admin").First(&adminRole).Error; err != nil {
		log.Fatalf("Role admin tidak ditemukan: %v", err)
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte("Admin123!"), bcrypt.DefaultCost)
	if err != nil {
		log.Fatalf("Gagal hash password: %v", err)
	}

	adminUsername := "admin"
	adminUser := models.User{
		Name:         "Administrator",
		Email:        "admin@progshol.local",
		Username:     &adminUsername,
		PasswordHash: string(hashedPassword),
		RoleID:       adminRole.ID,
		IsActive:     true,
	}
	if err := db.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "email"}}, DoNothing: true}).Create(&adminUser).Error; err != nil {
		log.Fatalf("Gagal seed user admin: %v", err)
	}

	// Pastikan akun admin yang sudah ada sebelumnya juga memiliki username "admin" jika belum terisi
	var existingUsernameCount int64
	if err := db.Model(&models.User{}).Where("LOWER(username) = ?", adminUsername).Count(&existingUsernameCount).Error; err == nil && existingUsernameCount == 0 {
		if err := db.Model(&models.User{}).
			Where("LOWER(email) = ? AND username IS NULL", "admin@progshol.local").
			Update("username", adminUsername).Error; err != nil {
			log.Printf("Peringatan: gagal mengisi username default admin: %v", err)
		}
	}

	log.Println("Seeder fondasi selesai dijalankan!")
	log.Println("Akun dev default -> Email: admin@progshol.local | Username: admin | Password: Admin123!")
}
