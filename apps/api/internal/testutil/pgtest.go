package testutil

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"github.com/muhamadnurfi/progshol-app/api/internal/models"
	"github.com/stretchr/testify/require"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

const DefaultTestPassword = "Progshol2026!"

// Fixtures menyimpan entitas master & akun uji lintas role yang siap dipakai integration test.
type Fixtures struct {
	Roles            map[string]models.Role
	Divisions        map[string]models.Division
	ActiveWorkYear   models.WorkYear
	ArchivedWorkYear models.WorkYear

	Admin           models.User
	Keimaman1       models.User
	Keimaman2       models.User
	Keuangan        models.User
	DivisiPenerobos models.User
	DivisiPPG       models.User
	InactiveUser    models.User
}

// SetupPostgresTestDB membuka koneksi PostgreSQL dari TEST_DATABASE_URL, membuat schema uji
// terisolasi per test, mengeksekusi seluruh file migrasi SQL produksi (000001-000003), dan
// membersihkan schema secara otomatis di t.Cleanup.
// Jika TEST_DATABASE_URL belum diset, test dilewati rapi via t.Skip.
func SetupPostgresTestDB(t *testing.T) *gorm.DB {
	t.Helper()

	baseDSN := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if baseDSN == "" {
		t.Skip("TEST_DATABASE_URL belum diset; melewati PostgreSQL integration test")
	}

	schemaName := generateSchemaName()

	adminDB, err := gorm.Open(postgres.New(postgres.Config{
		DSN:                  baseDSN,
		PreferSimpleProtocol: true,
	}), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	require.NoError(t, err, "gagal terhubung ke TEST_DATABASE_URL")

	adminSQLDB, err := adminDB.DB()
	require.NoError(t, err)

	err = adminDB.Exec(fmt.Sprintf(`CREATE SCHEMA "%s"`, schemaName)).Error
	require.NoError(t, err, "gagal membuat schema uji PostgreSQL %s", schemaName)

	scopedDSN, err := withSearchPath(baseDSN, schemaName)
	require.NoError(t, err, "gagal menyusun DSN dengan search_path terisolasi")

	db, err := gorm.Open(postgres.New(postgres.Config{
		DSN:                  scopedDSN,
		PreferSimpleProtocol: true,
	}), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		_ = adminDB.Exec(fmt.Sprintf(`DROP SCHEMA IF EXISTS "%s" CASCADE`, schemaName)).Error
		_ = adminSQLDB.Close()
		t.Fatalf("gagal membuka koneksi schema uji %s: %v", schemaName, err)
	}

	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(5)
	sqlDB.SetMaxIdleConns(2)

	t.Cleanup(func() {
		_ = sqlDB.Close()
		_ = adminDB.Exec(fmt.Sprintf(`DROP SCHEMA IF EXISTS "%s" CASCADE`, schemaName)).Error
		_ = adminSQLDB.Close()
	})

	runMigrations(t, db)
	return db
}

// SeedFixtures mengisi data master (roles, divisions, active & archived work_years) dan akun uji.
func SeedFixtures(t *testing.T, db *gorm.DB) *Fixtures {
	t.Helper()

	f := &Fixtures{
		Roles:     make(map[string]models.Role),
		Divisions: make(map[string]models.Division),
	}

	roleSeeds := []models.Role{
		{Code: "admin", Name: "Admin", Description: "Administrator sistem"},
		{Code: "keimaman", Name: "Keimaman", Description: "Tim Keimaman"},
		{Code: "keuangan", Name: "Keuangan", Description: "Divisi Keuangan"},
		{Code: "divisi", Name: "User Divisi", Description: "Pengurus Divisi"},
	}
	for _, r := range roleSeeds {
		require.NoError(t, db.Create(&r).Error)
		f.Roles[r.Code] = r
	}

	divSeeds := []models.Division{
		{Code: "keimaman", Name: "Keimaman", IsActive: true},
		{Code: "keuangan", Name: "Keuangan", IsActive: true},
		{Code: "penerobos", Name: "Penerobos", IsActive: true},
		{Code: "muda_mudi", Name: "Pengurus Muda-mudi", IsActive: true},
		{Code: "ppg", Name: "PPG", IsActive: true},
	}
	for _, d := range divSeeds {
		require.NoError(t, db.Create(&d).Error)
		f.Divisions[d.Code] = d
	}

	activeWY := models.WorkYear{Year: 2026, IsActive: true}
	archivedWY := models.WorkYear{Year: 2025, IsActive: false}
	require.NoError(t, db.Create(&activeWY).Error)
	require.NoError(t, db.Create(&archivedWY).Error)
	f.ActiveWorkYear = activeWY
	f.ArchivedWorkYear = archivedWY

	hashBytes, err := bcrypt.GenerateFromPassword([]byte(DefaultTestPassword), bcrypt.MinCost)
	require.NoError(t, err)
	pwHash := string(hashBytes)

	createUser := func(name, email, username, roleCode, divCode string, active bool) models.User {
		u := models.User{
			Name:         name,
			Email:        email,
			PasswordHash: pwHash,
			RoleID:       f.Roles[roleCode].ID,
			IsActive:     true,
		}
		if username != "" {
			un := username
			u.Username = &un
		}
		if divCode != "" {
			did := f.Divisions[divCode].ID
			u.DivisionID = &did
		}
		require.NoError(t, db.Create(&u).Error)
		if !active {
			// GORM default:true mengabaikan bool zero value saat Create; update eksplisit ke false
			require.NoError(t, db.Model(&models.User{}).Where("id = ?", u.ID).Update("is_active", false).Error)
			u.IsActive = false
		}
		require.NoError(t, db.Preload("Role").Preload("Division").First(&u, "id = ?", u.ID).Error)
		return u
	}

	f.Admin = createUser("Admin Uji", "admin@progshol.local", "admin", "admin", "", true)
	f.Keimaman1 = createUser("Keimaman Satu", "keimaman1@progshol.local", "keimaman1", "keimaman", "keimaman", true)
	f.Keimaman2 = createUser("Keimaman Dua", "keimaman2@progshol.local", "keimaman2", "keimaman", "keimaman", true)
	f.Keuangan = createUser("Bendahara Uji", "keuangan@progshol.local", "keuangan", "keuangan", "keuangan", true)
	f.DivisiPenerobos = createUser("Ketua Penerobos", "penerobos@progshol.local", "penerobos", "divisi", "penerobos", true)
	f.DivisiPPG = createUser("Ketua PPG", "ppg@progshol.local", "ppg", "divisi", "ppg", true)
	f.InactiveUser = createUser("Akun Nonaktif", "nonaktif@progshol.local", "nonaktif", "divisi", "muda_mudi", false)

	return f
}

func runMigrations(t *testing.T, db *gorm.DB) {
	t.Helper()

	_, thisFile, _, ok := runtime.Caller(0)
	require.True(t, ok)

	migrationsDir := filepath.Join(filepath.Dir(thisFile), "..", "database", "migrations")
	files := []string{
		"000001_init_foundation.up.sql",
		"000002_init_core_modules.up.sql",
		"000003_add_users_username.up.sql",
	}

	for _, name := range files {
		fullPath := filepath.Join(migrationsDir, name)
		content, err := os.ReadFile(fullPath)
		require.NoError(t, err, "gagal membaca migrasi %s", name)
		require.NoError(t, db.Exec(string(content)).Error, "gagal menjalankan migrasi %s", name)
	}
}

func generateSchemaName() string {
	var b [6]byte
	_, _ = rand.Read(b[:])
	return "progshol_test_" + hex.EncodeToString(b[:])
}

func withSearchPath(baseDSN, schema string) (string, error) {
	if strings.HasPrefix(baseDSN, "postgres://") || strings.HasPrefix(baseDSN, "postgresql://") {
		u, err := url.Parse(baseDSN)
		if err != nil {
			return "", err
		}
		q := u.Query()
		q.Set("search_path", schema)
		u.RawQuery = q.Encode()
		return u.String(), nil
	}
	return fmt.Sprintf("%s search_path=%s", baseDSN, schema), nil
}
