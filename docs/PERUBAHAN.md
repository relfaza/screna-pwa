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
