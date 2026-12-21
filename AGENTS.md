# AGENTS.md — Screna (screna-pwa)

Instruksi untuk semua agen AI (Antigravity, Gemini CLI, Cursor, Codex, GitHub Copilot, Claude Code, dll.) dan anggota tim. Baca sampai habis sebelum mengubah apa pun. Jawab pengguna dalam bahasa Indonesia.

## 1. Proyek ini
Screna adalah sistem skrining awal 5 gangguan pencernaan (P01 GERD, P02 Gastritis/Dispepsia, P03 Diare akut, P04 Konstipasi, P05 Apendisitis akut) yang menghasilkan triase T1 Gawat Darurat / T2 Konsultasi Dokter / T3 Perawatan Mandiri. Mesinnya sistem pakar forward chaining **hybrid**: red flag dan triase deterministik, certainty factor (CF) hanya untuk peringkat dugaan. Screna alat skrining dan edukasi, **bukan diagnosis**, dan tidak merekomendasikan obat.

Satu proyek, dua repo. Clone keduanya bersebelahan:
```
folder-kerja/
├─ screna-mobile-app/   Android Kotlin + Compose (com.example.screna), KHUSUS PASIEN
└─ screna-pwa/          Server API Elysia (Bun/Node) + PostgreSQL/PGlite + portal web Svelte, KHUSUS ADMIN & DOKTER ("Ahli Pakar")
```
Aplikasi Android butuh server `screna-pwa` menyala karena akun, riwayat, dan berbagi ada di server.

## 2. Wajib setiap mulai kerja
1. `git pull` di **kedua** repo.
2. Jalankan `bash scripts/cek-dokumen.sh` (Windows: Git Bash). Bila `docs/` atau `kb/` beda antar repo, berhenti dan beri tahu pengguna, lalu samakan dulu: versi dokumen yang lebih baru di `docs/PERUBAHAN.md` yang menang.
3. Baca `docs/TUGAS.md` (tugas, penanggung jawab, status), `docs/KEPUTUSAN.md`, lalu bagian `docs/PRD_Screna.md` yang relevan dengan tugas.

## 3. Urutan sumber kebenaran
1. `docs/KEPUTUSAN.md`: keputusan terbaru menang.
2. `docs/PRD_Screna.md`: perilaku, alur, layar, aturan klinis, API, kasus uji.
3. `docs/diagram/`: alur sistem. Cabang early-exit di diagram Core Screening sudah diganti K6.
4. Kode yang sudah ada: sumber **nama teknis** (tabel, kolom, endpoint, kelas). Jangan mengganti nama yang sudah jalan hanya demi istilah dokumen (K8).
5. `docs/laporan/*.docx`: turunan untuk tugas kuliah, bukan acuan.

Bila kode berbeda dengan PRD, itu tugas (cari atau tambahkan di `TUGAS.md`), bukan alasan mengubah PRD diam-diam. Bila PRD tampak salah, tanyakan ke pengguna, lalu catat keputusannya di `KEPUTUSAN.md`.

## 4. Aturan yang tidak boleh dilanggar
- Red flag (G17–G23) selalu ditanyakan untuk setiap jalur, tepat setelah pasien memilih keluhan utama (K10), deterministik, prioritas 1, dan selalu menghasilkan T1. Red flag dan triase **tidak boleh** memakai CF.
- K10: pertanyaan gejala mengikuti jalur keluhan A–D dengan gerbang. Gerbang hanya boleh melewati gejala turunan, tidak pernah red flag. Faktor pemicu (E01–E11) hanya boleh menaikkan dugaan atau triase, tidak pernah menurunkan, dan tidak pernah membentuk dugaan sendirian.
- Urgensi tertinggi selalu dipakai (T1 > T2 > T3). Uji regresi wajib lulus: sensitivitas red flag 100%, akurasi triase ≥ 90%.
- K6: red flag tidak menghentikan pertanyaan. Setelah red flag pertama, banner "Hubungi 119" dan tombol "Lewati sisa pertanyaan" tampil di setiap layar.
- Tidak ada rekomendasi obat atau dosis. Setiap hasil berlabel "bukan diagnosis".
- Pasien hanya di Android. Portal web tanpa pendaftaran dan tanpa fitur pasien. Akun dokter/admin ditolak di Android (403); akun pasien ditolak di web.
- `kb/*.json` identik di kedua repo. Isi klinis berubah hanya lewat versi baru: draf → uji regresi → validasi dokter lain (empat mata) → publikasi admin. Naikkan `version`.
- Jangan commit rahasia (`.env`, kunci, token). Jangan menaruh kata sandi teks asli di seed atau basis data; selalu hash.
- Data kesehatan hanya dibagikan dengan persetujuan eksplisit. Aksi penting dicatat di log audit (UU PDP No. 27/2022).
- Teks antarmuka berbahasa Indonesia yang mudah dipahami orang awam.
- Nama produk adalah **Screna** (K11), juga untuk nama teknis di dokumen (`com.example.screna`, `ScrenaApi`, `ScrenaDatabase`, `ScrenaApp`, `SCRENA_*`, `@screna.id`, `SCR-`). Sampai T45 selesai, kode masih memakai nama lama: untuk mencari di kode, ganti `Screna`/`screna`/`SCRENA_`/`SCR-` dengan `Healio`/`healio`/`HEALIO_`/`HLO-`. Kelas dan berkas baru langsung memakai Screna.
- Warna, font, dan komponen mengikuti `ui/theme/DESIGN_SYSTEM.md` di repo Android (K12: Deep Medical Cyan, Plus Jakarta Sans).
- Jangan menghapus fitur yang dilindungi K9: validasi empat mata, kode `SCR-…`, penilaian ulang di server, cek keselamatan KB, rotasi refresh token.

## 5. Protokol sinkron dokumen (wajib)
Perubahan kode yang menyentuh hal di bawah harus disertai perubahan dokumen **di commit/PR yang sama**:

| Bila kamu mengubah… | Perbarui juga… |
| --- | --- |
| alur, layar, rute, navigasi | PRD (Kebutuhan fungsional; Daftar layar dan rute), lalu tambah tugas "gambar ulang diagram …" di TUGAS.md |
| aturan, gejala, fakta, CF, tipe jawaban | `kb/*.json` di **kedua** repo, PRD (Sistem pakar), kasus uji, `kb/regression_cases.json` |
| endpoint API atau bentuk request/response | PRD (API) dan klien/server di repo satunya (PR berpasangan, sebutkan PR pasangannya) |
| skema basis data | PRD (Data server) |
| keputusan produk/desain | `KEPUTUSAN.md`, nomor K berikutnya |
| progres tugas | `TUGAS.md` (Status, PR/commit) |

Setelah itu:
1. Tambah entri di `docs/PERUBAHAN.md`: naikkan "Versi dokumen" dan isi daftar "Perlu disalin ke laporan Word".
2. Salin folder `docs/` yang sama ke repo satunya.
3. Jalankan `bash scripts/cek-dokumen.sh`.

Agen tidak mengedit `.docx`; Documentation lead yang memperbaruinya berdasarkan entri tersebut.

## 6. Menjalankan (repo ini: server + portal web)
1. `npm install`. Salin `.env.example` ke `.env`, lalu ganti `SCRENA_JWT_SECRET` bila dipakai di luar komputer lokal.
2. PostgreSQL opsional: `docker compose up -d`. Tanpa itu server memakai PGlite di `./data/pglite`.
3. Pengembangan:
   - `npm run dev:api` (Bun) atau `npm run dev:api:node` untuk API di :3000.
   - `npm run dev:web` untuk Vite di :5173 (proxy `/api` dan `/kb` ke :3000).
4. Produksi lokal: `npm run build`, lalu `npm start`.
5. Pemeriksaan: `npm run test:node` (atau `npm test` dengan Bun), `npm run typecheck`, `npm run check`.
6. Akun demo (lokal saja, sandi `Screna123!`): `sari@screna.id` (dokter terverifikasi), `hendra@screna.id` (dokter menunggu verifikasi), `admin@screna.id`.
7. Aplikasi Android teman setim butuh server ini menyala: emulator memakai `http://10.0.2.2:3000/`.

## 7. Struktur dan konvensi (repo ini)
- `shared/`: kode isomorfik untuk server, web, dan tes. `forwardChainingEngine.ts` adalah mesin acuan; port Kotlin di `screna-mobile-app` harus identik. `clinicalVignettes.ts` berisi kasus uji dan `runRegressionSuite()`.
- `server/`: `routes/` (auth, screening, sharing, admin, kb), `services/`, `db/schema.pg.sql` (sumber nama tabel), `db/seed.ts`.
- `src/`: Svelte 5 dengan router hash. Halaman: Login, Home, Admin, DoctorInbox, DoctorShare, KbVersions, KbVersion, Profile. `Register.svelte` dijadwalkan dihapus (T18, K3).
- `tests/suite.ts` adalah satu sumber tes, dijalankan oleh Bun dan Node.
- Setelah mengubah aturan atau vignette: jalankan `npm run export:cases`, lalu salin `kb/` (termasuk `regression_cases.json`) ke `screna-mobile-app/kb/`.
- Perubahan skema: tambahkan dengan pola `ALTER TABLE … ADD COLUMN IF NOT EXISTS` di `schema.pg.sql` agar database lama tetap jalan.
- Endpoint baru di bawah prefix `/api`, mengikuti gaya penamaan yang sudah ada (bahasa Indonesia untuk kolom DB, camelCase untuk JSON).

## 8. Git
- Branch: `fitur/T05-red-flag-lanjut`, `perbaikan/…`, `dok/…`. Usahakan lewat pull request, jangan langsung ke `main`.
- Pesan commit: bahasa Indonesia, kalimat perintah singkat, diawali ID tugas, misalnya `T05: hapus early-stop red flag`.
- Sebelum push: tes lulus, `cek-dokumen.sh` bersih, `TUGAS.md` dan `PERUBAHAN.md` sudah diperbarui.
- Jangan force-push ke `main` atau menulis ulang riwayat bersama.

## 9. Definisi selesai
Sebuah pekerjaan dianggap selesai bila:
- Kode dan tes lulus.
- Dokumen terkait diperbarui (bagian 5).
- `docs/` dan `kb/` sama di kedua repo.
- Tidak ada rahasia yang ikut ter-commit.
- Status di `TUGAS.md` sudah diperbarui.

Bila ragu atau keputusannya menyangkut keselamatan klinis, tanyakan ke pengguna dulu.
