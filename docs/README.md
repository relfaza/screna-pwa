# Dokumen Proyek Healio

Folder `docs/` ini **identik** di kedua repo (`screna-mobile-app` dan `screna-pwa`). Siapa pun yang mengubah isinya, manusia atau agen AI, wajib menyalin perubahan yang sama ke repo satunya di hari yang sama. Setelah itu jalankan `bash scripts/cek-dokumen.sh` dari salah satu repo.

## Isi

| File | Fungsi | Siapa yang memperbarui |
| --- | --- | --- |
| `PRD_Healio.md` | Sumber kebenaran perilaku: fitur, alur, layar, aturan klinis, API, kasus uji | Siapa pun yang mengubah perilaku sistem |
| `KEPUTUSAN.md` | Log keputusan tim (K1, K2, …). Keputusan terbaru mengalahkan isi dokumen lain | Siapa pun, setelah keputusan disepakati tim |
| `TUGAS.md` | Daftar tugas dan selisih antara dokumen dan kode, beserta penanggung jawab dan status | Penanggung jawab tugas |
| `PERUBAHAN.md` | Catatan perubahan dokumen dengan nomor versi, termasuk daftar hal yang harus disalin ke laporan Word | Siapa pun yang mengubah `docs/` |
| `diagram/` | Enam diagram alur sistem buatan tim (gambar) | UI/UX dan Documentation lead |
| `laporan/` | Laporan Final Project PAIM dan Project Preparation PAB (.docx) untuk dikumpulkan | Documentation lead |
| `referensi/` | Basis Aturan Klinis v1.0 dan Saran Perbaikan (versi Markdown dari dokumen Word) | Referensi saja, jangan diubah |

## Nomor versi dokumen

Baris pertama entri teratas `PERUBAHAN.md` berbentuk `Versi dokumen: TTTT-BB-HH.n` (contoh `2026-12-20.2`). Naikkan nomor ini setiap kali `docs/` berubah. Skrip `cek-dokumen.sh` membandingkan nomor ini di kedua repo.

## Laporan Word

Agen AI tidak mengedit file `.docx`. Bila perubahan kode atau PRD perlu masuk ke laporan, tulis di bagian **"Perlu disalin ke laporan Word"** pada entri `PERUBAHAN.md`. Documentation lead yang memperbarui `.docx`, lalu mencentang item tersebut.
