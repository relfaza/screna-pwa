# Healio Web — Fase 2 (Fullstack TypeScript)

Svelte 5 + Vite · Elysia.js · Bun (atau Node.js) · PostgreSQL 16 (fallback PGlite)

Healio adalah alat bantu skrining awal gangguan pencernaan, **bukan** alat diagnosis.

## Struktur

```
healio-web/
├─ shared/            # Kode isomorfik (dipakai server, web, dan tes)
│  ├─ forwardChainingEngine.ts   # Mesin inferensi forward chaining (CNF, prioritas, early-stop red flag)
│  ├─ clinicalVignettes.ts       # 13 test case + 36 vinyet klinis + runRegressionSuite()
│  ├─ complaints.ts, expression.ts, types.ts, api.ts
├─ server/            # API Elysia
│  ├─ index.ts        # Entry: Bun (app.listen) atau Node (jembatan http)
│  ├─ app.ts          # createApp() — dipakai server & tes (app.handle)
│  ├─ routes/         # auth, adminAuth, adminOverview, adminUsers, adminKnowledgeBase, adminAuditLog, pakarAuth, pakarSummaries, pakarClinicalContent, screening, sharing, admin, kb
│  ├─ services/       # kbService (tata kelola versi KB), sessionService
│  └─ db/             # schema.pg.sql, client (pg | PGlite), seed
├─ src/               # Frontend Svelte 5 (router hash, tanpa dependensi tambahan)
└─ tests/             # suite.ts (satu sumber) → healio.test.ts (Bun) & run-tests.ts (Node)
```

Basis pengetahuan awal dibaca dari `kb/knowledge_base.json` saat seed pertama.

## Menjalankan

```bash
npm install

# (opsional) PostgreSQL via Docker — bila tidak menyala, server otomatis memakai PGlite di ./data/pglite
docker compose up -d

# Pengembangan: dua terminal
npm run dev:api        # Bun  (atau: npm run dev:api:node  → Node/tsx)
npm run dev:web        # Vite di http://localhost:5173 (proxy /api & /kb → :3000)

# Produksi: build UI lalu disajikan oleh Elysia di http://localhost:3000
npm run build
npm start              # Bun  (atau: npm run start:node)
```

Konfigurasi di `.env` (lihat `.env.example`): `DATABASE_URL`, `PORT`, `HEALIO_JWT_SECRET`, `PGLITE_DATA_DIR`.
**Ganti `HEALIO_JWT_SECRET` sebelum dipakai di luar lingkungan lokal.**

Catatan: data PGlite dan PostgreSQL terpisah. Bila Postgres baru dinyalakan setelah sempat memakai fallback,
server akan memakai database Postgres (di-seed ulang otomatis bila kosong).

## Akun demo (seed)

Kata sandi semua akun: `Healio123!`

| Email | Peran |
|---|---|
| dina@healio.id | Pasien (20 thn) — aplikasi Android |
| budi@healio.id | Pasien (62 thn, kelompok rentan) — aplikasi Android |
| sari@healio.id | Pakar (dokter terverifikasi) — web |
| hendra@healio.id | Pakar menunggu verifikasi STR — web (verifikasi dulu lewat admin agar ada 2 pakar untuk validasi empat mata) |
| admin@healio.id | Admin — web |

## Pengujian & pemeriksaan

```bash
npm run test:node      # 45 tes: mesin, 36 vinyet, lapisan PostgreSQL (PGlite in-memory), API end-to-end
npm test               # rangkaian yang sama via `bun test`
npm run typecheck      # tsc
npm run check          # svelte-check
```

## Fitur utama

Web khusus **admin dan pakar**; pasien memakai aplikasi Android (skrining, riwayat, berbagi ke dokter). Akun
pasien yang mencoba masuk di web diarahkan ke aplikasi. Atur tautan unduhan APK di beranda dengan
`VITE_ANDROID_APK_URL` saat build.

- **Skrining** (mesin di server & Android): keluhan utama → 4 pertanyaan tanda bahaya lebih dulu (jawaban "Ya" langsung T1) → konteks
  (durasi, kelompok rentan, tanda waspada) → gejala sesuai keluhan → triase T1/T2/T3, dugaan + persentase kecocokan,
  edukasi, dan penjelasan "Mengapa hasilnya seperti ini?" dari jejak aturan.
- **Pasien** (lewat API, dipakai aplikasi Android): simpan ke riwayat dengan persetujuan eksplisit, pengingat cek ulang (T2 12 jam, T3 24 jam),
  bagikan ke dokter (1/3/7 hari, pilih data yang dibagikan, cabut kapan saja), hapus data.
- **Pakar/dokter** (setelah STR diverifikasi admin): konsol basis pengetahuan (editor aturan, gejala, edukasi,
  triase, pilihan durasi; tab Perubahan membandingkan draf dengan versi terbit), kotak masuk kiriman pasien,
  buka via kode, kirim catatan.
- **Tata kelola basis pengetahuan**: pakar (dokter terverifikasi) membuat draf dan mengubah aturan, gejala,
  edukasi penyakit, teks triase, serta pilihan ambang durasi → uji regresi (sensitivitas red flag wajib 100%,
  akurasi triase ≥ 90%, 13 test case lulus) → validasi klinis oleh **pakar lain** yang tidak mengubah draf
  (prinsip empat mata) → publikasi admin (diuji ulang sebelum terbit; versi lama diarsipkan). Admin tidak dapat
  mengubah isi klinis. Semua isi klinis tersimpan per versi; Android mengunduh versi baru lewat `/kb/version.json`.
  Riwayat lama tetap menampilkan hasil versi KB saat skrining dilakukan.
- **Admin**: statistik, menerbitkan versi tervalidasi, kelola akun (nonaktifkan dengan alasan; token langsung
  tidak berlaku), verifikasi STR, log audit (login, berbagi, perubahan KB, akun, penghapusan data).

## API ringkas

| Metode | Path | Akses |
|---|---|---|
| GET | `/api/health`, `/api/kb`, `/kb/knowledge_base.json`, `/kb/version.json` | publik |
| POST | `/api/screening/infer` | publik |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/admin/auth/login`, `/api/admin/auth/logout`, `/api/pakar/auth/(login\|register\|resubmit-str\|forgot-password\|reset-password\|logout)` · GET `/api/auth/me` · PATCH `/api/users/me` | — |
| GET/POST/DELETE | `/api/screenings[/:id]` | pasien |
| GET | `/api/doctors` | masuk |
| GET/POST | `/api/shares`, `/api/shares/:id/revoke` | pasien |
| GET/POST/PUT/PATCH | `/api/pakar/summaries[/:id[/note]]`, `/api/pakar/clinical-content[/:code/(draft\|submit)]`, `/api/doctor/inbox`, `/api/doctor/shares/:token[/note]` | dokter terverifikasi |
| GET/POST/DELETE | `/api/admin/overview`, `/api/admin/staff[/:id[/(approve-str\|reject-str\|deactivate\|activate)]]`, `/api/admin/knowledge-base[/regression\|/:code/publish]`, `/api/admin/audit-logs[/export]`, `/api/admin/stats`, `/api/admin/users[/:id/status]`, `/api/admin/doctors[/:id/verify]`, `/api/admin/audit` | admin |
| GET | `/api/kb-admin/versions[/:v]` | admin / pakar |
| POST | `/api/kb-admin/versions` (buat draf) | pakar |
| POST/PUT/DELETE | `/api/kb-admin/versions/:v/rules[/:code]` | pakar |
| PUT | `/api/kb-admin/versions/:v/symptoms/:code`, `…/diseases/:code`, `…/triage/:code`, `…/context-facts/:code` | pakar |
| POST | `/api/kb-admin/versions/:v/regression` | admin / pakar |
| POST | `/api/kb-admin/versions/:v/validate` | pakar yang tidak mengubah draf |
| POST | `/api/kb-admin/versions/:v/publish` | admin |

## Portal Web Screna — Pengembangan Bertahap

Pengembangan antarmuka web **Screna** dilakukan secara aditif tanpa mengubah halaman atau route bawaan yang sudah ada.

### Tahap 1: Halaman Login Admin
- **Route Login:** `/` (halaman utama saat membuka `http://localhost:3000` atau `http://localhost:5173`) dan `#/admin/login` (`src/pages/AdminLogin.svelte`) — tampilan minimalis dengan palet Screna Teal (`#0E7C7B`, `#E6F4F3`, `#F5F7FA`), input **Email atau Nomor HP** (dengan validasi format), input **Kata Sandi** (ikon tampil/sembunyi), tombol **Masuk** (state loading), dan panel lipat **Akun demo (prototipe)** untuk pengujian cepat (Admin & Pakar). Beranda lama tetap tersedia di `#/beranda`.
- **Endpoint & Audit:** `POST /api/admin/auth/login` & `POST /api/admin/auth/logout` (`server/routes/adminAuth.ts`) memvalidasi email/nomor HP dan kata sandi (dengan fallback otomatis di klien `src/lib/adminAuth.ts` ke `POST /api/auth/login` bila server API belum di-*restart*), lalu mencatat aktivitas login/logout ke tabel `log_audit` (`Pelaku`, `Aksi: "Login Admin"` / `"Logout Admin"`, `Entitas: "Sistem"`, `Waktu`).
- **Kredensial uji Admin (seed):** Email `admin@healio.id` atau Nomor HP `0811000001`, kata sandi `Healio123!`.

### Tahap 2: Layout Utama Dashboard Admin & Ringkasan Operasional (Anonim)
- **Route Dashboard Admin:** `#/admin/dasbor` (`src/pages/AdminDashboard.svelte`, terproteksi khusus sesi `admin`) menggantikan placeholder Tahap 1 dengan layout web desktop Screna:
  - **Sidebar (`src/components/admin/AdminSidebar.svelte`):** brand **Screna — Panel Administrasi**, 4 menu navigasi (**Ringkasan**, **Manajemen Pengguna**, **Basis Pengetahuan**, **Log Audit**), kotak informasi **Batasan Peran Admin**, dan tombol **Keluar** (mencatat `"Logout Admin"` ke `log_audit`, menghapus sesi, dan kembali ke halaman login).
  - **Top Bar (`src/components/admin/AdminTopbar.svelte`):** judul **Dashboard Admin**, kolom pencarian `"Cari pengguna, penyakit, atau log"`, ikon notifikasi dengan indikator merah, dan profil Admin aktif (avatar inisial, nama, peran `Admin`).
  - **Konten Ringkasan (`src/components/admin/OperationalSummary.svelte`):** header **Ringkasan Operasional (Anonim)** dengan stempel waktu `Diperbarui: ... WIB` serta 4 kartu agregat *read-only* (**Total Pengguna**, **Skrining Hari Ini**, **Proporsi Red Flag**, **Distribusi T1 / T2 / T3**). Data diambil dari `GET /api/admin/overview` (`server/routes/adminOverview.ts`) dengan fallback otomatis di `src/lib/adminOverview.ts` ke `GET /api/admin/stats`.
  - **Footer:** `"Hasil skrining bukan diagnosis medis."` di kiri dan `"Screna Admin Portal"` di kanan.

### Tahap 3: Manajemen Pengguna (Verifikasi STR & Status Akses Staf)
- **Komponen UI (`src/components/admin/UserManagement.svelte`):** terintegrasi pada menu sidebar **Manajemen Pengguna** dan pencarian Top Bar (`nama`, `email`, atau `nomor STR`), dilengkapi toggle simulasi state (`Data / Muat / Kosong`), sorting kolom **Nama & Email** naik/turun, paginasi (`Sebelumnya`, nomor halaman, `Berikutnya`), badge status verifikasi STR (`Menunggu Verifikasi`, `STR Terverifikasi`, `Ditolak`), badge status akun (`Tertunda`, `Aktif`, `Nonaktif`), serta dialog konfirmasi dengan alasan opsional.
- **Endpoint & Audit (`server/routes/adminUsers.ts` + fallback `src/lib/adminUsers.ts`):**
  - `GET /api/admin/staff` — daftar staf Pakar & Admin dengan filter peran, pencarian, sorting, dan paginasi.
  - `POST /api/admin/staff/:userId/approve-str` — menyetujui STR, mengaktifkan akun, dan mencatat `"Menyetujui Verifikasi STR"` ke `log_audit`.
  - `POST /api/admin/staff/:userId/reject-str` — menolak STR, menonaktifkan akun, dan mencatat `"Menolak Verifikasi STR"` ke `log_audit`.
  - `POST /api/admin/staff/:userId/deactivate` — menonaktifkan akun aktif (mencegah admin menonaktifkan akunnya sendiri) dan mencatat `"Menonaktifkan Akun"` ke `log_audit`.
  - `POST /api/admin/staff/:userId/activate` — mengaktifkan kembali akun `Nonaktif` (Pakar maupun Admin) sambil mempertahankan `status_verifikasi` STR sebelumnya serta mencatat `"Mengaktifkan Kembali Akun"` ke `log_audit`.
  - `DELETE /api/admin/staff/:userId` — menghapus akun Pakar secara permanen **hanya jika sudah berstatus `Nonaktif`** (menolak penghapusan akun aktif maupun akun Admin) dan mencatat `"Menghapus Akun Pakar"` ke `log_audit`.

### Tahap 4: Basis Pengetahuan (Uji Regresi & Publikasi Versi)
- **Komponen UI (`src/components/admin/KnowledgeBase.svelte`):** terintegrasi pada menu sidebar **Basis Pengetahuan** dan pencarian Top Bar (`nama penyakit` atau `nomor versi`), menampilkan 5 kartu kondisi pencernaan utama (**GERD**, **Gastritis**, **Diare Akut**, **Konstipasi**, **Apendisitis Akut**) beserta versi, ringkasan aturan aktif, badge status (`Tervalidasi`, `Terbit`, `Draf`), tombol **Jalankan Uji Regresi** + ringkasan hasil uji (kasus uji lulus, akurasi triase ≥ 90%, sensitivitas *red flag* 100%), serta tombol **Publikasikan Versi** yang hanya aktif untuk status `Tervalidasi` (nonaktif untuk `Draf` dan `Terbit`, tanpa form edit konten klinis).
- **Endpoint & Audit (`server/routes/adminKnowledgeBase.ts` + fallback `src/lib/adminKnowledgeBase.ts`):**
  - `GET /api/admin/knowledge-base` — daftar 5 kondisi pencernaan dan status rilis versi (mendukung parameter pencarian `q`).
  - `POST /api/admin/knowledge-base/regression` — menjalankan suite uji regresi terhadap versi `Tervalidasi` dan mencatat `"Menjalankan Uji Regresi"` ke `log_audit` (`Entitas: "Basis Pengetahuan • <Nama Kondisi> <Versi>"`).
  - `POST /api/admin/knowledge-base/:code/publish` — validasi ketat hanya untuk status `Tervalidasi` dan lulus uji keselamatan klinis, mengubah status menjadi `Terbit`, serta mencatat `"Mempublikasikan Versi"` ke `log_audit`.

### Tahap 5: Log Audit & Ekspor CSV
- **Komponen UI (`src/components/admin/AuditLog.svelte`):** terintegrasi pada menu sidebar **Log Audit**, pencarian Top Bar (`pelaku`, `aksi`, atau `entitas`), dan sinkronisasi real-time dari **Manajemen Pengguna** serta **Basis Pengetahuan** tanpa perlu reload browser. Dilengkapi dropdown filter aktivitas (`Semua Aktivitas`, `Autentikasi`, `Verifikasi STR`, `Manajemen Akun`, `Uji Regresi`, `Publikasi Versi`), toggle simulasi state (`Data / Muat / Kosong`), sorting kolom **Waktu** terbaru/terlama dalam format WIB, paginasi (`Sebelumnya`, nomor halaman, `Berikutnya`), serta tombol **Ekspor CSV**.
- **Endpoint & Ekspor CSV (`server/routes/adminAuditLog.ts` + fallback `src/lib/adminAuditLog.ts`):**
  - `GET /api/admin/audit-logs` — membaca tabel `log_audit` yang sama dengan Tahap 1–4 dengan filter kategori aktivitas, pencarian, sorting waktu, dan paginasi.
  - `GET /api/admin/audit-logs/export` — menghasilkan file CSV ber-header `Pelaku,Aksi,Entitas,Waktu` dengan *escaping* koma/tanda kutip yang aman sesuai filter aktif dan mengunduhnya sebagai `screna-log-audit-YYYYMMDD.csv`.

### Portal Pakar — Tahap 1: Login Terpadu, Registrasi (STR), Lupa Kata Sandi & Status Verifikasi STR
- **Halaman Login Terpadu (Admin & Pakar):** `/` (`http://localhost:3000`, sekaligus alias `#/admin/login` dan `#/pakar/login` via `src/pages/AdminLogin.svelte`) — satu halaman login Screna untuk Admin dan Pakar. Masuk dengan akun **Admin** otomatis mengarah ke `#/admin/dasbor` (*Dashboard Admin*), masuk dengan akun **Pakar Terverifikasi** otomatis mengarah ke `#/pakar/dasbor` (*Dashboard Pakar*), sedangkan **Pakar Pending** dan **Pakar Ditolak** menampilkan layar status STR (**Menunggu Verifikasi** oranye / **Ditolak** merah + form **Unggah Ulang STR**).
- **Route Portal Pakar Lainnya:**
  - `#/pakar/daftar` (`src/pages/PakarRegister.svelte`) — Form Registrasi Pakar (data akun + data klinis STR + unggah dokumen STR + persetujuan kebijakan privasi) yang tersimpan sebagai `Menunggu Verifikasi` dan langsung sinkron dengan Manajemen Pengguna di Portal Admin.
  - `#/pakar/lupa-sandi` (`src/pages/PakarForgotPassword.svelte`) — Alur 2 tahap pemulihan kata sandi Pakar (kirim kode reset berbatas waktu + atur kata sandi baru).
  - `#/pakar/dasbor` (`src/pages/PakarDashboard.svelte`, terproteksi peran `dokter` terverifikasi) — Layout utama Dashboard Pakar (Tahap 2).

### Portal Pakar — Tahap 2: Layout Utama Dashboard Pakar & Ringkasan Masuk
- **Sidebar (`src/components/pakar/PakarSidebar.svelte`):** brand **Screna — Panel Pakar Klinis**, 3 menu navigasi (**Ringkasan Masuk**, **Detail Skrining**, **Edit Konten Klinis**), kartu status **Dokter Terverifikasi** + nomor STR dari sesi, serta tombol **Keluar** (mencatat `"Logout Pakar"` ke `log_audit` dan kembali ke halaman login).
- **Top Bar (`src/components/pakar/PakarTopbar.svelte`):** judul **Dashboard Pakar**, pencarian `"Cari keluhan, triase, atau aturan..."`, ikon notifikasi berindikator merah, dan profil Pakar aktif.
- **Ringkasan Masuk (`src/components/pakar/IncomingSummaries.svelte`):** dropdown filter status (`Semua Status`, `Baru`, `Ditinjau`), toggle state (`Data / Muat / Kosong`), tabel 5 kolom (**Usia Pasien**, **Tanggal** *sortable*, **Triase** T1/T2/T3 berwarna + ikon, **Status**, **Sisa Hari Akses** termasuk sampel kedaluwarsa/dicabut), paginasi, peringatan saat mengklik baris kedaluwarsa, serta pratinjau baris aktif terpilih pada placeholder **Detail Skrining** (siap diisi di Tahap 3) dan placeholder **Edit Konten Klinis** (siap diisi di Tahap 4).
- **Endpoint (`server/routes/pakarSummaries.ts`):** `GET /api/pakar/summaries` (terproteksi `dokter` terverifikasi, mendukung filter status, pencarian, sorting tanggal, dan paginasi).

### Portal Pakar — Tahap 3: Detail Skrining Terpilih & Catatan Tindak Lanjut
- **Komponen UI (`src/components/pakar/ScreeningDetail.svelte`):** layout 2 kolom dengan header `Detail Skrining Terpilih (Usia ... • ...)` dan sisa hari akses. Kolom kiri menampilkan **Jawaban Gejala** dan 3 kartu **Fakta Kontekstual** (**Durasi**, **Kelompok Rentan**, **Tanda Waspada**). Kolom kanan menampilkan kartu **Hasil Triase** berwarna (`T1`/`T2`/`T3`) + **Dugaan utama**, panel lipat **Mengapa hasil ini?** (*Explanation Facility* dengan jejak aturan aktif), serta form **Catatan Tindak Lanjut** dengan tombol **Simpan Catatan**.
- **Endpoint & Sinkronisasi Real-Time (`server/routes/pakarSummaries.ts`):**
  - `GET /api/pakar/summaries/:id` — memvalidasi sesi Pakar terverifikasi dan sisa hari akses `> 0` (menolak `410` bila kedaluwarsa/dicabut).
  - `POST/PATCH /api/pakar/summaries/:id/note` — menyimpan catatan tindak lanjut, mengubah status ringkasan dari `Baru` menjadi `Ditinjau` secara langsung di tabel Ringkasan Masuk, serta mencatat `"Menyimpan Catatan Tindak Lanjut"` ke `log_audit`.

### Portal Pakar — Tahap 4: Edit Konten Klinis (Draf) & Pembuat Aturan Klinis (Rule Builder)
- **Komponen UI (`src/components/pakar/ClinicalContentEditor.svelte`):** memilih 5 kondisi pencernaan beserta versi drafnya (mis. `GERD (v2.5.0-draf)`), menyusun aturan dinamis (**`IF`**, **`AND`** tambah/hapus kondisi, **`THEN`** dugaan & triase T1/T2/T3), mengatur **Ambang Batas Durasi (Hari)**, **Pertanyaan Gejala**, dan **Teks Edukasi Perawatan Mandiri**, dengan tombol **Simpan Draf** dan **Kirim untuk Publikasi** (publikasi final tetap oleh Admin).
- **Endpoint & Integrasi Lintas-Portal Pakar ↔ Admin (`server/routes/pakarClinicalContent.ts`):**
  - `GET /api/pakar/clinical-content` — mengambil daftar 5 draf konten klinis.
  - `PUT/POST /api/pakar/clinical-content/:code/draft` — menyimpan draf lokal berstatus `Draf` tanpa mengirim ke Admin.
  - `POST /api/pakar/clinical-content/:code/submit` — memvalidasi kelengkapan aturan dan field klinis, mengubah status menjadi `Tervalidasi`, langsung menyinkronkan ke tabel `rilis_kondisi_kb` milik **Basis Pengetahuan Admin** (sehingga tombol **Publikasikan Versi** aktif di Dashboard Admin), serta mencatat `"Mengirim Draf untuk Publikasi"` ke `log_audit`.
- **Endpoint (`server/routes/pakarAuth.ts`):** `POST /api/pakar/auth/login`, `/register`, `/resubmit-str`, `/forgot-password`, `/reset-password`, dan `/logout` dengan pencatatan `log_audit`.
- **Akun uji Pakar (3 status STR, sandi `Healio123!`):**
  - Terverifikasi: `sari@healio.id` (`0812000002`)
  - Pending: `hendra@healio.id` (`0812000003`)
  - Ditolak: `ratna@screna.id` (`0812000009`)
