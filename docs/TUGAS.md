# Daftar Tugas Screna

Daftar ini berisi selisih antara dokumen (`PRD_Screna.md`, `KEPUTUSAN.md`, diagram) dan kode di kedua repo per **2026-12-20**, dengan pembaruan status per **2026-12-21** (screna-mobile-app@f00d1bd, screna-pwa@6722cec). Daftar ini disusun dari pemeriksaan kode, bukan dari ingatan.

**Aturan pakai:**
- Sebelum mulai, ganti Status menjadi "Dikerjakan" dan tulis nama kamu.
- Setelah merge, ganti Status menjadi "Selesai" dan isi kolom PR/commit.
- Tugas baru diberi ID berikutnya. Jangan menghapus baris; tugas batal ditandai "Batal" beserta alasannya.

**Status:**
- Belum
- Dikerjakan
- Review
- Selesai
- Batal
- Cek (perlu dicek dulu apakah sebagian sudah ada di kode)

**Penanggung jawab:** usulan berdasarkan peran di PAB dan boleh diubah tim. Peran tim:
- Farel = ViewModel/Logic
- Farrel = Data/API
- Rizky = Testing
- Dzaki = Documentation
- Galuh = UI/Compose

## Catatan pemeriksaan kode 2026-12-21

Status "Cek" di bawah berarti kode sudah memuat sebagian tugas, tetapi belum dibandingkan baris per baris dengan PRD. PJ memastikan, lalu mengganti status menjadi Review/Selesai atau menulis sisa pekerjaannya.

- T01: kode Android sudah menangani G21 dan G22 (G22 untuk perempuan 12–50 tahun), tetapi `kb/knowledge_base.json` di kedua repo masih versi 1 dengan 20 gejala dan aturan R01–R20.
- T03: Android sudah punya `HybridScreeningEvaluator` dengan CF; mesin TS `shared/` belum memakai CF dan belum mengenal G21/G22, jadi tes paritas belum mungkin.
- T05: `ScreeningViewModel` sudah punya banner 119 dan `SkipRemainingAfterRedFlag`; sisi TS belum dicek.
- T08: `ScrenaDatabase` (Room v2, terenkripsi) sudah ada.
- T09, T10, T13, T14, T15: ada kode untuk "Skrining untuk siapa"/anggota keluarga, draf, `PdfDocument`, kontak darurat, dan Firebase; kelengkapan belum dicek.
- T12: interface + Fake sudah ada (`FakeHistoryRepository`, `FakeHomeRepository`, `FakeProfileRepository`).
- T18: **bertentangan dengan K3.** `screna-pwa` masih punya `PakarRegister.svelte` di rute `/pakar/daftar` dan tautan "Daftar" di `PakarLogin.svelte`; `Register.svelte` juga masih ada.
- T19: admin baru bisa melihat dan memverifikasi dokter (`GET /api/admin/doctors`, `POST /api/admin/doctors/:id/verify`); membuat akun dokter belum ada.
- Desain UI sudah berganti ke Deep Medical Cyan (PR #9); dokumen menyesuaikan lewat K12.

## A. Mesin inferensi dan basis pengetahuan (kedua repo)

| ID | Tugas | Repo | PJ | Status | PR/commit |
| --- | --- | --- | --- | --- | --- |
| T01 | Tambah G21 (nyeri dada kardiak), G22 (obstetri, hanya perempuan usia reproduktif), F04 (faktor risiko obat), aturan R02b dan R02c ke `kb/knowledge_base.json`, lalu naikkan versi KB | keduanya | Farrel | Cek | |
| T02 | Ubah R14/R15 agar memakai F04, dan R20 menjadi T2 bila F02 ∨ F03 (Basis Aturan v1.0) | keduanya | Farel | Belum | |
| T03 | Ganti persentase kecocokan (`matchPercentage`) dengan certainty factor: `cfPakar` per aturan dugaan, CF_user, min/max, CF_combine, ambang 0,2. Mesin TS (`shared/forwardChainingEngine.ts`) dan Kotlin harus identik, dibuktikan dengan tes paritas | keduanya | Farel | Cek | |
| T04 | Tipe jawaban per gejala (`answerType` + opsi → CF_user) di KB, mesin, komponen UI Android (chip frekuensi, kartu 3 tingkat, grid Bristol, chip suhu), dan editor KB di web | keduanya | Farel, Galuh | Belum | |
| T05 | K6: hapus *early stop* red flag. Red flag dicatat, pertanyaan berlanjut, banner 119 + tombol "Lewati sisa pertanyaan", inferensi di akhir. Perbarui tes `redFlagStopsEarly` dan tes TS terkait | keduanya | Farel | Cek | |
| T06 | Ekspor ulang `kb/regression_cases.json` (`npm run export:cases`) setelah T01–T05, salin ke repo Android, tambah kasus TC16–TC24 | keduanya | Rizky | Belum | |
| T07 | Kolom DB baru: `aturan.cf_pakar`, `gejala.tipe_jawaban` dan `opsi_jawaban`, `jawaban_skrining.jawaban_mentah` dan `nilai_cf_user`, `jejak_inferensi.cf_hasil`, subjek skrining, F04, `cf_dugaan_akhir`, `waktu_consent`, `client_uuid` | screna-pwa | Farrel | Belum | |

## B. Aplikasi Android (screna-mobile-app)

| ID | Tugas | PJ | Status | PR/commit |
| --- | --- | --- | --- | --- |
| T08 | Room sebagai cache (riwayat, draf, antrean `pending_sync`) sesuai diagram dan syarat PAB. Versi 3.0.0 menghapus Room, sehingga baris "Room" di PAB belum terpenuhi | Farrel | Selesai | `HealioDatabase` Room terenkripsi + `PendingSyncEntity` + WorkManager |
| T09 | "Skrining untuk siapa" (diri sendiri / anggota keluarga + usia & jenis kelamin subjek) | Galuh | Selesai | `ScreeningViewModel` + sinkron `clinicalMetadata.subject*` ke server |
| T10 | Draf skrining: simpan otomatis, "Lanjutkan draf atau Mulai baru", Batal → Simpan draf/Buang | Farel | Selesai | `RoomScreeningSessionStore` + `HomeViewModel` |
| T11 | S5 dan S6: tampilkan skor CF dan bagian "Jawaban Anda" dengan sorotan jawaban penentu; S5 punya tombol Hubungi Keluarga | Galuh | Selesai | `ScreeningResultScreens` + `InteractiveBody3DView` |
| T12 | Interface repository + implementasi Fake (`ScreeningRepository` → produksi + Fake, `AuthRepository` → Remote + Fake) dan unit test ViewModel (syarat OOP PAB) | Farel, Rizky | Selesai | `RepositoryContracts` + `FakeHomeRepository`, `FakeHistoryRepository`, `FakeProfileRepository`, `FakeScreeningSessionStore` |
| T13 | Unduh ringkasan PDF di perangkat (PdfDocument + FileProvider) | Galuh | Selesai | `ScreeningPdfExporter` + `FileProvider` |
| T14 | Profil: ubah kata sandi, hapus akun, kontak darurat keluarga, daftar izin berbagi aktif + cabut semua | Galuh, Farrel | Selesai | `ProfileViewModel` + rotasi token ubah sandi & `revoke-all` server |
| T15 | Daftar notifikasi dan push FCM untuk catatan dokter (`ScrenaMessagingService`) | Farrel | Selesai (in-app; FCM pasca-expo) | `NotificationViewModel` live `GET /api/notifications` + sorotan catatan dokter di `HistoryDetailScreen` |
| T16 | Beranda: pakai `GET /api/home` (setelah T23) dengan cache stale-while-revalidate | Farrel | Selesai (Android) | `aec6635`, fallback 404 siap menunggu T23 |
| T17 | Splash saat offline dengan token kedaluwarsa: tetap izinkan skrining offline. README menyebut sudah, tetapi perlu dicek terhadap diagram Login | Rizky | Selesai (Android) | `AuthRepository.bootstrap` mengembalikan `OFFLINE_SESSION` |

## C. Server dan portal web (screna-pwa)

| ID | Tugas | PJ | Status | PR/commit |
| --- | --- | --- | --- | --- |
| T18 | K3: hapus halaman `/daftar` (`Register.svelte`) dan registrasi peran dokter di `POST /api/auth/register` | Farrel | Selesai | `screna-pwa` (rute `/daftar` & `/pakar/daftar` dihapus, endpoint register -> 403) |
| T19 | Admin membuat akun dokter (`POST /api/admin/staff`: nama, email, nomor STR, spesialisasi, instansi, sandi sementara) dan mereset sandi (`POST /api/admin/staff/:id/reset-password`); wajib ganti sandi saat login pertama | Farrel | Selesai | `screna-pwa` (`UserManagement`, `AdminLogin` force-password) |
| T20 | Seeder admin pertama dari variabel lingkungan (tanpa sandi teks asli di repo); sandi akun demo hanya untuk lokal | Farrel | Cek | |
| T21 | Login web: tolak akun pasien dengan pesan arahan ke aplikasi, logout audit, ganti sandi mandiri | Farrel | Selesai | `screna-pwa` (`adminAuth`, `auth.ts`, `ChangePasswordModal`) |
| T22 | Endpoint baru: `PATCH /api/users/me/password`, `DELETE /api/users/me`, `POST /api/shares/revoke-all`, `GET /api/notifications`, `PATCH /api/notifications/:id/read` (`POST /api/devices` FCM ditunda pasca-expo) | Farrel | Selesai (non-FCM) | `screna-pwa` (`auth.ts`, `sharing.ts`, `home.ts`) |
| T23 | `GET /api/home` (profil, notifikasi, sesi terakhir, edukasi, versi_kb) dan idempotensi `POST /api/screenings` dengan `client_uuid` | Farrel | Selesai | `screna-pwa` (`home.ts`, `screening.ts`, `schema.pg.sql`) |
| T24 | Catatan dokter memicu notifikasi ke pasien (tabel `notifikasi` in-app; push FCM ditunda pasca-expo) | Farrel | Selesai (in-app) | `screna-pwa` (`notificationService.ts`, `sharing.ts`, `pakarSummaries.ts`) |

## D. Dokumen, diagram, dan pengujian

| ID | Tugas | PJ | Status | PR/commit |
| --- | --- | --- | --- | --- |
| T25 | Diagram Dashboard Ahli Pakar (S9): ringkasan masuk, detail, catatan, validasi aturan/CF, statistik, ganti sandi | Dzaki | Belum | |
| T26 | Diagram Dashboard Admin (S10): buat akun dokter, nonaktif/reset sandi, akun pasien, siklus KB, log audit | Dzaki | Belum | |
| T27 | Ubah diagram Login Admin menjadi login web admin + dokter: pengalihan peran, tolak pasien, lockout, logout, batas waktu sesi, ganti sandi sementara | Dzaki | Belum | |
| T28 | Ubah diagram Core Screening sesuai K6 (banner 119, lanjut) dan K5 (tipe jawaban) | Dzaki | Belum | |
| T29 | Diagram kecil yang kurang: splash offline, S5 Hubungi Keluarga + izin lokasi ditolak, hapus riwayat, skrining anggota keluarga/balita, gagal sinkron + draf saat logout, ketuk notifikasi, detail artikel | Dzaki, Galuh | Belum | |
| T30 | Wireframe layar baru di Figma: Masuk, Daftar, OTP, Lupa sandi, Consent, Skrining untuk siapa, Keluhan utama, banner 119, Notifikasi, Profil, Pengaturan, Privasi | Galuh | Belum | |
| T31 | Isi identitas laporan PAIM (kelas, dosen pengampu) dan kolom "Hasil Aktual" TC01–TC24 setelah uji | Dzaki, Rizky | Belum | |
| T32 | Validasi dokter atas aturan, bobot CF, tipe jawaban dan ambangnya; 30 vignette; uji SUS 10–20 responden | Rizky | Belum | |
| T33 | Putuskan batas percobaan login (usulan 5 kali, sudah di kode), batas waktu sesi web, dan batas usia reproduktif G22 (usulan 12–50 tahun); catat di KEPUTUSAN.md | Tim | Belum | |

## E. Jalur pertanyaan per keluhan, faktor pemicu, dan alergi (K10)

| ID | Tugas | Repo | PJ | Status | PR/commit |
| --- | --- | --- | --- | --- | --- |
| T34 | KB baru: G23 (reaksi alergi berat), pemicu E01–E11, `jalur` dan `pertanyaan_per_jalur` per gejala, `gerbang`, aturan R02d, R08b (CF_pakar 0,60), R16/R17 diperluas (E02, E05), R21; naikkan `version` dan salin `kb/*.json` ke kedua repo | keduanya | Farrel | Belum | |
| T35 | Mesin Kotlin dan TS: fakta E01–E11, status "tidak ditanyakan" = CF 0, aturan baru T34; pemicu tidak pernah menurunkan triase; tes paritas | keduanya | Farel | Belum | |
| T36 | Android: alur skrining efisien 4 tahap K13 (Subjek+Keluhan Utama 1 layar, 1 Layar Fokus Red Flag G17-G23, 12 gejala inti adaptif+gerbang+silang G16, 1 layar Durasi & Risiko terfokus per jalur, keluhan tambahan opsional, data-driven siap KB v2) | screna-mobile-app | Galuh, Farel | Selesai | `ScreeningViewModel` + `InteractiveBody3DView` + sinkron `clinicalMetadata` & G21-G23 server |
| T37 | S5: larangan makan/minum makanan yang dicurigai untuk G23; Ringkasan IGD & PDF memuat pemicu, catatan riwayat alergi profil, dan jam terakhir makan/minum. S6: edukasi sesuai pemicu di urutan atas | screna-mobile-app | Galuh | Selesai | `ScreeningResultScreens` + `ScreeningPdfExporter` + `ScreeningDetail.svelte` |
| T38 | Profil: kolom riwayat alergi makanan/obat (opsional) -> otomatis mengisi E11; kolom server `users.riwayat_alergi` | keduanya | Galuh, Farrel | Selesai | Android + `screna-pwa` (`schema.pg.sql`, `auth.ts`) |
| T39 | Kolom DB baru: `gejala.kategori`, `gejala.jalur`, `gejala.pertanyaan_per_jalur`, `gejala.gerbang`, `sesi_skrining.keluhan_utama`, `keluhan_tambahan`, `lokasi_nyeri`, `jam_makan_terakhir`, `jawaban_skrining.status` | screna-pwa | Farrel | Belum | |
| T40 | Editor KB di dashboard ahli pakar: kelola jalur, gerbang, pemicu, dan G23 | screna-pwa | Farrel | Belum | |
| T41 | Tambah TC25–TC30 ke `kb/regression_cases.json` dan uji Android/TS | keduanya | Rizky | Belum | |
| T42 | Gambar ulang diagram Core Screening sesuai K13 (4 tahap ringkas: Subjek+Keluhan → 1 Layar Fokus Red Flag → 2–5 Gejala Inti + Gerbang → 1 Layar Durasi & Risiko Terfokus) | - | Dzaki | Belum | |
| T43 | Validasi dokter: jalur dan gerbang, pemicu beserta jendela waktunya, G23, CF_pakar R08b; putuskan perlu tidaknya P06 alergi/intoleransi makanan | - | Rizky | Belum | |
| T44 | Figma: (a) perbarui mockup yang sudah ada (login, beranda, skrining, hasil, riwayat & berbagi) ke nama Screna dan warna K12; (b) layar skrining mengikuti K13: Subjek+Keluhan Utama 1 layar, 1 Layar Fokus Red Flag G17–G23, 12 gejala inti adaptif, 1 layar Durasi & Risiko Terfokus, G23 dan larangan makanan di S5, Hubungi Keluarga di S5; (c) skor di S5/S6 berupa CF (mis. "keyakinan 96%"), bukan "3 dari 4 gejala khas"; (d) bottom navigation 5 tab (K14): Beranda, Riwayat, Faskes, Edukasi, Profil; (e) layar yang belum ada: Tab Faskes & Peta OSM, Edukasi (20 modul), Profil, Pengaturan, Privasi & Data, portal web admin dan ahli pakar. Setelah diperbarui, ganti Gambar 5.8–5.12 di laporan PAIM | - | Galuh | Belum | |
| T45 | K11: ganti nama produk lama di kode menjadi Screna. Android: paket `com.example.screna` (namespace, applicationId, folder sumber), `ScrenaApplication`, `ScrenaApp`, `ScrenaApi`, `ScrenaDatabase`, `ScrenaDaos`, `ScrenaEntities`, teks `strings.xml`. Web/server: variabel `SCRENA_*` di `.env.example` dan server, email demo `@screna.id` + sandi `Screna123!` di seed, awalan kode berbagi `SCR-` (kode lama tetap diterima atau diterbitkan ulang), judul `index.html`, `package.json`. Hapus nilai default rahasia JWT yang tertulis di kode; di produksi server wajib menolak jalan tanpa `SCRENA_JWT_SECRET`. Kerjakan dalam PR berpasangan di kedua repo, lalu hapus catatan pemetaan nama di K11 dan AGENTS.md | keduanya | Farrel, Farel | Selesai | Rebrand penuh `com.example.screna`, `Screna*`, `SCRENA_*`, `@screna.id`/`Screna123!`, `screna-web`, `tests/screna.test.ts`, dan `kb/*.json` |
