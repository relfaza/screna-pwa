# Daftar Tugas Healio

Daftar ini berisi selisih antara dokumen (`PRD_Healio.md`, `KEPUTUSAN.md`, diagram) dan kode di kedua repo per **2026-12-20**. Daftar ini disusun dari pemeriksaan kode, bukan dari ingatan.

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

## A. Mesin inferensi dan basis pengetahuan (kedua repo)

| ID | Tugas | Repo | PJ | Status | PR/commit |
| --- | --- | --- | --- | --- | --- |
| T01 | Tambah G21 (nyeri dada kardiak), G22 (obstetri, hanya perempuan usia reproduktif), F04 (faktor risiko obat), aturan R02b dan R02c ke `kb/knowledge_base.json`, lalu naikkan versi KB | keduanya | Farrel | Belum | |
| T02 | Ubah R14/R15 agar memakai F04, dan R20 menjadi T2 bila F02 ∨ F03 (Basis Aturan v1.0) | keduanya | Farel | Belum | |
| T03 | Ganti persentase kecocokan (`matchPercentage`) dengan certainty factor: `cfPakar` per aturan dugaan, CF_user, min/max, CF_combine, ambang 0,2. Mesin TS (`shared/forwardChainingEngine.ts`) dan Kotlin harus identik, dibuktikan dengan tes paritas | keduanya | Farel | Belum | |
| T04 | Tipe jawaban per gejala (`answerType` + opsi → CF_user) di KB, mesin, komponen UI Android (chip frekuensi, kartu 3 tingkat, grid Bristol, chip suhu), dan editor KB di web | keduanya | Farel, Galuh | Belum | |
| T05 | K6: hapus *early stop* red flag. Red flag dicatat, pertanyaan berlanjut, banner 119 + tombol "Lewati sisa pertanyaan", inferensi di akhir. Perbarui tes `redFlagStopsEarly` dan tes TS terkait | keduanya | Farel | Belum | |
| T06 | Ekspor ulang `kb/regression_cases.json` (`npm run export:cases`) setelah T01–T05, salin ke repo Android, tambah kasus TC16–TC24 | keduanya | Rizky | Belum | |
| T07 | Kolom DB baru: `aturan.cf_pakar`, `gejala.tipe_jawaban` dan `opsi_jawaban`, `jawaban_skrining.jawaban_mentah` dan `nilai_cf_user`, `jejak_inferensi.cf_hasil`, subjek skrining, F04, `cf_dugaan_akhir`, `waktu_consent`, `client_uuid` | screna-pwa | Farrel | Belum | |

## B. Aplikasi Android (screna-mobile-app)

| ID | Tugas | PJ | Status | PR/commit |
| --- | --- | --- | --- | --- |
| T08 | Room sebagai cache (riwayat, draf, antrean `pending_sync`) sesuai diagram dan syarat PAB. Versi 3.0.0 menghapus Room, sehingga baris "Room" di PAB belum terpenuhi | Farrel | Belum | |
| T09 | "Skrining untuk siapa" (diri sendiri / anggota keluarga + usia & jenis kelamin subjek) | Galuh | Belum | |
| T10 | Draf skrining: simpan otomatis, "Lanjutkan draf atau Mulai baru", Batal → Simpan draf/Buang | Farel | Belum | |
| T11 | S5 dan S6: tampilkan skor CF dan bagian "Jawaban Anda" dengan sorotan jawaban penentu; S5 punya tombol Hubungi Keluarga | Galuh | Belum | |
| T12 | Interface repository + implementasi Fake (`ScreeningRepository` → produksi + Fake, `AuthRepository` → Remote + Fake) dan unit test ViewModel (syarat OOP PAB) | Farel, Rizky | Cek | |
| T13 | Unduh ringkasan PDF di perangkat (PdfDocument + FileProvider) | Galuh | Belum | |
| T14 | Profil: ubah kata sandi, hapus akun, kontak darurat keluarga, daftar izin berbagi aktif + cabut semua | Galuh, Farrel | Belum | |
| T15 | Daftar notifikasi dan push FCM untuk catatan dokter (`HealioMessagingService`) | Farrel | Belum | |
| T16 | Beranda: pakai `GET /api/home` (setelah T23) dengan cache stale-while-revalidate | Farrel | Belum | |
| T17 | Splash saat offline dengan token kedaluwarsa: tetap izinkan skrining offline. README menyebut sudah, tetapi perlu dicek terhadap diagram Login | Rizky | Cek | |

## C. Server dan portal web (screna-pwa)

| ID | Tugas | PJ | Status | PR/commit |
| --- | --- | --- | --- | --- |
| T18 | K3: hapus halaman `/daftar` (`Register.svelte`) dan registrasi peran dokter di `POST /api/auth/register` | Farrel | Belum | |
| T19 | Admin membuat akun dokter (`POST /api/admin/doctors`: nama, email, nomor STR, spesialisasi, instansi, sandi sementara) dan mereset sandi (`POST /api/admin/users/:id/reset-password`); wajib ganti sandi saat login pertama | Farrel | Belum | |
| T20 | Seeder admin pertama dari variabel lingkungan (tanpa sandi teks asli di repo); sandi akun demo hanya untuk lokal | Farrel | Cek | |
| T21 | Login web: tolak akun pasien dengan pesan arahan ke aplikasi (sudah ada?), batas waktu sesi idle, logout | Farrel | Cek | |
| T22 | Endpoint baru: `PATCH /api/users/me/password`, `DELETE /api/users/me`, `POST /api/shares/revoke-all`, `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/devices` | Farrel | Belum | |
| T23 | `GET /api/home` (profil, notifikasi, sesi terakhir, edukasi, versi_kb) dan idempotensi `POST /api/screenings` dengan `client_uuid` | Farrel | Belum | |
| T24 | Catatan dokter memicu notifikasi ke pasien (tabel notifikasi + FCM) | Farrel | Belum | |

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
