# Log Keputusan Tim Screna

Keputusan terbaru mengalahkan isi PRD, diagram, dan laporan bila bertentangan. Tambahkan keputusan baru di bawah dengan nomor berikutnya. Jangan menghapus keputusan lama; tandai "Diganti oleh K…" bila sudah tidak berlaku.

Format: **Kxx · tanggal · status** lalu isi keputusan, dampak, dan sumber.

---

**K1 · 2026-12-20 · Berlaku**
Semua fitur di diagram alur sistem masuk rilis utama. Tidak ada lagi pembagian "Fase 1 offline tanpa akun" dan "Fase 2 platform".
Dampak: aplikasi Android memakai akun dan server; portal web dibangun pada rilis yang sama.

**K2 · 2026-12-20 · Berlaku**
Pasien hanya memakai aplikasi Android. Portal web hanya untuk admin dan ahli pakar (peran `dokter`).
Dampak: tidak ada halaman pasien di web; akun pasien yang login di web ditolak; akun dokter/admin yang login di Android ditolak (403) dan diarahkan ke portal web.

**K3 · 2026-12-20 · Berlaku**
Portal web tidak punya fitur pendaftaran. Akun admin pertama dibuat langsung di basis data lewat seeder, dengan kata sandi tetap disimpan sebagai hash. Admin membuat akun ahli pakar dari dashboard setelah mengecek STR, lalu menyerahkan email/username dan kata sandi secara langsung.
Dampak: halaman `/daftar` dan registrasi dokter di `POST /api/auth/register` dihapus (lihat T18–T20).

**K4 · 2026-12-20 · Berlaku**
Model sistem pakar hybrid: red flag (R01, R02, R02b, R02c) dan triase (R13–R20) deterministik; certainty factor hanya untuk peringkat dugaan (R03–R12).
Sumber: `referensi/Basis_Aturan_Klinis_Screna_v1.md`.

**K5 · 2026-12-20 · Berlaku**
Bentuk jawaban mengikuti jenis pertanyaan:
- Ya/Tidak untuk red flag dan tanda pasti.
- Frekuensi untuk G01, G09, G12.
- Gambar Bristol Stool Chart untuk G13.
- Suhu untuk G11.
- Intensitas 3 tingkat untuk G05–G08 dan G10.

Ambang dari WHO, Rome IV, definisi Montreal, dan CTCAE. Nilai 0,6 untuk jawaban "ringan" dan ambang 0,2 masih draf yang wajib divalidasi dokter.

**K6 · 2026-12-20 · Berlaku**
Pasien menjawab semua pertanyaan sampai habis sebelum hasil ditampilkan, termasuk bila sudah melaporkan red flag. Sejak red flag pertama, setiap layar menampilkan banner merah "Hubungi 119" dan tombol "Lewati sisa pertanyaan". Triase tetap T1.
Dampak: cabang "Early Exit T1" di diagram Core Screening tidak berlaku; mesin inferensi berjalan setelah semua jawaban terkumpul (lihat T05). Risiko penundaan dicatat di PRD.

**K7 · 2026-12-20 · Berlaku**
Layar Darurat S5 menampilkan dugaan beserta skor keyakinan (mis. "Curiga Apendisitis, keyakinan 90%") dan bagian "Jawaban Anda". Halaman hasil S6 juga punya "Jawaban Anda".

**K8 · 2026-12-20 · Berlaku**
Nama teknis yang sudah ada di kode dipertahankan, dan dokumen yang menyesuaikan kode. Contohnya: peran `dokter`, tabel `profil_dokter`, `kode_otp`, `sesi_refresh`, `percobaan_login`, endpoint `/api/...` tanpa `/v1`, kelas `ScrenaApi`, `SecureCipher`, `SettingsRepository`. Label antarmuka untuk peran `dokter` adalah "Ahli Pakar".
Dampak: jangan mengganti nama di kode hanya demi menyamakan istilah dokumen.

**K9 · 2026-12-20 · Berlaku**
Fitur yang sudah ada di kode dan sejalan dengan dokumen dipertahankan, jadi jangan dihapus:
- Validasi empat mata versi KB: dokter lain yang tidak ikut mengubah draf yang memvalidasi.
- Kode berbagi `SCR-…`.
- Penilaian ulang hasil di server dengan KB terbit.
- Cek keselamatan red flag sebelum memakai KB unduhan.
- Rotasi refresh token.

**K10 · 2026-12-21 · Berlaku**
Atas masukan dosen pembimbing, skrining memakai jalur pertanyaan per keluhan dan menanyakan faktor pemicu serta alergi:
- Pasien memilih satu keluhan utama (A dada/ulu hati, B BAB cair, C sulit BAB, D nyeri perut) sebelum red flag. Setiap jalur punya kalimat dan urutan pertanyaan sendiri, bukan templat.
- Red flag G17–G23 tetap ditanyakan di semua jalur. G23 baru: reaksi alergi berat setelah makan (bengkak bibir/lidah, sesak, pingsan) → R02d → T1.
- Gejala ditanyakan dari gejala kunci ke turunan; bila gejala kunci tidak ada, turunannya dilewati (gerbang) dan dicatat "tidak ditanyakan" (CF 0). Pertanyaan silang G16 tetap muncul.
- Satu layar centang pemicu 3 hari terakhir (E01–E10, antibiotik 3 bulan) dan riwayat alergi dari profil (E11). Pemicu hanya menaikkan dugaan atau triase, tidak pernah menurunkan, dan tidak membentuk dugaan sendirian. E09 (jam terakhir makan) hanya untuk ringkasan IGD.
- Aturan baru/diubah: R02d, R08b (G09 ∧ (E01 ∨ E03) → P03, CF 0,60), R16/R17 dengan E02 dan E05, R21 (E10 ∧ ¬E11 → T2). Total 25 aturan.
- P06 alergi/intoleransi makanan belum ditambahkan; menunggu validasi dokter (T43).
Dampak: diagram Core Screening digambar ulang (T42); KB, mesin, UI, dan DB menyusul (T34–T41).

**K11 · 2026-12-21 · Berlaku**
Nama produk adalah **Screna** di dokumen, antarmuka, dan kode. Semua dokumen di `docs/` sudah memakai Screna, termasuk nama teknis: paket `com.example.screna`, `ScrenaApplication`, `ScrenaApp`, `ScrenaApi`, `ScrenaDatabase`, email demo `@screna.id` dengan sandi lokal `Screna123!`, variabel lingkungan `SCRENA_*`, dan kode berbagi `SCR-…`.
Kode di kedua repo masih memakai nama produk lama sampai T45 selesai. Selama itu, untuk mencari di kode: ganti `Screna`/`screna`/`SCRENA_`/`SCR-` di nama dokumen dengan `Healio`/`healio`/`HEALIO_`/`HLO-`.

**K12 · 2026-12-21 · Diganti oleh K15**
Design system mengikuti kode (PR #9 `fitur/ui-redesign-cyan`, `ui/theme/DESIGN_SYSTEM.md`): Deep Medical Cyan (#08829F terang, #22D3EE gelap, gradien #0E7490 → #0891B2), font Plus Jakarta Sans, tema gelap, `ScrenaTheme`. Warna triase: T1 #C62828, T2 #B45309, T3 #047857. Rancangan teal dan Inter/Poppins di dokumen lama tidak berlaku. (Palet warna resmi diperbarui menjadi Sky Medical Blue + Obsidian Ink pada K15; tipografi Plus Jakarta Sans dan warna triase tetap dipertahankan.)

**K13 · 2026-12-29 · Berlaku**
Atas masukan dosen pembimbing untuk memangkas beban pertanyaan agar skrining awal lebih ringkas dan efisien (fokus pada triase penanganan, bukan diagnosis) tanpa mengurangi keselamatan klinis, alur K10 disempurnakan menjadi **4 tahap ringkas (~45–90 detik, 5–8 layar)** berbasis pedoman ACG 2022, NICE CG184, WGO/WHO, Rome IV, Alvarado/AIR, NIAID/FAAN, Kemenkes PPK FKTP, dan NHS 111 / IEC 62366:
- **Langkah 1 (Subjek + Keluhan Utama, 1 layar):** toggle subjek (*Diri sendiri* default memakai profil / *Keluarga*) digabung di atas pilihan 1 dari 4 keluhan utama + panduan anatomi.
- **Langkah 2 (Tanda Bahaya, 1 Layar Fokus):** seluruh 6 tanda bahaya (`G17–G21, G23`) + `G22` kondisional (perempuan 12–50 thn) ditampilkan dalam 1 layar kontras tinggi terurut sesuai jalur keluhan, dengan tombol konfirmasi penyangkalan eksplisit (*"Tidak ada satu pun tanda bahaya di atas, Lanjutkan"*). Bila ≥ 1 dicentang, banner 119 (K6) dan tombol *"Segera Lihat Panduan IGD"* langsung aktif; opsi lanjut detail gejala untuk catatan IGD tetap tersedia.
- **Langkah 3 (Gejala Inti Adaptif, 2–5 layar):** 16 gejala lama diringkas menjadi **12 gejala inti** tanpa duplikasi (`G02+G03+G04` jadi 1 pertanyaan refluks/asam naik; `G06+G07+G08` jadi 1 pertanyaan kontekstual per jalur; `G14+G07` di konstipasi). Pembuka redundan Jalur A dihapus (hanya Jalur D yang memakai peta lokasi nyeri). Pertanyaan silang keselamatan `G16` (dan `G15` bila Ya) tetap wajib di jalur A, B, D.
- **Langkah 4 (Durasi & Faktor Risiko Penentu Triase, 1 layar dinamis):** menggabungkan `Context` dan `Triggers` dengan chip durasi (`F01`) sesuai ambang jalur, kelompok rentan ringkas (`F02`, usia `<5`/`≥60` otomatis), dan hanya 2–4 item risiko penentu triase (`F03`, `F04`, `E02`, `E05`, `E10`). Pemicu gaya hidup yang tidak mengubah triase (`E06/E07`) cukup disajikan di tab Edukasi. Riwayat alergi (`E11`) otomatis diambil dari profil pasien (`T38`), dan jam terakhir makan (`E09`) hanya tampil kondisional bila ada indikasi nyeri kanan bawah / IGD. Keluhan tambahan menjadi tombol opsional di bagian bawah Langkah 4.
- **Data-driven untuk Pakar & Admin:** struktur `pathways` (urutan, gerbang `showIf`, chip durasi, prioritas red flag), `answerType`, `options` (`cfUser`), `questionsByPathway`, dan `cfPakar` dimodelkan sebagai field opsional pada `kb/knowledge_base.json` v2 sehingga Ahli Pakar (S9) dan Admin (S10) dapat mengelola pertanyaan secara langsung tanpa update APK Android.
Dampak: diagram Core Screening (T42), mockup Figma (T44), serta skema KB v2 & Editor KB di `screna-pwa` (T34, T35, T39, T40) mengikuti K13.

**K14 · 2026-12-29 · Berlaku**
Navigasi bawah aplikasi Android pasien diperluas menjadi **5 tab utama** (`Beranda`, `Riwayat`, `Faskes`, `Edukasi`, `Profil`) dengan menghadirkan tab khusus **Lokasi & Faskes** (`facilities`):
- **Alur 3 langkah terstruktur:** (1) pengguna menentukan lokasinya di perangkat lewat **GPS** (`ACCESS_FINE_LOCATION`/`ACCESS_COARSE_LOCATION` kontekstual) atau **pencarian kecamatan/kota manual + chip kota cepat**; (2) setelah lokasi didapat, muncul **pratinjau peta jalan visual OpenStreetMap** (tile raster native tanpa WebView dan tanpa API key Google Cloud, dengan kontrol zoom + fallback offline elegan) beserta detail alamat & koordinat; (3) di bawah peta tampil **5 pilihan fasilitas kesehatan** (`IGD 24 Jam`, `Puskesmas`, `Klinik Dokter`, `Rumah Sakit`, `Apotek`) yang membuka Google Maps native pada koordinat presisi (`geo:lat,lng?q=...`) dengan fallback 3 lapis.
- **Privasi UU PDP:** koordinat lokasi diproses 100% di perangkat dan **tidak pernah** dikirim atau disimpan ke server Screna.
- **Keselamatan klinis adaptif triase:**
  - Layar darurat **S5 (`T1`)** tetap **1-klik langsung ke Google Maps IGD** tanpa singgah ke tab Faskes dan tanpa opsi Apotek.
  - Layar hasil **S6 (`T2`/`T3`)** mengarahkan ke tab `Faskes` dengan konteks triase aktif (`T2` menyorot Puskesmas/Klinik/RS; `T3` menyorot Apotek dengan keterangan aman non-obat untuk Oralit/termometer/konsultasi apoteker) sekaligus tetap menyediakan pintasan langsung ke Google Maps.
  - Kartu *Cari Fasilitas Kesehatan Terdekat* di Beranda (`S3`) langsung membuka tab `Faskes`.
Dampak: PRD (F-6, navigasi 5 tab, rute `facilities`), mockup Figma (T44), dan unit test (`FacilityViewModelTest`).

**K15 · 2026-12-29 · Berlaku**
Menggantikan palet warna K12 (Deep Medical Cyan) menjadi **Sky Medical Blue + Obsidian Ink** untuk keseluruhan produk Screna (aplikasi Android pasien dan nantinya portal web Admin & Ahli Pakar):
- **Palet utama:** Primary Sky Blue `#1D74D8` (terang, kontras 4,68:1 vs putih, WCAG AA) / `#58AEFF` (gelap, 8,41:1, WCAG AAA), Signature Sky Hero `#2886E6 → #53AAF7`, Atmospheric Sky Mist `#CFE7FF → #EAF4FF → #F5F9FE` (terang) / `#132C4B → #0E1D31 → #0B121C` (gelap), serta **Obsidian Ink `#181D24`** untuk tombol CTA berkarakter dan *Floating Pill Bottom Navigation* 5 tab dengan indikator aktif `#318FE4`.
- **Bahasa visual anti-AI-slop:** full-bleed Sky Hero & *atmospheric sky mist* edge-to-edge di belakang status bar, kartu **Bento 2×2** menyatu dengan garis rambut tipis & panah `↗`, sub-tile info sejajar (`#F1F6FD`), baris 3 mini-statistik, dan *search bar* kapsul putih.
- **Klinis & tipografi tetap:** font lokal Plus Jakarta Sans (4 weight) dan warna triase klinis (T1 `#C62828`, T2 `#B45309`, T3 `#047857`) tidak berubah. Ikon launcher adaptif, Splash Screen, dan header PDF ikut diselaraskan ke Sky Medical Blue.
Dampak: `ui/theme/DESIGN_SYSTEM.md`, PRD (bagian Design system), mockup Figma (T44), dan tema portal web `screna-pwa`.
