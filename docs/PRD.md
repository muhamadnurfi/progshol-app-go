# PROGSHOL

## Product Requirement Document (PRD)

| Informasi       | Detail                                          |
| --------------- | ----------------------------------------------- |
| Nama Produk     | Progshol                                        |
| Versi Dokumen   | 3.1                                             |
| Status          | Aktif — Modul 1–7 SELESAI                       |
| Jenis Aplikasi  | Web-Based Annual Work Program Management System |
| Target Pengguna | Satu organisasi                                 |
| Bahasa Utama    | Bahasa Indonesia                                |
| Arsitektur      | Modern Full-Stack Web Application               |
| Backend         | Golang + Gin + GORM                             |
| Frontend        | React + TypeScript + TanStack Start             |
| Database        | PostgreSQL                                      |
| Hosting         | Vercel                                          |
| Repository      | GitHub Monorepo                                 |

---

# 1. Ringkasan Produk

## 1.1 Deskripsi Produk

Progshol merupakan aplikasi berbasis web untuk mengelola seluruh program amal solih tahunan organisasi secara terpusat dan terstruktur.

Aplikasi mencakup seluruh siklus pengelolaan program amal solih, mulai dari perencanaan dan pengajuan program oleh masing-masing divisi, persetujuan oleh tim Keimaman, pemeriksaan kelayakan anggaran oleh Divisi Keuangan, monitoring pelaksanaan, pencatatan realisasi pengeluaran, hingga evaluasi program.

Progshol dirancang untuk meningkatkan transparansi, akuntabilitas, efisiensi administrasi, serta kemudahan pemantauan program amal solih dan anggaran organisasi.

## 1.2 Latar Belakang

Pengelolaan program amal solih secara manual menggunakan dokumen, spreadsheet, atau media komunikasi terpisah memiliki beberapa permasalahan:

- Data program amal solih tersebar di berbagai dokumen.
- Proses pengajuan dan persetujuan sulit dipantau secara terpusat.
- Riwayat perubahan program dan anggaran tidak terdokumentasi secara konsisten.
- Pemantauan pelaksanaan program belum terstruktur.
- Pencatatan realisasi anggaran dan sisa dana membutuhkan proses manual.
- Evaluasi program tidak tersimpan dalam format yang konsisten.
- Penyusunan laporan tahunan membutuhkan waktu dan proses rekapitulasi berulang.

Progshol hadir sebagai solusi terintegrasi yang menggunakan basis data relasional untuk memastikan konsistensi data, keterlacakan aktivitas, dan kemudahan pengelolaan program amal solih.

## 1.3 Tujuan Produk

1. Memusatkan seluruh data program amal solih tahunan organisasi.
2. Mempermudah setiap divisi dalam menyusun, mengajukan, dan mengelola program amal solih.
3. Memfasilitasi persetujuan program dan revisi anggaran oleh tim Keimaman.
4. Memfasilitasi pemeriksaan kelayakan anggaran dan pencatatan realisasi oleh Divisi Keuangan.
5. Memantau perkembangan pelaksanaan program secara terukur.
6. Mendokumentasikan hasil evaluasi program sebagai referensi perencanaan tahun berikutnya.
7. Menyediakan laporan program amal solih, anggaran, dan evaluasi yang dapat difilter dan diekspor.
8. Meningkatkan transparansi dan akuntabilitas melalui pencatatan audit log.
9. Menyediakan sistem yang aman, responsif, mudah dipelihara, dan dapat dikembangkan secara berkelanjutan.

## 1.4 Ruang Lingkup Produk

Progshol mencakup:

- Manajemen akun, role, dan divisi.
- Manajemen periode tahun amal solih.
- Dashboard berdasarkan role dan permission.
- Manajemen program amal solih.
- Pengajuan dan persetujuan program.
- Manajemen anggaran dan revisi anggaran.
- Pemeriksaan anggaran oleh Keuangan.
- Pencatatan realisasi pengeluaran.
- Monitoring pelaksanaan program.
- Evaluasi program.
- Laporan dan analitik.
- Audit log.
- Pengarsipan program amal solih tahunan.

## 1.5 Batasan Produk

Progshol memiliki batasan berikut:

- Digunakan oleh satu organisasi (single-tenant).
- Setiap pengguna memiliki akun individual.
- Hak akses menggunakan Role-Based Access Control (RBAC) dan pembatasan berdasarkan divisi.
- Tidak menyediakan sistem akuntansi lengkap atau general ledger.
- Tidak menyediakan manajemen tugas harian kompleks seperti project management tools.
- Tidak menyediakan workflow persetujuan bertingkat untuk evaluasi program.
- Tidak menyediakan sistem pembayaran online.
- Tidak menyediakan sistem notifikasi eksternal kompleks sebagai kebutuhan MVP.
- Menggunakan arsitektur web modern dengan infrastruktur managed cloud untuk meminimalkan beban operasional.

---

# 2. Struktur Organisasi

Progshol mengakomodasi lima divisi utama.

| Divisi             | Tanggung Jawab                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Keimaman           | Mengawasi seluruh program amal solih serta memberikan persetujuan program dan revisi anggaran.                    |
| Keuangan           | Memeriksa kelayakan anggaran, memberikan rekomendasi, mencatat realisasi pengeluaran, dan memantau sisa anggaran. |
| Penerobos          | Mengelola program pengajian dan kegiatan keagamaan.                                                               |
| Pengurus Muda-mudi | Mengelola program dan kegiatan kepemudaan.                                                                        |
| PPG                | Mengelola program caberawit serta kegiatan anak-anak sesuai lingkup PPG.                                          |

Setiap program wajib memiliki satu divisi penanggung jawab utama.

Program dapat memiliki beberapa divisi pendukung tanpa mengubah kepemilikan utama program.

Divisi pendukung hanya dicatat sebagai pihak yang terlibat dalam pelaksanaan program dan tidak otomatis memperoleh kewenangan administratif atas program tersebut.

---

# 3. Pengguna dan Hak Akses

## 3.1 Jenis Pengguna

### 3.1.1 Admin

Admin bertanggung jawab atas administrasi dan konfigurasi sistem.

Hak akses:

- Mengelola akun pengguna.
- Mengatur role dan permission.
- Mengelola divisi.
- Mengelola tahun amal solih.
- Mengatur konfigurasi sistem.
- Melihat seluruh program amal solih.
- Melihat seluruh anggaran dan laporan.
- Melihat audit log / Audit Trail (akses khusus role `admin`).
- Mengelola pengarsipan program.

Admin tidak otomatis memiliki kewenangan menyetujui program atau revisi anggaran.

Jika Admin juga merupakan anggota tim Keimaman, kewenangan persetujuan diberikan melalui permission tambahan yang terpisah.

### 3.1.2 Keimaman

Keimaman bertanggung jawab atas pengawasan program dan persetujuan administratif.

Hak akses:

- Melihat seluruh program amal solih.
- Membuat dan mengajukan program amal solih Keimaman sendiri.
- Menyetujui program amal solih.
- Menolak program amal solih.
- Meminta revisi program.
- Menyetujui atau menolak revisi anggaran.
- Melihat monitoring pelaksanaan program.
- Melihat evaluasi program.
- Melihat laporan program amal solih dan anggaran.

Keimaman tidak diperbolehkan menyetujui pengajuan program atau revisi anggaran miliknya sendiri.

Keimaman tidak memiliki akses ke Audit Trail (`GET /api/v1/audit-logs`, halaman `/audit-logs`, menu sidebar Audit Trail, maupun widget aktivitas terbaru); fitur Audit Trail bersifat **khusus role `admin`**.

### 3.1.3 Keuangan

Keuangan bertanggung jawab atas pemeriksaan kelayakan anggaran dan pengelolaan realisasi pengeluaran.

Hak akses:

- Melihat program yang telah disetujui.
- Melihat rincian anggaran program.
- Memeriksa kelayakan anggaran.
- Memberikan catatan atau rekomendasi anggaran.
- Mencatat realisasi pengeluaran.
- Melihat total anggaran.
- Melihat total realisasi.
- Melihat sisa anggaran.
- Melihat laporan keuangan program.

Keuangan tidak memiliki kewenangan untuk menyetujui atau menolak program amal solih.

### 3.1.4 User Divisi

User Divisi meliputi Penerobos, Pengurus Muda-mudi, dan PPG.

Hak akses:

- Membuat program amal solih divisinya.
- Menyimpan program sebagai draft.
- Mengajukan program amal solih.
- Memperbaiki program yang diminta revisi.
- Melihat status pengajuan.
- Melihat rincian anggaran program divisinya.
- Mengajukan revisi anggaran.
- Memperbarui progres pelaksanaan.
- Mencatat perkembangan dan kendala.
- Mengunggah dokumentasi program.
- Mengisi evaluasi program.
- Melihat laporan program divisinya.

User Divisi tidak dapat mengakses atau mengubah program milik divisi lain kecuali diberikan permission khusus.

## 3.2 Matriks Hak Akses

| Fitur                         | Admin             | Keimaman          | Keuangan          | User Divisi     |
| ----------------------------- | ----------------- | ----------------- | ----------------- | --------------- |
| Manajemen pengguna dan sistem | Ya                | Tidak             | Tidak             | Tidak           |
| Melihat seluruh program       | Ya                | Ya                | Sesuai kebutuhan  | Tidak           |
| Membuat program               | Ya                | Ya                | Tidak             | Ya              |
| Mengajukan program            | Sesuai permission | Ya                | Tidak             | Ya              |
| Menyetujui program            | Sesuai permission | Ya                | Tidak             | Tidak           |
| Meminta revisi program        | Sesuai permission | Ya                | Tidak             | Tidak           |
| Menolak program               | Sesuai permission | Ya                | Tidak             | Tidak           |
| Memeriksa anggaran            | Sesuai permission | Ya                | Ya                | Program sendiri |
| Mencatat realisasi            | Sesuai permission | Tidak             | Ya                | Tidak           |
| Mengubah progres              | Sesuai permission | Monitoring        | Tidak             | Program sendiri |
| Mengisi evaluasi              | Sesuai permission | Monitoring        | Tidak             | Program sendiri |
| Melihat audit log (Audit Trail) | Ya (Khusus Admin) | Tidak             | Tidak             | Tidak           |

## 3.3 Ketentuan Otorisasi

Seluruh pembatasan hak akses wajib diterapkan di backend Golang.

Ketentuan:

- Role dari frontend tidak boleh dipercaya sebagai sumber otorisasi.
- Permission harus diverifikasi dari identitas pengguna yang terautentikasi.
- Akses terhadap program harus memvalidasi kepemilikan divisi atau permission khusus.
- Hak akses pada UI hanya berfungsi sebagai penyaringan tampilan.
- Backend tetap wajib memvalidasi seluruh permintaan.
- Setiap perubahan permission harus tercatat dalam audit log.

---

# 4. Modul Utama Aplikasi

## Status Implementasi Modul Saat Ini (Modul 1–7)

| Modul   | Cakupan Implementasi                                                   | Endpoint API Utama                                                                                                                | Halaman UI                               | Status      |
| ------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------- |
| Modul 1 | Fondasi, Autentikasi & Master Data Admin (Users, Divisions, Work Years) | `/api/v1/auth/*`, `/api/v1/admin/*`                                                                                               | `/login`, `/admin`                       | **SELESAI** |
| Modul 2 | Manajemen Program Amal Solih & Rincian Anggaran                        | `/api/v1/programs/*`                                                                                                              | `/programs`, `/programs/$id`             | **SELESAI** |
| Modul 3 | Persetujuan Keimaman & Pemeriksaan Anggaran Keuangan                   | `/api/v1/approvals/*`, `/api/v1/programs/:id/approvals`, `/api/v1/finance/reviews/*`, `/api/v1/programs/:id/budget-reviews`       | `/approvals`, `/finance/reviews`         | **SELESAI** |
| Modul 4 | Revisi Anggaran (JSONB Snapshot, Review Keuangan, Approval Keimaman)   | `/api/v1/budget-revisions/*`, `/api/v1/programs/:id/budget-revisions`                                                             | `/budget-revisions`                      | **SELESAI** |
| Modul 5 | Realisasi & Transaksi Pengeluaran Keuangan                             | `/api/v1/finance/realizations/*`, `/api/v1/finance/transactions/*`, `/api/v1/programs/:id/budget-summary`, `/api/v1/programs/:id/budget-transactions` | `/finance/transactions`                  | **SELESAI** |
| Modul 6 | Monitoring Progres & Evaluasi Akhir Program                            | `/api/v1/monitoring/*`, `/api/v1/programs/:id/progress`, `/api/v1/programs/:id/evaluation`                                        | `/monitoring`                            | **SELESAI** |
| Modul 7 | Dashboard Eksekutif & Audit Trail (Audit Trail khusus `admin`)         | `/api/v1/dashboard/executive`, `/api/v1/audit-logs`                                                                               | `/`, `/audit-logs`                       | **SELESAI** |

### Pemetaan Sub-Modul Produk

| Modul                | Endpoint API Utama                                   | Halaman UI                  | Status      |
| -------------------- | ---------------------------------------------------- | --------------------------- | ----------- |
| Authentication       | `/api/v1/auth/*`                                     | Login (`/login`)            | **SELESAI** |
| User Management      | `/api/v1/admin/users/*`                              | Admin (`/admin`)            | **SELESAI** |
| Division Management  | `/api/v1/admin/divisions/*`                          | Admin (`/admin`)            | **SELESAI** |
| Work Year Management | `/api/v1/admin/work-years/*`                         | Admin (`/admin`)            | **SELESAI** |
| Dashboard            | `/api/v1/dashboard/executive`                        | Dashboard Eksekutif (`/`)   | **SELESAI** |
| Program Management   | `/api/v1/programs/*`                                 | Programs (`/programs`)      | **SELESAI** |
| Program Approval     | `/api/v1/approvals/*`, `/api/v1/programs/:id/approvals` | Approvals (`/approvals`) | **SELESAI** |
| Budget Management    | `/api/v1/programs/*` (rincian & ringkasan anggaran)  | Programs (`/programs/$id`)  | **SELESAI** |
| Budget Revision      | `/api/v1/budget-revisions/*`                         | Budget Revisions (`/budget-revisions`) | **SELESAI** |
| Finance Review       | `/api/v1/finance/reviews/*`                          | Finance Reviews (`/finance/reviews`)   | **SELESAI** |
| Finance Transactions | `/api/v1/finance/transactions/*`, `/api/v1/finance/realizations/*` | Finance Realization (`/finance/transactions`) | **SELESAI** |
| Program Monitoring   | `/api/v1/monitoring/*`, `/api/v1/programs/:id/progress`   | Monitoring (`/monitoring`) | **SELESAI** |
| Program Evaluation   | `/api/v1/monitoring/evaluations`, `/api/v1/programs/:id/evaluation` | Monitoring & Evaluasi (`/monitoring`) | **SELESAI** |
| Reports              | `/api/v1/reports/*`                                  | Reports (Ekspor Excel/PDF)  | Belum Dimulai |
| Audit Log (Khusus Admin) | `/api/v1/audit-logs`                             | Audit Trail (`/audit-logs`) | **SELESAI** |

Endpoint API harus menggunakan konvensi RESTful yang konsisten.

Endpoint di atas merupakan cakupan modul dan bukan daftar final seluruh operasi CRUD. Detail request, response, pagination, dan error code akan didefinisikan dalam `API_SPEC.md`.

## 4.1 Authentication & User Management

### Fitur

- Login menggunakan email atau username dan password.
- Logout.
- Ganti password.
- Pengelolaan akun pengguna.
- Aktivasi dan penonaktifan akun.
- Penetapan role.
- Penetapan divisi.
- Manajemen session.
- Validasi autentikasi untuk seluruh endpoint privat.

### Keamanan

- Password disimpan dalam bentuk hash menggunakan Argon2id atau bcrypt.
- Token autentikasi tidak disimpan dalam localStorage.
- Access token dan refresh token dikelola melalui HTTP-only, Secure, dan SameSite Cookie.
- Backend wajib memvalidasi session dan permission.
- Endpoint login memiliki rate limiting.
- Logout harus melakukan invalidasi session atau refresh token.

Implementasi token harus memiliki mekanisme expiry, refresh, revocation, dan proteksi CSRF yang sesuai.

## 4.2 Dashboard

Dashboard menampilkan informasi ringkas berdasarkan role dan permission pengguna.

### Dashboard Admin

- Total program amal solih.
- Breakdown program berdasarkan status.
- Total anggaran diajukan.
- Total anggaran disetujui.
- Total realisasi.
- Ringkasan program per divisi.
- Aktivitas terbaru (khusus role `admin`).
- Ringkasan audit log (khusus role `admin`).

### Dashboard Keimaman

- Antrean persetujuan program.
- Antrean revisi anggaran.
- Program yang sedang berjalan.
- Program terlambat atau bermasalah.
- Perbandingan anggaran dan realisasi.
- Ringkasan evaluasi program.
- Program yang belum selesai.

### Dashboard Keuangan

- Total anggaran diajukan.
- Total anggaran disetujui.
- Total realisasi.
- Total sisa anggaran.
- Serapan anggaran per divisi.
- Serapan anggaran per program.
- Program yang menunggu pemeriksaan anggaran.
- Daftar transaksi realisasi terbaru.

### Dashboard User Divisi

- Program amal solih divisi berdasarkan status.
- Program yang sedang berjalan.
- Program yang menunggu persetujuan.
- Program yang diminta revisi.
- Jadwal program mendatang.
- Ringkasan anggaran divisi.
- Ringkasan progres pelaksanaan.
- Program yang belum dievaluasi.

Dashboard harus menampilkan data berdasarkan tahun amal solih aktif dan menyediakan pemilihan tahun amal solih jika diperlukan.

## 4.3 Program Management

### Data Program

Setiap program memiliki data berikut:

- `id`
- `program_code`
- `nama_program`
- `deskripsi`
- `tujuan`
- `work_year_id`
- `division_id`
- `supporting_divisions`
- `tanggal_mulai`
- `tanggal_selesai`
- `pic_user_id`
- `members`
- `sasaran`
- `output`
- `anggaran`
- `status`
- `progres`
- `lampiran`
- `created_at`
- `updated_at`
- `created_by`
- `updated_by`

### Fitur

- Membuat program.
- Menyimpan draft.
- Mengajukan program.
- Mengedit program sesuai status dan permission.
- Melihat detail program.
- Melihat riwayat perubahan.
- Mengelola PIC dan anggota.
- Mengelola divisi pendukung.
- Mengelola lampiran.
- Melakukan filter berdasarkan divisi, tahun amal solih, status, dan pencarian teks.
- Mengarsipkan program.

Program berstatus Diajukan tidak dapat diedit secara langsung.

Program hanya dapat diperbaiki melalui mekanisme permintaan revisi atau workflow perubahan yang telah ditentukan.

## 4.4 Program Approval

Persetujuan program dilakukan oleh tim Keimaman.

### Status Siklus Program

`Draft → Diajukan → Revisi / Ditolak / Disetujui → Berlangsung → Selesai`

Ketentuan:

- Program Draft dapat diedit oleh pemiliknya.
- Program Diajukan menunggu keputusan Keimaman.
- Program Revisi dapat diperbaiki dan diajukan kembali.
- Program Ditolak tidak dapat langsung dilaksanakan.
- Program Disetujui dapat masuk ke tahap pemeriksaan anggaran.
- Program Berlangsung dapat diperbarui progresnya.
- Program Selesai menjadi dasar pengisian evaluasi.

Setiap keputusan persetujuan menyimpan:

- ID program.
- ID pengambil keputusan.
- Jenis keputusan.
- Catatan keputusan.
- Timestamp.
- Status sebelum keputusan.
- Status setelah keputusan.

Self-approval prevention wajib diterapkan pada service layer Golang dan database transaction bila diperlukan.

## 4.5 Budget Management & Finance

### Rincian Anggaran

Anggaran program terdiri dari komponen kebutuhan.

Setiap komponen memiliki:

- `id`
- `program_id`
- `nama_kebutuhan`
- `deskripsi`
- `kuantitas`
- `satuan`
- `harga_satuan`
- `total_komponen`

Perhitungan:

`total_komponen = kuantitas × harga_satuan`

`total_anggaran = SUM(total_komponen)`

Seluruh perhitungan dilakukan di backend.

Nominal uang menggunakan BIGINT untuk Rupiah bulat atau NUMERIC dengan presisi yang sesuai.

Penggunaan floating point untuk perhitungan nominal anggaran tidak diperbolehkan.

### Pemeriksaan Keuangan

Pemeriksaan anggaran dilakukan setelah program disetujui oleh Keimaman.

Keuangan dapat:

- Memeriksa rincian kebutuhan.
- Memeriksa kewajaran nominal.
- Memberikan catatan.
- Memberikan rekomendasi kelayakan.
- Menandai pemeriksaan sebagai selesai.

Pemeriksaan Keuangan tidak mengubah status persetujuan program.

### Realisasi Anggaran

Keuangan mencatat transaksi pengeluaran per komponen.

Data transaksi:

- `id`
- `program_id`
- `budget_component_id`
- `tanggal`
- `nominal`
- `deskripsi`
- `bukti_lampiran_url`
- `created_by`
- `created_at`

Perhitungan:

`total_realisasi = SUM(transaksi_pengeluaran)`

`sisa_anggaran = total_anggaran_aktif - total_realisasi`

Setiap pencatatan realisasi harus divalidasi terhadap anggaran aktif dan dilakukan melalui transaksi database.

## 4.6 Budget Revision

Revisi anggaran dapat diajukan oleh divisi penanggung jawab program.

### Data Revisi

- Program terkait.
- Anggaran sebelumnya.
- Rincian anggaran baru.
- Alasan revisi.
- Pengaju revisi.
- Status revisi.
- Catatan persetujuan.
- Riwayat keputusan.

### Alur Revisi

`Pengajuan Revisi → Persetujuan / Penolakan Keimaman → Pemeriksaan Keuangan → Anggaran Baru Aktif`

Ketentuan:

- Revisi wajib menyertakan alasan.
- Revisi wajib menyertakan rincian anggaran baru.
- Revisi harus mendapatkan persetujuan Keimaman.
- Revisi yang disetujui harus diperiksa kembali oleh Keuangan.
- Anggaran lama tetap aktif selama revisi belum disetujui.
- Jika revisi ditolak, anggaran lama tetap berlaku.
- Jika revisi disetujui, anggaran baru menjadi anggaran aktif.
- Anggaran lama tetap tersimpan sebagai histori.
- Realisasi sebelumnya tidak boleh hilang atau diubah secara diam-diam.

## 4.7 Program Monitoring

Monitoring digunakan untuk memantau perkembangan pelaksanaan program.

Data monitoring:

- `program_id`
- `status_pelaksanaan`
- `progress_percent`
- `tanggal_pembaruan`
- `catatan_perkembangan`
- `kendala`
- `dokumentasi`
- `updated_by`

Ketentuan:

- Progres berada dalam rentang 0–100%.
- Progres diperbarui oleh divisi penanggung jawab.
- Keimaman dapat melihat seluruh monitoring.
- Setiap pembaruan progres tercatat dalam riwayat.
- Dokumentasi kegiatan dapat diunggah melalui file storage.
- Monitoring tidak dapat dilakukan terhadap program yang belum disetujui.

## 4.8 Program Evaluation

Evaluasi dilakukan setelah program berstatus Selesai.

### Data Evaluasi

- `program_id`
- `hasil_pelaksanaan`
- `target_tercapai`
- `kendala`
- `saran_perbaikan`
- `total_realisasi_anggaran`
- `dokumentasi`
- `status_evaluasi`
- `created_by`
- `created_at`
- `updated_at`

### Status Evaluasi

- Belum Dievaluasi.
- Dalam Proses.
- Selesai Dievaluasi.

### Ketentuan

- Evaluasi wajib diisi setelah program selesai.
- Evaluasi diisi oleh divisi penanggung jawab.
- Keimaman dapat melihat evaluasi seluruh program.
- Keuangan dapat melihat evaluasi yang berkaitan dengan realisasi anggaran.
- Total realisasi anggaran diambil dari data transaksi, bukan input manual.
- Evaluasi tidak memiliki workflow persetujuan berlapis.
- Perubahan evaluasi harus tercatat dalam audit log.

## 4.9 Reports & Analytics

Sistem menyediakan laporan terpusat berdasarkan:

- Tahun amal solih.
- Divisi.
- Status program.
- Program tertentu.
- Rentang tanggal.
- Status evaluasi.

### Jenis Laporan

1. Laporan Program amal solih.
2. Laporan Anggaran.
3. Laporan Realisasi Pengeluaran.
4. Laporan Evaluasi Program.
5. Laporan Ringkasan Tahunan.

### Format Ekspor

- Excel `.xlsx`
- PDF `.pdf`

Ekspor laporan dilakukan oleh backend Golang.

Laporan harus menggunakan data yang sesuai dengan permission pengguna.

## 4.10 Audit Log

Audit log mencatat aktivitas penting dalam aplikasi.

### Aktivitas yang Dicatat

- Login dan logout.
- Pembuatan program.
- Perubahan program.
- Pengajuan program.
- Persetujuan program.
- Penolakan program.
- Permintaan revisi.
- Pengajuan revisi anggaran.
- Persetujuan dan penolakan revisi.
- Pemeriksaan anggaran.
- Pencatatan realisasi.
- Perubahan progres.
- Pengisian evaluasi.
- Pengarsipan program.
- Perubahan akun.
- Perubahan role dan permission.
- Perubahan konfigurasi penting.

### Metadata Audit

- `id`
- `actor_user_id`
- `action`
- `entity_type`
- `entity_id`
- `before_data`
- `after_data`
- `ip_address`
- `user_agent`
- `created_at`

`before_data` dan `after_data` menggunakan JSONB.

Audit log bersifat append-only dan tidak dapat diubah atau dihapus melalui aplikasi.

### Hak Akses Audit Trail

- Akses Audit Trail (`GET /api/v1/audit-logs`, halaman `/audit-logs`, menu sidebar Audit Trail, serta widget aktivitas terbaru di dashboard) bersifat **KHUSUS role `admin`**.
- Role `keimaman`, `keuangan`, dan `divisi` tidak memiliki akses ke endpoint maupun tampilan Audit Trail (ditegakkan melalui middleware `RequireRoles("admin")` di backend dan guard tampilan di frontend).

---

# 5. Alur Bisnis Utama

## 5.1 Pengajuan dan Pelaksanaan Program

1. User Divisi membuat program amal solih.
2. User mengisi informasi program dan rincian anggaran.
3. Program disimpan sebagai Draft.
4. User mengajukan program.
5. Keimaman melakukan pemeriksaan dan memberikan keputusan.
6. Jika diminta revisi, User Divisi memperbaiki program dan mengajukan kembali.
7. Jika ditolak, program tidak dapat dilaksanakan.
8. Jika disetujui, program masuk ke tahap pemeriksaan anggaran.
9. Keuangan memeriksa kelayakan anggaran.
10. Program dapat dilaksanakan sesuai ketentuan sistem.
11. Divisi memperbarui progres dan dokumentasi.
12. Keuangan mencatat realisasi pengeluaran.
13. Divisi menyelesaikan program.
14. Divisi mengisi evaluasi.
15. Program masuk ke arsip dan laporan tahun amal solih.

## 5.2 Revisi Anggaran

1. Divisi mengajukan revisi anggaran.
2. Divisi mencantumkan alasan dan rincian anggaran baru.
3. Keimaman memeriksa revisi.
4. Keimaman menyetujui atau menolak revisi.
5. Jika ditolak, anggaran lama tetap berlaku.
6. Jika disetujui, anggaran baru menjadi anggaran aktif.
7. Keuangan melakukan pemeriksaan ulang.
8. Seluruh perubahan tersimpan dalam histori.

## 5.3 Evaluasi Program

1. Program berubah menjadi Selesai.
2. Divisi melengkapi formulir evaluasi.
3. Data realisasi anggaran ditampilkan otomatis.
4. Divisi menyelesaikan evaluasi.
5. Keimaman dan Keuangan dapat melihat hasil evaluasi sesuai permission.
6. Evaluasi tersimpan sebagai referensi tahun amal solih berikutnya.

---

# 6. Aturan Bisnis (Business Rules)

| ID    | Aturan                                                                     |
| ----- | -------------------------------------------------------------------------- |
| BR-01 | Setiap program wajib memiliki satu divisi penanggung jawab utama.          |
| BR-02 | Divisi pendukung dapat dicatat tanpa menjadi pemilik program.              |
| BR-03 | Setiap program wajib memiliki satu PIC utama.                              |
| BR-04 | Setiap program dapat memiliki beberapa anggota pelaksana.                  |
| BR-05 | Program wajib melalui persetujuan Keimaman sebelum dilaksanakan.           |
| BR-06 | Pengaju program dari Keimaman tidak boleh menyetujui pengajuannya sendiri. |
| BR-07 | Keuangan tidak memiliki kewenangan menyetujui atau menolak program.        |
| BR-08 | Keuangan melakukan pemeriksaan anggaran setelah persetujuan Keimaman.      |
| BR-09 | Setiap program wajib memiliki rincian anggaran per kebutuhan.              |
| BR-10 | Total anggaran dihitung otomatis dari seluruh komponen.                    |
| BR-11 | Revisi anggaran wajib mendapatkan persetujuan Keimaman.                    |
| BR-12 | Anggaran lama tetap berlaku selama revisi belum disetujui.                 |
| BR-13 | Seluruh perubahan anggaran harus memiliki riwayat.                         |
| BR-14 | Realisasi pengeluaran dicatat oleh Keuangan.                               |
| BR-15 | Progres program diperbarui oleh divisi penanggung jawab.                   |
| BR-16 | Evaluasi wajib diisi setelah program selesai.                              |
| BR-17 | Keimaman dapat melihat seluruh program dan evaluasinya.                    |
| BR-18 | Setiap aktivitas penting dicatat dalam audit log.                          |
| BR-19 | Hak akses wajib divalidasi di backend.                                     |
| BR-20 | Setiap program terkait dengan satu tahun amal solih.                       |

Seluruh Business Rules wajib diterapkan pada backend Golang, diuji melalui unit/integration test, dan didukung oleh validasi database jika memungkinkan.

---

# 7. Periode Tahun amal solih

Progshol menggunakan periode tahun amal solih berdasarkan tahun kalender, yaitu Januari hingga Desember.

### Fitur

- Admin dapat membuat tahun amal solih baru.
- Admin dapat menetapkan tahun amal solih aktif.
- Admin dapat melihat arsip tahun amal solih sebelumnya.
- Pengguna dapat memfilter program berdasarkan tahun amal solih.
- Laporan dapat dibuat berdasarkan tahun amal solih tertentu.

### Ketentuan

- Setiap program wajib terhubung dengan satu tahun amal solih.
- Program tahun amal solih sebelumnya tetap tersimpan.
- Tahun amal solih yang telah diarsipkan bersifat read-only secara default.
- Perubahan data historis hanya dapat dilakukan oleh pengguna dengan permission khusus.
- Pergantian tahun amal solih aktif tidak boleh menghapus atau mengubah data tahun sebelumnya.

---

# 8. Struktur Navigasi Aplikasi

Navigasi harus dirender secara dinamis berdasarkan role dan permission pengguna.

## Admin

- Dashboard
- Program amal solih
- Anggaran
- Laporan
- Panel Admin
  - Pengguna
  - Divisi
  - Tahun amal solih
  - Audit Log
  - Pengaturan

## Keimaman

- Dashboard
- Seluruh Program
- Persetujuan Program
- Revisi Anggaran
- Monitoring
- Evaluasi
- Laporan

## Keuangan

- Dashboard
- Anggaran Program
- Pemeriksaan Anggaran
- Realisasi Pengeluaran
- Laporan Keuangan

## User Divisi

- Dashboard
- Program amal solih Saya
- Pengajuan Program
- Monitoring Program
- Evaluasi Program

Navigasi harus responsif pada desktop, tablet, dan perangkat mobile.

Menu yang tidak diizinkan tidak boleh ditampilkan kepada pengguna, tetapi perlindungan akses tetap wajib diterapkan pada backend.

---

# 9. Arsitektur Teknologi

## 9.1 Stack Teknologi

| Lapisan            | Teknologi                           | Catatan Implementasi                                                      |
| ------------------ | ----------------------------------- | ------------------------------------------------------------------------- |
| Frontend Framework | React + TypeScript + TanStack Start | SSR, type-safe routing, dan modern full-stack React framework.            |
| Routing            | TanStack Router                     | File-based routing dan route validation.                                  |
| Data Fetching      | TanStack Query                      | Pengelolaan server state, caching, dan invalidation.                      |
| Styling            | Tailwind CSS                        | Utility-first styling dan responsive layout.                              |
| UI Components      | Aceternity UI                       | Komponen modern, interaktif, dan animasi yang digunakan secara selektif.  |
| Backend API        | Golang + Gin                        | REST API dengan struktur modular.                                         |
| ORM                | GORM                                | Operasi database terstruktur.                                             |
| PostgreSQL Driver  | pgx                                 | Driver PostgreSQL untuk kebutuhan koneksi dan operasi database.           |
| Validation         | go-playground/validator             | Validasi request dan business input.                                      |
| Migration          | golang-migrate                      | Pengelolaan schema database secara versioned.                             |
| Database           | PostgreSQL                          | Managed PostgreSQL dengan foreign keys, transactions, indexes, dan JSONB. |
| File Storage       | Vercel Blob / Cloudflare R2         | Penyimpanan lampiran dan dokumentasi dengan kontrol akses.                |
| Hosting Frontend   | Vercel                              | Hosting frontend dan CI/CD integration.                                   |
| Backend Hosting    | Runtime kompatibel Golang           | Deployment API terpisah dengan koneksi aman ke PostgreSQL.                |
| Package Manager    | Bun                                 | Dependency management dan tooling frontend.                               |
| Linter & Formatter | Biome                               | Formatting, linting, dan konsistensi TypeScript.                          |
| Frontend Testing   | Vitest                              | Unit test dan component test.                                             |
| E2E Testing        | Playwright                          | Pengujian workflow dan RBAC lintas halaman.                               |
| Backend Testing    | Go testing + testify                | Unit test, integration test, dan service testing.                         |
| Version Control    | Git + GitHub                        | Version control dan kolaborasi.                                           |
| CI/CD              | GitHub Actions                      | Otomatisasi lint, test, dan quality checks.                               |

**Catatan arsitektur:** TanStack Start dan backend Golang merupakan dua aplikasi terpisah. Deployment API tidak boleh diasumsikan otomatis berjalan sebagai Vercel Serverless Function hanya karena frontend di-host di Vercel. Strategi deployment backend harus disesuaikan dengan runtime yang benar-benar mendukung Golang.

## 9.2 Struktur Project (Monorepo)

```text
progshol/
├── .github/
│   └── workflows/
│       └── ci.yml
│
├── apps/
│   ├── web/
│   │   ├── app/
│   │   │   ├── routes/
│   │   │   ├── components/
│   │   │   │   ├── ui/
│   │   │   │   └── features/
│   │   │   ├── hooks/
│   │   │   └── lib/
│   │   ├── tests/
│   │   │   ├── unit/
│   │   │   └── e2e/
│   │   ├── biome.json
│   │   ├── playwright.config.ts
│   │   ├── vitest.config.ts
│   │   └── package.json
│   │
│   └── api/
│       ├── cmd/
│       │   └── server/
│       │       └── main.go
│       │
│       ├── internal/
│       │   ├── config/
│       │   ├── database/
│       │   │   └── migrations/
│       │   ├── middleware/
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── users/
│       │   │   ├── divisions/
│       │   │   ├── workyears/
│       │   │   ├── dashboard/
│       │   │   ├── programs/
│       │   │   ├── approvals/
│       │   │   ├── budgets/
│       │   │   ├── finance/
│       │   │   ├── monitoring/
│       │   │   ├── evaluations/
│       │   │   ├── reports/
│       │   │   └── audit/
│       │   └── pkg/
│       │       ├── response/
│       │       ├── validator/
│       │       ├── storage/
│       │       └── exporter/
│       │
│       ├── go.mod
│       └── go.sum
│
├── docs/
│   ├── PRD.md
│   ├── API_SPEC.md
│   ├── DATABASE_SCHEMA.md
│   ├── ARCHITECTURE.md
│   └── DEPLOYMENT.md
│
├── package.json
├── bun.lock
├── vercel.json
└── README.md
```

Struktur folder dapat berkembang mengikuti kebutuhan implementasi, tetapi pemisahan frontend, backend, dokumentasi, dan modul bisnis harus dipertahankan.

## 9.3 Arsitektur Backend

Backend Golang menggunakan pendekatan layered architecture.

```text
HTTP Request
    ↓
Gin Router
    ↓
Middleware
    ↓
Handler
    ↓
Service
    ↓
Repository
    ↓
PostgreSQL
```

### Handler

Bertanggung jawab untuk:

- Menerima HTTP request.
- Memvalidasi format request.
- Memanggil service.
- Mengubah hasil service menjadi HTTP response.

Handler tidak boleh mengandung business logic kompleks.

### Service

Bertanggung jawab untuk:

- Menjalankan business logic.
- Memvalidasi business rules.
- Mengelola workflow program.
- Mengelola approval.
- Mengelola transaksi anggaran.
- Menegakkan self-approval prevention.
- Mengatur interaksi antar-repository.

### Repository

Bertanggung jawab untuk:

- Operasi database.
- Query dan persistence.
- Pengelolaan relasi.
- Mendukung transaksi database.

### Middleware

Mencakup:

- Authentication.
- RBAC.
- Permission validation.
- Ownership validation.
- CORS.
- Rate limiting.
- Request ID.
- Logging.
- Security headers.

## 9.4 Keamanan dan Reliabilitas

### Authorization

Setiap endpoint wajib dilindungi oleh authentication dan authorization sesuai role, permission, serta kepemilikan divisi.

### Database Transactions

Operasi kritikal harus menggunakan transaksi PostgreSQL.

Contoh:

- Pengajuan program dan audit log.
- Persetujuan program dan pencatatan keputusan.
- Persetujuan revisi anggaran dan aktivasi anggaran baru.
- Pencatatan realisasi dan pembaruan saldo.
- Perubahan role dan permission.

### Web Security

- Validasi input.
- Parameterized query.
- Proteksi SQL Injection.
- Proteksi CSRF.
- Rate limiting.
- Security headers.
- Pembatasan ukuran file.
- Validasi MIME type.
- Validasi otorisasi file.
- Pengelolaan secret melalui environment variables.
- Tidak menyimpan token sensitif di localStorage.
- Tidak mengekspos credential atau secret ke frontend.

### Environment Separation

Environment harus dipisahkan menjadi:

- Development.
- Preview / Staging.
- Production.

Setiap environment memiliki konfigurasi dan database tersendiri.

Variabel sensitif dikelola melalui environment variables atau secret management.

Contoh:

- `DATABASE_URL`
- `JWT_SECRET`
- `STORAGE_KEY`
- `APP_ENV`

Data development tidak boleh otomatis digunakan sebagai data production.

---

# 10. Rancangan Database Relasional (PostgreSQL)

Database dirancang menggunakan relasi yang konsisten dengan foreign keys, NOT NULL, CHECK constraints, indexes, dan transaksi ACID.

## 10.1 Entitas Inti

| Kelompok     | Tabel                        | Fungsi                                        |
| ------------ | ---------------------------- | --------------------------------------------- |
| Identity     | users                        | Data pengguna.                                |
| RBAC         | roles                        | Role pengguna.                                |
| RBAC         | permissions                  | Daftar permission.                            |
| RBAC         | role_permissions             | Relasi role dan permission.                   |
| Master Data  | divisions                    | Data divisi.                                  |
| Master Data  | work_years                   | Periode tahun amal solih.                     |
| Program Core | programs                     | Data utama program amal solih.                |
| Program Core | program_supporting_divisions | Divisi pendukung program.                     |
| Program Core | program_members              | Anggota pelaksana program.                    |
| Program Core | program_attachments          | Lampiran program.                             |
| Approval     | program_approvals            | Riwayat keputusan program.                    |
| Budget       | program_budgets              | Anggaran aktif dan struktur anggaran program. |
| Budget       | budget_revisions             | Riwayat pengajuan revisi anggaran.            |
| Budget       | budget_revision_approvals    | Keputusan revisi anggaran.                    |
| Finance      | budget_reviews               | Pemeriksaan kelayakan anggaran.               |
| Finance      | budget_transactions          | Transaksi realisasi pengeluaran.              |
| Execution    | program_progress             | Riwayat monitoring dan progres.               |
| Evaluation   | program_evaluations          | Data evaluasi program.                        |
| Audit        | audit_logs                   | Riwayat aktivitas sistem.                     |

## 10.2 Ketentuan Database

- Primary key menggunakan UUID.
- Email pengguna unik dan terindeks.
- Username unik jika digunakan.
- Foreign keys diterapkan pada seluruh relasi penting.
- Status menggunakan ENUM atau CHECK constraint sesuai kebutuhan.
- Nominal uang menggunakan BIGINT atau NUMERIC.
- `progress_percent` memiliki CHECK constraint 0–100.
- Tahun amal solih memiliki constraint untuk mencegah duplikasi tahun.
- Tahun amal solih aktif menggunakan mekanisme constraint atau transaksi yang memastikan hanya satu tahun amal solih aktif.
- Index komposit diterapkan pada query yang sering digunakan.
- Audit log menggunakan JSONB.
- Tabel historis tidak dihapus ketika status program berubah.
- Soft delete digunakan untuk entitas yang memerlukan pengarsipan atau penonaktifan.
- Database migration wajib menggunakan versioned migration.

Schema final harus mempertimbangkan relasi revisi anggaran, status aktif anggaran, histori approval, dan histori realisasi agar perubahan data tidak menghilangkan jejak sebelumnya.

---

# 11. Strategi Pengujian dan Quality Assurance

## 11.1 Static Analysis

| Tool                | Cakupan                               |
| ------------------- | ------------------------------------- |
| Biome               | Formatting dan linting TypeScript.    |
| TypeScript Compiler | Type checking frontend.               |
| golangci-lint       | Static analysis dan kualitas kode Go. |

## 11.2 Backend Unit & Integration Test

Menggunakan Go testing dan testify.

Cakupan:

- Seluruh Business Rules BR-01 hingga BR-20.
- Validasi program.
- Approval workflow.
- Self-approval prevention.
- RBAC dan permission.
- Ownership validation.
- Kalkulasi anggaran.
- Revisi anggaran.
- Pemeriksaan Keuangan.
- Realisasi pengeluaran.
- Transaksi PostgreSQL.
- Audit log.
- Error handling.

## 11.3 Frontend Unit & Component Test

Menggunakan Vitest.

Cakupan:

- Form program amal solih.
- Form anggaran.
- Form revisi anggaran.
- Form evaluasi.
- Validasi input.
- Custom hooks.
- Format mata uang.
- Format tanggal.
- Komponen dashboard.
- Conditional rendering berdasarkan permission.

## 11.4 End-to-End Test

Menggunakan Playwright.

Cakupan:

- Login lintas role.
- Pengajuan program.
- Persetujuan program.
- Permintaan revisi.
- Revisi anggaran.
- Pemeriksaan Keuangan.
- Pencatatan realisasi.
- Monitoring progres.
- Evaluasi program.
- Ekspor laporan.
- Audit log.
- Proteksi akses tidak berwenang.
- Self-approval prevention.
- Responsive UI.

---

# 12. Tahapan Pengembangan (Roadmap)

Pengembangan dilakukan secara bertahap untuk memastikan fondasi sistem stabil sebelum fitur bisnis kompleks diimplementasikan.

| Tahap    | Fokus                        | Deliverable                                                                                                                                  | Status                              |
| -------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Stage 1  | Setup Monorepo dan Tooling   | Bun, TanStack Start, React, TypeScript, Tailwind, Aceternity UI, Gin, PostgreSQL, Biome, Vitest, Playwright, Go tooling, dan GitHub Actions. | **SELESAI** (Modul 1)               |
| Stage 2  | Database Foundation          | Schema PostgreSQL, migrasi golang-migrate, constraints, indexes, dan seeder data awal.                                                       | **SELESAI** (Modul 1)               |
| Stage 3  | Backend Core & Auth          | Configuration, database connection, middleware, authentication, RBAC, CRUD Users, Divisions, Work Years, dan testing.                        | **SELESAI** (Modul 1)               |
| Stage 4  | Frontend Shell & Admin Panel | Layout responsif, login, dashboard shell, navigasi dinamis, dan halaman Admin.                                                               | **SELESAI** (Modul 1)               |
| Stage 5  | Program Management           | CRUD program, draft, pengajuan, filter, detail program, lampiran, dan penguncian status Diajukan.                                            | **SELESAI** (Modul 2)               |
| Stage 6  | Approval Workflow            | Approval Keimaman, Setuju/Revisi/Tolak, riwayat keputusan, dan self-approval prevention.                                                     | **SELESAI** (Modul 3)               |
| Stage 7  | Budget Management & Revision | Rincian anggaran, perhitungan otomatis, revisi anggaran, histori, dan aktivasi anggaran baru.                                                | **SELESAI** (Modul 2 & Modul 4)     |
| Stage 8  | Finance Review & Realization | Pemeriksaan Keuangan, pencatatan transaksi realisasi, perhitungan sisa anggaran, dan laporan keuangan dasar.                                 | **SELESAI** (Modul 3 & Modul 5)     |
| Stage 9  | Monitoring & Evaluation      | Progres program, kendala, dokumentasi, penyelesaian program, dan evaluasi.                                                                   | **SELESAI** (Modul 6)               |
| Stage 10 | Dashboard, Reports & Audit   | Dashboard eksekutif & viewer audit trail (khusus Admin) **SELESAI** (Modul 7); laporan & ekspor Excel/PDF menyusul.                          | **SEBAGIAN SELESAI** (Modul 7 Selesai) |
| Stage 11 | E2E Testing & Security       | Vitest, Go integration tests, Playwright E2E, RBAC audit, dan security checks.                                                               | Belum Dimulai                       |
| Stage 12 | Deployment & Go-Live         | Konfigurasi production, managed PostgreSQL, file storage, CI/CD, migrasi data, dan UAT organisasi.                                           | Belum Dimulai                       |

Setiap stage harus memiliki acceptance criteria tersendiri dan tidak boleh dianggap selesai hanya karena UI sudah dibuat.

---

# 13. Acceptance Criteria

Aplikasi dinyatakan siap rilis apabila seluruh kriteria berikut terpenuhi.

## 13.1 Functional Acceptance

- Seluruh modul utama berjalan sesuai PRD.
- Seluruh 20 Business Rules tervalidasi.
- Pengajuan program berjalan sesuai workflow.
- Approval dan revisi program berjalan sesuai kewenangan Keimaman.
- Pemeriksaan anggaran dilakukan oleh Keuangan.
- Revisi anggaran memiliki histori dan aktivasi yang konsisten.
- Realisasi pengeluaran tercatat dan dihitung otomatis.
- Monitoring dan evaluasi dapat dilakukan sesuai status program.
- Dashboard menampilkan data sesuai role.
- Laporan dapat difilter dan diekspor ke Excel/PDF.
- Audit log mencatat seluruh aktivitas penting.

## 13.2 Security Acceptance

- Authentication berfungsi dengan benar.
- RBAC dan permission diterapkan di backend.
- Tidak ada kebocoran data lintas divisi.
- Self-approval prevention berjalan.
- Pengguna tidak dapat mengubah data tanpa permission.
- Session dan token dikelola dengan aman.
- Secret tidak terekspos ke frontend.
- File upload memiliki validasi ukuran, MIME type, dan authorization.
- Operasi kritikal menggunakan transaksi database.

## 13.3 Technical Acceptance

- Frontend menggunakan TypeScript dan type checking.
- Backend menggunakan layered architecture.
- Database menggunakan migrasi versioned.
- Tidak ada penggunaan floating point untuk nominal uang.
- Error response API konsisten.
- Test mencakup business rules dan permission.
- GitHub Actions menjalankan seluruh quality checks.
- Build production berjalan tanpa error.

## 13.4 UI/UX Acceptance

- UI responsif pada desktop, tablet, dan mobile.
- Navigasi menyesuaikan role dan permission.
- Form input mudah digunakan dan memiliki validasi.
- Loading, empty, error, dan success state tersedia.
- Tabel dan filter dapat digunakan dengan nyaman.
- Visualisasi dashboard tidak mengganggu keterbacaan data.
- Aceternity UI digunakan secara selektif untuk menjaga performa dan konsistensi desain.

---

# 14. Indikator Keberhasilan

Progshol dianggap berhasil apabila:

1. Seluruh program amal solih tahunan organisasi terkelola dalam satu platform.
2. Pengajuan dan persetujuan program terdokumentasi secara terstruktur.
3. Keimaman dapat memantau seluruh program dan status pelaksanaannya.
4. Keuangan dapat memantau anggaran, realisasi, dan sisa dana secara akurat.
5. Seluruh revisi anggaran memiliki histori yang dapat ditelusuri.
6. Evaluasi program tersimpan sebagai bahan perencanaan tahun berikutnya.
7. Laporan program amal solih dan anggaran dapat dihasilkan tanpa rekapitulasi manual berulang.
8. Seluruh aktivitas penting dapat ditelusuri melalui audit log.
9. Aplikasi berjalan stabil dan responsif pada desktop maupun perangkat mobile.
10. Sistem dapat dikembangkan lebih lanjut tanpa perubahan besar pada fondasi arsitektur.

---

# 15. Instruksi Implementasi untuk AI Coding Agent

Dokumen PRD ini menjadi sumber utama kebutuhan produk Progshol.

AI Coding Agent wajib mengikuti ketentuan berikut:

1. Memahami PRD sebelum memulai implementasi fitur.
2. Tidak mengubah business rules tanpa persetujuan pengguna.
3. Tidak mengimplementasikan fitur yang bertentangan dengan hak akses.
4. Tidak mengandalkan frontend untuk validasi keamanan.
5. Tidak mengabaikan transaksi database pada operasi kritikal.
6. Tidak membuat UI sebagai mockup apabila fitur diminta selesai secara fungsional.
7. Tidak menggunakan data dummy sebagai pengganti integrasi backend pada fitur production.
8. Tidak mengubah stack teknologi tanpa persetujuan.
9. Menjaga konsistensi struktur folder, naming convention, dan arsitektur.
10. Mengimplementasikan fitur secara bertahap berdasarkan roadmap.
11. Menulis test untuk business logic, permission, dan workflow penting.
12. Menjalankan quality checks sebelum menyatakan suatu stage selesai.
13. Mendokumentasikan perubahan arsitektur dan API pada dokumen terkait.
14. Menghindari overengineering dan menjaga implementasi tetap sederhana, modular, serta mudah dipelihara.
15. Mengutamakan correctness, security, maintainability, dan user experience.

Jika terdapat ketidakjelasan atau konflik antarspesifikasi, AI Coding Agent harus mengidentifikasi masalah dan meminta klarifikasi sebelum membuat keputusan arsitektur atau business logic yang berdampak besar.

---

**End of Document**

Version: 3.1  
Product: Progshol  
Document Type: Product Requirement Document  
Status: Aktif — Modul 1–7 SELESAI
