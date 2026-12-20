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

## Versi dokumen: 2026-12-20.1
Oleh: Rizky (disusun dengan bantuan Claude)
Repo kode terkait: screna-mobile-app@4c94c4a, screna-pwa@df91559
Berubah:
- Folder `docs/` dibuat dan disamakan di kedua repo: PRD revisi 2.1, KEPUTUSAN (K1–K9), TUGAS (T01–T33), diagram alur sistem, laporan PAIM dan PAB revisi, referensi Basis Aturan v1.0 dan Saran Perbaikan.
- PRD menyesuaikan nama teknis yang sudah ada di kode (K8): peran `dokter`, endpoint `/api/...`, tabel `profil_dokter`, `kode_otp`, `sesi_refresh`.
- `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, dan `scripts/cek-dokumen.sh` ditambahkan ke kedua repo.
Perlu disalin ke laporan Word:
- [x] PAIM dan PAB revisi sudah memuat nama teknis K8 (laporan di `laporan/` sudah diperbarui).
