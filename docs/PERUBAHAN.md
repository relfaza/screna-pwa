# Catatan Perubahan Dokumen

Entri terbaru di paling atas. Setiap perubahan pada `docs/` menambah entri baru dan menaikkan nomor versi. Folder `docs/` di kedua repo harus memiliki versi yang sama.

Templat entri:

```
## Versi dokumen: TTTT-BB-HH.n
Oleh: nama (atau "agen <nama alat> atas permintaan <nama>")
Repo kode terkait: screna-mobile-app@<commit>, screna-pwa@<commit>
Berubah:
- …
Perlu disalin ke laporan Word:
- [ ] PAIM: bagian/tabel …
- [ ] PAB: section …
```

---

## Versi dokumen: 2026-12-30.3
Oleh: agen Antigravity atas permintaan Farrel
Repo kode terkait: screna-mobile-app@main, screna-pwa@main
Berubah:
- `TUGAS.md`: tandai **T45** selesai setelah rebrand penuh `Healio` menjadi `Screna` di kedua repo (`com.example.screna`, `ScrenaApplication`, `ScrenaApp`, `ScrenaApi`, `ScrenaClient`, `ScrenaDatabase`, `ScrenaDaos`, `ScrenaEntities`, `ScrenaTheme`, `screna-web`, `docker-compose.yml`, `tests/screna.test.ts`, `SCRENA_*`, `@screna.id` / `Screna123!`, serta migrasi otomatis akun demo lokal).
- `KEPUTUSAN.md`: perbarui **K11** (hapus catatan pemetaan nama lama sementara karena T45 telah tuntas).
- `kb/*.json`: bersihkan teks `Healio` pada `disclaimer` (`knowledge_base.json`), `notes` (`version.json`), dan `generatedBy` (`regression_cases.json`), identik di kedua repo.
- `AGENTS.md`: hapus catatan pemetaan nama lama di kedua repo.
Perlu disalin ke laporan Word:
- [ ] PAIM: pastikan seluruh cuplikan nama paket, API, akun demo, dan skrip memakai `Screna`, `com.example.screna`, `@screna.id`, dan `SCRENA_*`.
- [ ] PAB: perbarui tabel nama kelas dan paket menjadi `com.example.screna`, `ScrenaApplication`, `ScrenaApp`, `ScrenaApi`, `ScrenaDatabase`, `ScrenaDaos`, `ScrenaEntities`.

---

## Versi dokumen: 2026-12-30.2
Oleh: agen Antigravity atas permintaan Farrel
Repo kode terkait: screna-mobile-app@main, screna-pwa@main
Berubah:
- `TUGAS.md`: perbarui status T08-T15, T36, dan T37 menjadi Selesai setelah sinkronisasi penuh dua arah Wave 2 (`clinicalMetadata` K4/K6/K10/K13, `painLocation`, `lastMealTime`, antrean Pakar live polling, CRUD `educationGuides` KB v2 + `cfPakar` live ke Tab Edukasi Android, rotasi token ubah sandi, refresh notifikasi + sorotan Catatan Ahli Pakar di detail riwayat, serta paritas keselamatan red flag G21-G23 di mesin TS dan Kotlin).
- Sinkronisasi folder `docs/` agar identik di `screna-mobile-app` dan `screna-pwa`.
Perlu disalin ke laporan Word:
- [ ] PAIM: Bab 5 (alur sinkronisasi dua arah Android <-> Pakar/Admin, editor `educationGuides` KB v2 & bobot `cfPakar`, paritas keselamatan G21-G23).
- [ ] PAB: Section Sinkronisasi Offline-First & Live KB (`SaveScreeningRequest.clinicalMetadata`, `KnowledgeBaseRepository.knowledgeBaseFlow`, rotasi token ubah sandi).

---

## Versi dokumen: 2026-12-30.1
Oleh: agen Antigravity atas permintaan Farrel
Repo kode terkait: screna-mobile-app@main, screna-pwa@main
Berubah:
- `TUGAS.md`: perbarui status T18, T19, T21, T22, T23, T24, dan T38 menjadi Selesai setelah sinkronisasi API Android <-> server `screna-pwa`, penegakan K3 (pembuatan & reset akun Pakar khusus Admin, wajib ganti sandi saat login pertama), koneksi 100% data riil untuk Ringkasan Pasien (`berbagi_hasil`) & versi KB live (`versi_kb`), serta overhaul UI Apple HIG Sky Medical Blue (Light & Dark Mode) pada portal web Admin dan Ahli Pakar.
- Sinkronisasi folder `docs/` agar `KEPUTUSAN.md`, `PRD_Screna.md`, `TUGAS.md`, dan `PERUBAHAN.md` identik di kedua repo (`screna-mobile-app` dan `screna-pwa`).
Perlu disalin ke laporan Word:
- [ ] PAIM: Bab 5 (tampilan portal web Admin & Ahli Pakar bertema Sky Medical Blue K15, alur K3 pembuatan akun Pakar oleh Admin).
- [ ] PAB: Section Integrasi Backend (`GET /api/home`, `notifikasi`, idempotensi `client_uuid`, kode berbagi `SCR-`).

---

## Versi dokumen: 2026-12-29.3
Oleh: agen Antigravity atas permintaan Farrel
Repo kode terkait: screna-mobile-app@fitur/T38-polish-android-k10 (menunggu sinkronisasi screna-pwa)
Berubah:
- `KEPUTUSAN.md`: tambah **K15** (ganti tema warna resmi dari Deep Medical Cyan K12 menjadi **Sky Medical Blue `#1D74D8`/`#318FE4` + Obsidian Ink `#181D24`**, *atmospheric sky header*, kartu Bento 2×2, sub-tile info, dan *Floating Pill Dock* 5 tab). K12 ditandai diganti oleh K15.
- `PRD_Screna.md`: perbarui tabel Design system mengikuti K15 (Sky Medical Blue + Obsidian Ink, Floating Pill Dock 5 tab).
Perlu disalin ke laporan Word:
- [ ] PAIM: Tabel 5.1 & bagian Design System (Sky Medical Blue K15).
- [ ] PAB: Section Tema & Komponen UI (`DESIGN_SYSTEM.md` K15).

---

## Versi dokumen: 2026-12-29.2
Oleh: agen Antigravity atas permintaan Farrel
Repo kode terkait: screna-mobile-app@fitur/T38-polish-android-k10 (menunggu sinkronisasi screna-pwa)
Berubah:
- `KEPUTUSAN.md`: tambah **K14** (tab navigasi ke-5 `Faskes` dengan penentuan lokasi 100% on-device GPS/manual, pratinjau peta OpenStreetMap native tanpa API key, 5 kategori faskes → Google Maps koordinat presisi, S5 tetap 1-klik IGD, S6 T2/T3 adaptif).
- `PRD_Screna.md`: perbarui F-6 (integrasi tab `Faskes` adaptif T2/T3), navigasi bawah 5 tab, dan tabel daftar layar/rute (`facilities`).
- `TUGAS.md`: perbarui rincian T44 mengikuti K13 & K14 (5 tab navigasi & layar Tab Faskes).
Perlu disalin ke laporan Word:
- [ ] PAIM: Bab 5 (navigasi 5 tab K14, fitur Lokasi & Faskes Terdekat).
- [ ] PAB: Section Daftar Layar & Rute (tambah rute `facilities` / `FacilityScreen`).

---

## Versi dokumen: 2026-12-29.1
Oleh: agen Antigravity atas permintaan Farrel
Repo kode terkait: screna-mobile-app@fitur/T38-polish-android-k10 (menunggu sinkronisasi screna-pwa)
Berubah:
- `KEPUTUSAN.md`: tambah **K13** (penyederhanaan alur skrining menjadi 4 tahap ringkas ~45–90 detik berbasis pedoman ACG/NICE/WGO/Rome IV/Alvarado/PPK FKTP/NHS 111: Subjek+Keluhan 1 layar, 1 Layar Fokus Red Flag G17–G23, 12 gejala inti tanpa duplikasi, 1 layar Durasi & Risiko penentu triase terfokus per jalur, struktur data-driven KB v2 untuk Ahli Pakar S9 & Admin S10).
- `PRD_Screna.md`: perbarui F-4 Alur Skrining, F-6 Aksi Faskes Terdekat adaptif triase (T2 Puskesmas/Klinik/RS; T3 Apotek untuk Oralit/konsultasi apoteker), F-9 Edukasi (20 modul: 5 profil penyakit diperkaya + 15 panduan praktis non-farmakologis siap KB v2), dan Tabel Jalur Pertanyaan mengikuti K13.
- `TUGAS.md`: perbarui status T16, T17, T36, T37, T38 (Android selesai) dan T42 (gambar ulang diagram Core Screening sesuai K13).
Perlu disalin ke laporan Word:
- [ ] PAIM: Bab 4 (alur 4 tahap ringkas K13, tabel 12 gejala inti & gerbang per jalur, tabel risiko penentu triase per jalur).
- [ ] PAB: Section layar skrining (4 langkah ringkas K13, riwayat alergi profil T38).

---

## Versi dokumen: 2026-12-21.3
Oleh: Rizky (disusun dengan bantuan Claude)
Repo kode terkait: screna-mobile-app@f00d1bd, screna-pwa@3c6381a
Berubah:
- Semua dokumen memakai nama Screna, termasuk nama teknis (paket `com.example.screna`, `ScrenaApi`, `ScrenaDatabase`, `ScrenaApp`, `SCRENA_*`, `@screna.id`, kode berbagi `SCR-`). K11 diperbarui; penggantian nama di kode menjadi tugas T45.
- Tulisan nama produk lama di gambar diganti Screna: diagram Login (`diagram/login-sistem.jpg`), mockup Masuk (Gambar 5.8 PAIM), dan wireframe PAB.
- Variabel skrip cek dokumen menjadi `SCRENA_SIBLING`.
Perlu disalin ke laporan Word:
- [x] PAIM dan PAB di `laporan/` sudah diperbarui.

---

## Versi dokumen: 2026-12-21.2
Oleh: Rizky (disusun dengan bantuan Claude)
Repo kode terkait: screna-mobile-app@f00d1bd, screna-pwa@6722cec
Berubah:
- Laporan PAIM bagian 5.3: mockup Figma lima layar utama pasien ditambahkan (Gambar 5.8 Masuk, 5.9 Beranda, 5.10 Peringatan Gawat Darurat, 5.11 Hasil Skrining, 5.12 Riwayat Skrining) dengan catatan bahwa mockup masih berwarna teal. Tabel 5.1 tetap mengikuti warna kode (K12).
- TUGAS T44 diperjelas: mockup Figma yang sudah ada perlu diperbarui (nama, warna, alur K10).
Perlu disalin ke laporan Word:
- [x] PAIM: Gambar 5.8–5.12 sudah masuk di `laporan/`.

---

## Versi dokumen: 2026-12-21.1
Oleh: Rizky (disusun dengan bantuan Claude)
Repo kode terkait: screna-mobile-app@f00d1bd, screna-pwa@6722cec
Berubah:
- Nama produk menjadi Screna (K11). File diganti nama: `PRD_Screna.md`, `laporan/*_Screna_Revisi.docx`, `referensi/Basis_Aturan_Klinis_Screna_v1.md`, `referensi/Saran_Perbaikan_Dokumen_Screna.md`. File dengan nama produk lama dihapus.
- PRD revisi 3: jalur pertanyaan per keluhan, faktor pemicu E01–E11, red flag G23, aturan R02d, R08b, R16/R17 diperluas, R21 (25 aturan), kasus uji TC25–TC30 (K10).
- Design system mengikuti kode: Deep Medical Cyan, Plus Jakarta Sans (K12). Nama kelas di PRD disamakan dengan kode (`ScrenaApp`, `ScreeningSyncWorker`, `ReminderWorker`, `KbSyncWorker`, `HybridScreeningEvaluator`).
- KEPUTUSAN K10–K12. TUGAS: status hasil pemeriksaan kode 2026-12-21 dan tugas baru T34–T44. Konflik `/pakar/daftar` dengan K3 dicatat di T18.
- `AGENTS.md`: nama Screna, red flag G17–G23, aturan K10–K12.
Perlu disalin ke laporan Word:
- [x] PAIM: Bab 1–5 (jalur, pemicu, G23, Tabel 4.5, 4.6, 4.11 baru, 25 aturan, TC25–TC30, design system, referensi Sampson 2006); tabel bagian 4 dinomori ulang.
- [x] PAB: nama Screna, layar Keluhan Utama/Pemicu, rute `screening/triggers/{sessionId}`, nama kelas sesuai kode, warna K12.

---

## Versi dokumen: 2026-12-20.1
Oleh: Rizky (disusun dengan bantuan Claude)
Repo kode terkait: screna-mobile-app@4c94c4a, screna-pwa@df91559
Berubah:
- Folder `docs/` dibuat dan disamakan di kedua repo: PRD revisi 2.1, KEPUTUSAN (K1–K9), TUGAS (T01–T33), diagram alur sistem, laporan PAIM dan PAB revisi, referensi Basis Aturan v1.0 dan Saran Perbaikan.
- PRD menyesuaikan nama teknis yang sudah ada di kode (K8): peran `dokter`, endpoint `/api/...`, tabel `profil_dokter`, `kode_otp`, `sesi_refresh`.
- `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, dan `scripts/cek-dokumen.sh` ditambahkan ke kedua repo.
Perlu disalin ke laporan Word:
- [x] PAIM dan PAB revisi sudah memuat nama teknis K8 (laporan di `laporan/` sudah diperbarui).
