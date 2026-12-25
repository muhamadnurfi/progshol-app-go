# AGENTS.md — Progshol

Panduan wajib bagi AI coding agent saat bekerja di repositori **Progshol** (Sistem Manajemen Program Amal Solih Tahunan).

## 1. Arsitektur & Tech Stack

Monorepo dengan dua aplikasi utama:

- **`apps/api` (Backend):** Golang, Gin, GORM, PostgreSQL (Supabase), JWT dalam HTTP-only Cookie (`access_token`).
- **`apps/web` (Frontend):** TanStack Start, React, TypeScript, Tailwind CSS v4, TanStack Router, TanStack Query, Bun, Biome, Vitest, Playwright.
- **Dokumentasi:** `docs/PRD.md` adalah sumber kebenaran untuk alur bisnis dan aturan (BR-01 s.d. BR-20).
- **Status Implementasi:** **Modul 1–7 sudah SELESAI dan berjalan** (Auth & Master Data Admin, Program Amal Solih, Persetujuan Keimaman & Review Keuangan, Revisi Anggaran, Realisasi Keuangan, Monitoring & Evaluasi, Dashboard Eksekutif & Audit Trail).

## 2. Struktur Direktori Utama

- `apps/api/cmd/server/main.go` — Entry point API server.
- `apps/api/cmd/seed/main.go` — Seeder idempotent (roles, divisions, work_years, admin).
- `apps/api/internal/config/` — Loader environment variable.
- `apps/api/internal/database/migrations/` — File SQL migrasi berurutan.
- `apps/api/internal/middleware/` — `RequireAuth` & `RequireRoles`.
- `apps/api/internal/models/` — Struct GORM.
- `apps/api/internal/modules/<domain>/` — Handler, service, dan DTO per modul (`auth`, `admin`, `programs`, `approvals`, `finance`, `budgetrevisions`, `monitoring`, `dashboard`).
- `apps/web/src/routes/` — File-based routing TanStack Router (jangan edit `routeTree.gen.ts` secara manual).
- `apps/web/src/components/ui/confirm-dialog.tsx` — Dialog konfirmasi standar pengganti `window.confirm`/`window.alert`.
- `apps/web/src/lib/api.ts` — API client terpusat.

## 3. Aturan Bisnis & Teknis (NON-NEGOTIABLE)

1. **Stabilitas Modul 1–7:** Modul 1–7 sudah selesai dan berjalan. **DILARANG** mengubah kontrak API yang sudah ada atau migrasi database lama tanpa instruksi eksplisit.
2. **Nominal Uang Wajib Integer & Query Agregasi Batched:**
   - Seluruh nominal Rupiah di backend wajib memakai `int64` di Go dan `BIGINT` di PostgreSQL. **DILARANG** memakai `float32`/`float64` untuk perhitungan keuangan.
   - Seluruh endpoint agregasi/ringkasan wajib menggunakan **batched query** (dilarang pola N+1 query).
3. **RBAC Wajib di Backend:** Validasi role (`admin`, `keimaman`, `keuangan`, `divisi`) dan kepemilikan `division_id` wajib ditegakkan di middleware/handler Golang, bukan hanya menyembunyikan tombol di UI.
4. **Audit Trail Khusus Role `admin` & Append-Only:**
   - Setiap mutasi penting (create, update, submit, approve, reject, revise, deactivate) wajib menulis entri ke `audit_logs` tanpa pernah menghapus/mengubah baris log lama.
   - Seluruh akses Audit Trail (`GET /api/v1/audit-logs`, halaman `/audit-logs`, menu sidebar Audit Trail, dan widget aktivitas terbaru di dashboard) bersifat **KHUSUS role `admin`** (bukan `keimaman`, `keuangan`, atau `divisi`).
5. **Transaksi Database:** Operasi lintas tabel (seperti ganti tahun amal solih aktif, approval program, approval revisi anggaran yang menimpa `program_budgets`, dan pencatatan `audit_logs`) **wajib** dibungkus `db.Transaction(...)`.
6. **Auth & Cookie:**
   - Autentikasi menggunakan custom JWT HTTP-only Cookie di `apps/api`. Jangan pasang library auth terpisah (seperti Better Auth) di `apps/web`.
   - Semua request `fetch` di frontend wajib menyertakan `credentials: "include"`.
   - Field `password_hash` tidak boleh pernah keluar di respons JSON (`json:"-"`).
7. **Standar UI, Tailwind CSS v4 & Tipografi Frontend:**
   - **DILARANG** memakai `window.confirm` atau `window.alert`; wajib pakai komponen `ConfirmDialog` (`apps/web/src/components/ui/confirm-dialog.tsx`).
   - Wajib pakai sintaks kanonis Tailwind CSS v4 (`bg-linear-to-*`, `wrap-break-word`, `size-*`, `shadow-xs`).
   - Standar tipografi frontend: `Lexend Deca` (font utama) dan `JetBrains Mono` dengan `tabular-nums` untuk kode program & nominal Rupiah.
8. **Konsistensi Penamaan:** Gunakan nama aplikasi **Progshol** (bukan nama lama seperti WorkPlan) di seluruh UI, copywriting, dan dokumentasi.

## 4. Area Terlarang (Off-Limits)

- **DILARANG** mengubah kontrak API Modul 1–7 yang sudah berjalan atau mengubah isi file migrasi SQL yang sudah ada (`000001_*.sql`, `000002_*.sql`) tanpa instruksi eksplisit. Jika butuh perubahan skema, buat file migrasi baru dengan nomor urut berikutnya.
- **DILARANG** mengedit atau membaca nilai rahasia di file `.env` untuk di-hardcode ke dalam kode atau commit.
- **DILARANG** mengedit file auto-generated seperti `routeTree.gen.ts`.

## 5. Perintah Verifikasi Sebelum Selesai

Jalankan perintah berikut sesuai area yang diubah sebelum melaporkan tugas selesai:

- **Backend (`apps/api`):**
  ```bash
  go vet ./...
  go test ./...
  ```
- **Frontend (`apps/web`):**
  ```bash
  bun run build
  bun run check
  ```
  _(Jalankan juga unit/E2E test jika relevan dengan perubahan.)_
