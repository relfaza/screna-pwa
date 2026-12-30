# PRD Screna

Dec 21, 2026 · @Rizky · Revisi 3 (nama produk Screna; jalur pertanyaan per keluhan, faktor pemicu makanan/aktivitas, dan alergi sesuai masukan dosen; design system mengikuti kode)

## Ringkasan produk

Screna adalah sistem skrining awal lima gangguan pencernaan (GERD, gastritis, diare akut, konstipasi, apendisitis akut) yang mengarahkan pasien ke salah satu dari tiga tingkat triase. Sistem terdiri atas tiga bagian:

1. **Aplikasi Android untuk pasien** (satu-satunya kanal pasien): akun, skrining, hasil, riwayat, edukasi, dan berbagi ringkasan ke ahli pakar.
2. **Backend API** (REST `/api`, Elysia.js di Bun/Node + PostgreSQL 16 dengan fallback PGlite, satu repo dengan portal web): autentikasi, riwayat skrining, berbagi berbasis token, notifikasi, dan basis pengetahuan berversi.
3. **Portal web khusus Admin dan Ahli Pakar (dokter)**: tanpa fitur pendaftaran dan tanpa fitur pasien.

Mesin inferensi berjalan di perangkat (on-device) dengan model **hybrid**: aturan red flag dan triase bersifat deterministik, sedangkan peringkat dugaan kondisi memakai **Certainty Factor (CF)**. Pertanyaan disusun per keluhan utama, dan selain gejala juga menanyakan faktor pemicu seperti makanan, aktivitas terakhir, dan alergi. Pasien menjawab seluruh pertanyaan skrining sampai selesai. Setelah itu sistem menampilkan rekomendasi beserta daftar jawaban yang mendasarinya, sehingga alasan diarahkan ke IGD, dokter, atau perawatan mandiri terlihat jelas. Screna adalah alat skrining dan edukasi, bukan alat diagnosis. Screna tidak meresepkan obat dan tidak memiliki fitur rehabilitasi.

PRD ini menyatukan laporan Final Project PAIM, Project Preparation PAB, enam diagram alur sistem (Login, Beranda, Core Screening, Riwayat & Berbagi, Profil & Edukasi, Login Admin), Basis Aturan Klinis Screna v1.0, dan dokumen Saran Perbaikan. Bila sumber-sumber ini saling bertentangan, urutan acuannya adalah: keputusan tim 20 Des 2026, lalu diagram alur sistem, lalu Basis Aturan v1.0, lalu dokumen lain.

| Atribut | Nilai |
| --- | --- |
| Nama aplikasi | Screna |
| Tagline | Skrining awal gangguan pencernaan untuk mengenali tanda bahaya dan menentukan tindakan yang tepat. |
| Aplikasi pasien | Android (Kotlin, Jetpack Compose), package com.example.screna |
| Portal web | Admin dan Ahli Pakar, desktop 1440 × 1024 px |
| Backend + portal web | Svelte 5 + Vite, Elysia.js (Bun/Node), PostgreSQL 16 (fallback PGlite), REST API `/api` |
| Repositori Android | [github.com/relfaza/screna-mobile-app](https://github.com/relfaza/screna-mobile-app) |
| Repositori web + server | [github.com/relfaza/screna-pwa](https://github.com/relfaza/screna-pwa) (wajib dijalankan dulu saat menguji aplikasi di emulator, karena akun dan riwayat tersimpan di server) |
| Tim | Kelompok Pitipiwpiw, 5 anggota |
| Mata kuliah | Pengembangan Aplikasi Informatika Medis (PAIM) dan Mobile Application Development (PAB) |

### Keputusan tim (20–21 Des 2026)

| No | Keputusan | Dampak |
| --- | --- | --- |
| K1 | Semua fitur di diagram alur sistem masuk rilis utama (tidak ada lagi pembagian Fase 1 offline tanpa akun dan Fase 2 platform). | Aplikasi Android memakai akun dan backend. Portal web dibangun pada rilis yang sama. |
| K2 | Pasien hanya memakai aplikasi Android. Web hanya untuk Admin dan Ahli Pakar. | Tidak ada halaman pasien di web. Pasien yang mencoba login di web ditolak. |
| K3 | Web tidak memiliki fitur daftar akun. Akun admin pertama dibuat langsung di basis data. Admin membuat akun Ahli Pakar dari dashboard, lalu menyerahkan email/username dan kata sandinya secara langsung kepada ahli pakar. | Verifikasi STR dilakukan admin sebelum membuat akun. Registrasi dokter mandiri dihapus. |
| K4 | Model sistem pakar hybrid: red flag (R01–R02c) dan triase (R13–R20) deterministik; CF hanya untuk peringkat dugaan (R03–R12). | CF dihapus dari daftar non-tujuan. Kolom CF ditambahkan ke basis data. |
| K5 | Bentuk jawaban mengikuti jenis pertanyaan (Ya/Tidak, frekuensi, Bristol Stool Chart, suhu, intensitas 3 tingkat), dengan ambang dari WHO, Rome IV, definisi Montreal, dan CTCAE. | Tabel gejala memuat tipe jawaban dan konversi ke CF_user. |
| K6 | Pasien menjawab semua pertanyaan sampai habis, baru diberi hasil, termasuk bila ada red flag. | Diagram Core Screening perlu diubah (cabang *early exit*). Risiko keselamatan dicatat dan dimitigasi. |
| K7 | Layar Darurat S5 menampilkan dugaan beserta skor keyakinan (mis. "Curiga Apendisitis, keyakinan 90%") dan daftar jawaban pasien. | S5 dan S6 sama-sama punya bagian "Jawaban Anda". |
| K8 | Nama teknis yang sudah ada di kode (peran `dokter`, tabel `profil_dokter`, `kode_otp`, `sesi_refresh`, endpoint `/api/...`) dipertahankan. Dokumen menyesuaikan kode; label antarmuka tetap "Ahli Pakar". | Tidak ada penggantian nama di kode hanya demi menyamakan istilah dokumen. |
| K9 | Fitur yang sudah ada di kode dan sejalan dengan dokumen dipertahankan: validasi empat mata versi KB, kode berbagi `SCR-…`, penilaian ulang hasil di server dengan KB terbit, cek keselamatan sebelum memakai KB unduhan. | Dicatat di PRD agar tidak dihapus oleh agen atau anggota tim. |
| K10 | Skrining memakai jalur pertanyaan per keluhan utama (A dada/ulu hati, B BAB cair, C sulit BAB, D nyeri perut), faktor pemicu makanan/aktivitas (E01–E09), dan alergi/intoleransi (red flag G23, E10, E11, R21). Gejala ditanyakan mulai dari gejala kunci; turunannya dilewati bila gejala kunci tidak ada. Pemicu hanya boleh menaikkan skor atau triase, tidak pernah menurunkan. | Basis aturan menjadi 25 aturan; kasus uji TC25–TC30; diagram Core Screening digambar ulang. |
| K11 | Nama produk adalah **Screna** untuk dokumen, antarmuka, dan kode. Dokumen sudah memakai nama Screna, termasuk nama teknis (paket `com.example.screna`, `ScrenaApi`, `ScrenaDatabase`, `ScrenaApp`, email demo `@screna.id`, variabel `SCRENA_*`, kode berbagi `SCR-`). Penggantian nama di kode dikerjakan lewat T45. | Semua dokumen dan nama file memakai Screna. |
| K12 | Design system mengikuti kode: Deep Medical Cyan (`#08829F` terang, `#22D3EE` gelap), font Plus Jakarta Sans, tema gelap adaptif. Acuan rinci: `app/src/main/java/com/example/screna/ui/theme/DESIGN_SYSTEM.md`. | Tabel design system di PRD dan PAIM diperbarui. |

### Latar belakang masalah

1. Keluhan ringan dan berbahaya sulit dibedakan. Nyeri maag dapat terasa mirip nyeri awal apendisitis, sehingga orang terlambat ke IGD atau sebaliknya datang ke IGD untuk keluhan ringan.
2. Tanda bahaya sering terlewat. Muntah darah, BAB hitam, dan dehidrasi berat tidak dikenali orang awam sebagai kondisi gawat darurat. Nyeri dada akibat serangan jantung dapat disangka heartburn, dan mulas atau muntah setelah makan yang disertai bengkak bibir atau sesak bisa merupakan reaksi alergi berat (anafilaksis).
3. Pemicu keluhan jarang ditelusuri. Keluhan pencernaan sering dipicu makanan, air, kebiasaan makan, aktivitas, obat, atau alergi, padahal riwayat paparan ini dianjurkan ditanyakan pada setiap pasien diare (Shane dkk., 2017).
4. Informasi daring tidak terstruktur. Hasil pencarian tidak menimbang kombinasi gejala, durasi, dan faktor risiko.
5. Swamedikasi keliru. Contohnya obat pencahar pada nyeri perut kanan bawah yang justru memperburuk kondisi.
6. Riwayat keluhan tidak terdokumentasi, sehingga anamnesis di dokter kurang efisien.

GERD dialami sekitar 14% populasi dunia (Nirwan dkk., 2020). Diare adalah penyebab kematian ketiga terbanyak pada anak usia 1 sampai 59 bulan (WHO, 2024). Apendisitis akut adalah kegawatdaruratan bedah yang harus segera ditangani (Di Saverio dkk., 2020).

## Tujuan dan metrik keberhasilan

Tujuan utama Screna adalah tidak ada satu pun kasus gawat darurat yang terlewat (sensitivitas red flag 100%), sambil mengarahkan keluhan ringan ke perawatan mandiri.

### Tujuan produk

1. Menyediakan skrining awal mandiri untuk lima gangguan pencernaan berbasis aturan yang divalidasi dokter.
2. Mendeteksi tanda bahaya (G17–G23) di tahap paling awal, menampilkan tombol 119 yang selalu terlihat begitu tanda bahaya dilaporkan, dan menetapkan triase Gawat Darurat pada hasil.
3. Menentukan urgensi dalam tiga tingkat triase: Gawat Darurat (T1), Perlu Konsultasi Dokter (T2), Perawatan Mandiri & Pemantauan (T3).
4. Memeringkat dugaan kondisi dengan skor keyakinan (CF), mengenali faktor pemicu (makanan, aktivitas, obat, alergi), dan menjelaskan alasannya lewat daftar jawaban dan aturan yang terpicu.
5. Memberikan edukasi perawatan mandiri non-farmakologis dan informasi kapan harus mencari pertolongan medis.
6. Menyimpan riwayat skrining (lokal dan server) dan memungkinkan berbagi ringkasan ke ahli pakar atas persetujuan eksplisit, dengan masa berlaku dan dapat dicabut.
7. Menyediakan portal web bagi Ahli Pakar dan Admin untuk meninjau ringkasan, memvalidasi aturan dan bobot CF, serta menerbitkan versi basis pengetahuan secara terkendali.

### Metrik keberhasilan

| Metrik | Target | Cara ukur |
| --- | --- | --- |
| Sensitivitas red flag | 100% | Semua vignette gawat darurat menghasilkan T1 |
| Akurasi triase | ≥ 90% | Keluaran sistem dibanding kesimpulan pakar pada minimal 30 vignette klinis (6 per penyakit) |
| Akurasi dugaan kondisi | Dilaporkan terpisah | Vignette yang sama; dugaan peringkat 1 dibanding kesimpulan pakar |
| Waktu skrining | ≤ 4 menit; satu keluhan 16–19 layar, dua keluhan ≤ 25 layar | Log durasi sesi (semua pertanyaan dijawab sampai habis, K6) |
| Kegunaan (SUS) | Skor ≥ 68 | 10 sampai 20 responden masyarakat umum |
| Kasus uji TC01 sampai TC30 | Semua lulus | ForwardChainingEngineTest, CertaintyFactorTest, AuthViewModelTest, uji API |

Rumus akurasi:

```latex
\text{Akurasi} = \frac{\text{kasus yang keluarannya sesuai kesimpulan pakar}}{\text{seluruh kasus uji}} \times 100\%
```

### Non-tujuan

- Memberikan diagnosis medis pasti.
- Meresepkan atau merekomendasikan dosis obat.
- Fitur rehabilitasi.
- Telemedisin atau konsultasi daring real-time.
- Integrasi rekam medis elektronik, hasil laboratorium, atau pencitraan.
- Machine learning atau probabilitas statistik sebagai dasar keputusan. CF hanya dipakai untuk memeringkat dugaan; red flag dan triase tidak memakai CF.
- Aplikasi pasien di web atau iOS.
- Pendaftaran akun mandiri di portal web.

## Target pengguna dan persona

Pengguna utama adalah masyarakat umum berusia 17 tahun ke atas yang memakai aplikasi Android, termasuk orang tua yang melakukan skrining untuk anak atau anggota keluarga. Ahli Pakar dan Admin hanya memakai portal web.

| Peran | Siapa | Kanal | Cara mendapat akun | Hak akses | Batasan |
| --- | --- | --- | --- | --- | --- |
| Pasien / masyarakat umum | Dewasa ≥ 17 tahun, mahasiswa perantau, orang tua yang mendampingi anak | Aplikasi Android saja | Daftar mandiri di aplikasi + verifikasi OTP | Skrining untuk diri sendiri atau anggota keluarga, hasil, edukasi, riwayat milik sendiri, unduh PDF, beri dan cabut izin berbagi, kelola profil, hapus akun | Tidak bisa login di web; tidak melihat data pengguna lain; tidak mengubah basis pengetahuan |
| Ahli Pakar (dokter) | Dokter umum atau spesialis dengan STR yang sudah dicek admin | Portal web saja | Dibuatkan admin; kredensial diserahkan langsung | Melihat ringkasan yang dibagikan selama izin berlaku, memberi catatan tindak lanjut, mengusulkan dan memvalidasi aturan, gejala, bobot CF, dan konten edukasi, melihat statistik anonim | Tidak bisa login di aplikasi Android; tidak mempublikasikan versi basis pengetahuan; tidak membuat akun |
| Admin | Pengelola sistem | Portal web saja | Akun pertama dibuat langsung di basis data (seeder); admin berikutnya dibuat oleh admin | Membuat, mengubah, menonaktifkan, dan mereset kata sandi akun ahli pakar; melihat status akun pasien; menjalankan uji regresi dan menerbitkan versi basis pengetahuan; statistik agregat anonim; log audit | Tidak membaca jawaban skrining pasien yang teridentifikasi; tidak mengubah isi klinis tanpa validasi ahli pakar |

Hak akses mengikuti Role-Based Access Control dengan prinsip least privilege. Nilai peran di basis data: `pasien`, `dokter`, `admin`. Label di antarmuka untuk peran `dokter` adalah "Ahli Pakar". Guard peran diterapkan di dua sisi:

- API mobile hanya menerima akun berperan pasien. Akun pakar/admin ditolak dengan HTTP 403 dan diarahkan ke portal web.
- Portal web hanya menerima akun pakar/admin. Akun pasien ditolak dengan pesan "Portal ini khusus Admin dan Ahli Pakar. Pasien silakan memakai aplikasi Android Screna."

### Persona (ilustratif)

**Dina, 20 tahun, mahasiswa perantau.** Tinggal sendiri di kos dan sering telat makan. Malam hari ulu hatinya perih dan mual. Dina ingin tahu apakah ini maag biasa atau harus ke IGD, tanpa harus membaca puluhan artikel yang saling bertentangan.

**Pak Budi, 62 tahun, penderita diabetes.** Diare sejak kemarin. Karena termasuk kelompok rentan, Screna harus mengarahkannya minimal ke konsultasi dokter walaupun gejalanya terlihat ringan. Anaknya melakukan skrining lewat menu "Skrining untuk anggota keluarga".

**dr. Sari, ahli pakar (dokter umum puskesmas).** Akunnya dibuatkan admin setelah STR-nya dicek. Ia menerima ringkasan skrining dari pasien di portal web sebelum kunjungan, memberi catatan tindak lanjut, dan memvalidasi bobot CF aturan.

## Ruang lingkup

Semua fitur pada tabel berikut masuk rilis utama (K1). Urutan pengerjaan ada di bagian Rencana rilis.

| Aspek | Aplikasi Android (pasien) | Backend dan portal web (admin & ahli pakar) | Di luar cakupan |
| --- | --- | --- | --- |
| Penyakit | P01 GERD, P02 Gastritis/Dispepsia, P03 Diare akut, P04 Konstipasi, P05 Apendisitis akut | Pembaruan aturan, gejala, bobot CF, dan edukasi lewat siklus draf → validasi pakar → uji regresi → terbit | Tukak peptik berdarah, hepatitis, kanker kolorektal, IBD, serangan jantung, kehamilan ektopik, anafilaksis, alergi/intoleransi makanan (tidak didiagnosis; kondisi gawat tertangkap lewat red flag, alergi/intoleransi lewat E10, E11, R21) |
| Fungsi klinis | Skrining per jalur keluhan, red flag (termasuk reaksi alergi berat), faktor pemicu makanan/aktivitas/alergi, triase 3 tingkat, dugaan + skor CF, edukasi non-farmakologis yang dipersonalisasi | Catatan tindak lanjut ahli pakar | Diagnosis pasti, resep atau dosis obat, rehabilitasi |
| Akun | Registrasi + OTP, login (lockout 15 menit), lupa sandi, token di Secure Storage, ubah sandi, hapus akun, logout | Login web admin/pakar tanpa registrasi; admin dibuat lewat seeder; akun pakar dibuat admin | Login sosial, registrasi di web |
| Data | Room sebagai cache dan penyimpanan cepat (stale-while-revalidate), draf skrining, antrean pending sync | Basis data server, log audit | Integrasi RME, hasil lab, pencitraan |
| Berbagi | Wizard 3 langkah: pilih ahli pakar terverifikasi, cakupan data dan masa berlaku 1/3/7 hari, persetujuan eksplisit; kelola dan cabut akses | Token acak 256-bit, cek status dan kedaluwarsa (TC15), catatan pakar → push notification | Telemedisin real-time |
| Basis pengetahuan | Seed dari assets, pembaruan saat `versi_kb` di GET /home lebih baru | Manajemen versi, uji regresi, publikasi | Machine learning |
| Fitur stretch | Layout tablet dua panel, grafik distribusi triase di Riwayat | Ekspor log audit ke CSV |  |

Kelompok rentan (F02) mencakup usia < 5 tahun atau ≥ 60 tahun (dihitung otomatis dari tanggal lahir subjek), hamil, penyakit kronis (diabetes, jantung, ginjal), atau imunokompromais. Untuk keluhan dispepsia atau konstipasi yang baru muncul, kewaspadaan dimulai sejak usia ≥ 50 tahun (Basis Aturan v1.0).

## Kebutuhan fungsional: aplikasi Android (pasien)

Prioritas: P0 wajib untuk rilis, P1 penting, P2 opsional. Kode layar mengikuti diagram (S1–S8).

### F-1 Splash, onboarding, dan disclaimer (P0)

Sebagai pengguna baru, saya ingin memahami bahwa Screna bukan alat diagnosis sebelum memakainya.

- S1 Splash 2 detik. Splash memeriksa koneksi dan membaca Secure Storage.
- Bila ada token sesi: cek access token. Bila kedaluwarsa, coba refresh token. Bila berhasil, buka Beranda. Bila gagal, hapus token lokal dan buka halaman Autentikasi (force re-login).
- Bila tidak ada token dan ini pertama kali membuka aplikasi: 3 slide onboarding (skrining ±4 menit, deteksi tanda bahaya, hasil bukan diagnosis) dengan tombol Lewati/Lanjut, lalu Disclaimer Awal dengan centang wajib "Saya memahami bahwa Screna bukan pengganti dokter".
- Kriteria terima: tombol Lanjut nonaktif sebelum centang; onboarding tidak muncul lagi setelah disetujui.

### F-2 Autentikasi pasien (P0)

Sebagai pasien, saya ingin akun yang aman supaya riwayat saya bisa disinkronkan dan dibagikan ke ahli pakar.

- S2 Halaman Autentikasi dengan pilihan Masuk dan Daftar.
- **Registrasi** (`auth/register`): nama, email, no. HP (opsional), tanggal lahir, jenis kelamin, kata sandi + konfirmasi, centang Kebijakan Privasi dan Disclaimer.
  - Validasi per field: kata sandi minimal 8 karakter berisi huruf dan angka, tanggal lahir valid dan tidak di masa depan, email belum terdaftar.
  - Kirim OTP verifikasi ke email/HP.
  - Bila OTP valid dan belum kedaluwarsa: akun dibuat dengan role pasien, kata sandi di-hash bcrypt/argon2, timestamp consent (UU PDP) dan log_audit dicatat.
  - Bila OTP salah atau kedaluwarsa: opsi kirim ulang dengan cooldown.
- **Login** (`auth/login`): email/no. HP + kata sandi.
  - Bila melebihi batas percobaan: akun diblokir sementara 15 menit dengan pesan tunggu.
  - Bila kredensial salah: pesan generik "Email/HP atau kata sandi salah" (anti account enumeration).
  - Bila role bukan pasien: HTTP 403 dan arahan ke Portal Web Screna.
  - Bila berhasil: access token dan refresh token diterbitkan, disimpan di Secure Storage (Android Keystore), dan log_audit dicatat.
- **Lupa kata sandi**: input email/HP, OTP atau tautan reset berlaku 10 menit dan sekali pakai. Bila OTP dan sandi baru valid: hash baru disimpan dan semua sesi lama dicabut. Bila salah: pesan error dan opsi kirim ulang dengan cooldown.
- Kriteria terima: TC20 (akun pakar/admin ditolak di mobile) dan TC22 (lockout setelah batas percobaan) lulus.

### F-3 Beranda (P0)

- Saat dibuka, baca cache lokal (stale-while-revalidate): profil, sesi terakhir, edukasi, draf, pending sync. Tampilkan render cepat dari cache, atau skeleton bila cache kosong.
- Di latar belakang:
  - Bila ada sesi di Pending Sync Queue dan online, sinkronkan dulu (POST /screenings, idempoten).
  - Lalu panggil GET /home (profil, notifikasi, sesi terakhir, edukasi, versi_kb).
  - 200: perbarui cache dan simpan versi_kb. Bila versi_kb lebih baru, unduh basis pengetahuan baru.
  - Offline/5xx: banner "Offline / server bermasalah" dan tombol Coba Lagi.
  - 401: silent refresh token, lalu ambil ulang. Bila refresh gagal, hapus token dan buka Login.
- Isi Beranda:
  - Header "Halo, [Nama]" dan ikon notifikasi.
  - Kartu CTA Mulai Skrining.
  - Tombol Darurat 119 yang tetap aktif 100% walau offline.
  - Kartu skrining terakhir (tanggal, badge triase, dugaan) atau empty state ajakan skrining pertama.
  - Carousel edukasi.
  - Pull-to-refresh.
- Tombol Darurat 119 membuka bottom sheet lokal: Panggil 119 (dialer) atau Cari IGD.
- Daftar notifikasi (catatan ahli pakar, pengingat). Ketuk notifikasi untuk menandai dibaca dan membuka deep link ke detail sesi atau skrining ulang.
- Mulai Skrining: bila ada draf di Room, tanya "Lanjutkan draf atau Mulai baru?". Mulai baru menghapus draf lokal.

### F-4 Skrining interaktif per keluhan (P0)

Sebagai pengguna yang sedang mengeluh, saya ingin pertanyaan yang sesuai keluhan saya, dengan bentuk jawaban yang masuk akal, lalu melihat hasil beserta alasannya.

Alur ringkas 4 tahap (K10 diperbarui K13, selesai dalam ±45–90 detik):

1. **Pembuka & Langkah 1 — Subjek + Keluhan Utama (1 layar).** Bila ada draf: "Lanjutkan atau mulai baru?". Lalu informed consent (UU PDP). Di bagian atas layar Keluhan Utama terdapat toggle subjek (*Diri sendiri* default memakai profil akun termasuk riwayat alergi E11; *Anggota keluarga/anak* mengisi usia dan jenis kelamin subjek), diikuti pilih 1 keluhan utama: A dada/ulu hati, B BAB cair, C sulit BAB, D nyeri perut. Muat basis pengetahuan lokal (`versi_kb`), buat `id_sesi` (UUID), simpan draf otomatis.
2. **Langkah 2 — Tanda Bahaya (1 Layar Fokus).** G17–G21 dan G23 selalu ditampilkan; G22 hanya untuk subjek perempuan usia reproduktif (12–50 tahun). Urutan memprioritaskan bahaya paling dekat dengan keluhan utama, tetapi daftarnya tidak pernah dikurangi.
   - Pasien wajib menekan konfirmasi eksplisit *"Tidak ada satu pun tanda bahaya di atas, Lanjutkan"* bila tidak ada yang dicentang.
   - Bila ≥ 1 dicentang, banner merah "Anda melaporkan tanda bahaya. Jangan menunda: Hubungi 119" (K6) langsung aktif bersama tombol utama *"Segera Lihat Panduan IGD"* dan opsi *"Lanjut isi detail gejala untuk catatan IGD"*.
3. **Langkah 3 — Gejala Inti Jalur (2–5 layar, 12 gejala inti).** Tanpa pembuka redundan di Jalur A; hanya Jalur D yang menampilkan Peta Lokasi Nyeri interaktif sebelum `G16`. Pertanyaan memakai tipe jawaban objektif (K5, data-driven dari KB v2), berurutan dari gejala kunci ke turunan dengan gerbang deterministik (turunan dilewati dicatat "tidak ditanyakan" = CF 0). Pertanyaan silang keselamatan `G16` (+ `G15` bila Ya) selalu hadir di jalur A, B, dan D.
4. **Langkah 4 — Durasi & Faktor Risiko Penentu Triase (1 layar dinamis).**
   - `F01` durasi: 3 chip cepat sesuai ambang jalur (A: `<7 / 7–13 / ≥14`; B: `<3 / 3–6 / ≥7`; C: `<7 / 7–20 / ≥21`; D: `<24 jam / 1–2 / ≥3 hari`) atau isian 0–365.
   - `F02` kelompok rentan: usia `<5`/`≥60` otomatis dari profil/subjek; centang ringkas hamil (perempuan 12–50 thn) dan penyakit kronis berat/imun rendah.
   - Risiko terfokus per jalur (`F03`, `F04`, `E02`, `E05`, `E08`, `E10`, hanya 2–4 butir yang benar-benar menentukan triase). Riwayat alergi (`E11`) otomatis dari profil (`T38`); jam terakhir makan (`E09`) hanya tampil kondisional bila nyeri kanan bawah / G16 Ya / red flag.
   - Tombol utama *"Lihat Hasil Skrining"* dan tombol opsional *"Punya keluhan pencernaan lain juga?"* di bagian bawah (tanpa mengulang pertanyaan yang sudah dijawab).
5. **Inferensi**: forward chaining hybrid + CF (data-driven dari `kb.rules`, `kb.pathways`, `cfPakar`), lalu transaksi atomik ke Room (< 20 ms) dan sinkronisasi idempoten ke server.

- Satu pertanyaan per layar untuk gejala dan red flag; layar centang untuk kondisi, tanda waspada, dan pemicu. Bentuk jawaban mengikuti tipe pertanyaan (K5).
- Bantuan: tautan "Apa maksudnya?", gambar lokasi nyeri (jalur D), dan gambar Bristol Stool Chart.
- Navigasi: Kembali (hapus fakta soal sebelumnya di working memory, perbarui draf); Batal (Simpan draf atau Buang).
- Kriteria terima: rotasi layar tidak menghilangkan jawaban; draf dapat dilanjutkan; TC01, TC02, TC16, TC17, TC25 menghasilkan T1 setelah semua pertanyaan selesai; tombol "Lewati sisa pertanyaan" langsung membuka S5; TC30 (gerbang jalur A dan pertanyaan silang G16) lulus.

### F-5 Layar Darurat S5 (P0)

Ditampilkan bila triase akhir T1 (ada red flag atau dugaan P05).

- Layar penuh merah #C62828, judul "Kondisi Anda Memerlukan Pertolongan Segera".
- Alasan:
  - Red flag yang dijawab Ya (mis. "Anda menjawab Ya pada: BAB berwarna hitam seperti aspal").
  - Dugaan + skor keyakinan bila ada (mis. "Curiga Apendisitis, keyakinan 90%", dengan gejala penyerta "Diare Akut 85%") (K7).
- Bagian "Jawaban Anda": daftar pertanyaan dan jawaban. Jawaban yang memicu rekomendasi disorot beserta aturannya (mis. "Nyeri pindah dari pusar ke kanan bawah: Ya → R11 → Curiga Apendisitis → T1").
- Larangan (tanpa perawatan mandiri): jangan menunda, jangan makan/minum bila curiga apendisitis, jangan minum obat pencahar atau antinyeri tanpa arahan tenaga medis. Bila G23 (reaksi alergi berat): jangan makan atau minum lagi makanan yang dicurigai; bila sudah punya rencana tindakan alergi dari dokter, ikuti rencana tersebut.
- Aksi cepat:
  - Hubungi 119 (ACTION_DIAL, 100% lokal).
  - Cari IGD Terdekat (lokasi kasar). Bila izin lokasi ditolak, Maps tetap dibuka dengan pencarian "IGD terdekat".
  - Hubungi Keluarga (nomor dari Pengaturan › Kontak Darurat; bila belum diisi, arahkan ke pengisian).
  - Ringkasan Cepat / PDF untuk petugas IGD, memuat jawaban, pemicu, riwayat alergi, dan jam terakhir makan/minum (E09).
- Kriteria terima: TC10, TC11, TC13 menampilkan dugaan P05 beserta skor; TC01 menampilkan alasan red flag.

### F-6 Hasil triase dan edukasi S6 (P0)

Ditampilkan untuk T2, T3, dan R20.

- Kartu warna triase (oranye/hijau) dengan ikon dan teks.
- Peringkat dugaan + skor keyakinan CF (mis. "Diare Akut, keyakinan 96%") dengan label "Ini bukan diagnosis". Dugaan dengan skor < 20% tidak ditampilkan.
- Panel "Mengapa hasil ini?" berisi aturan yang terpicu dalam bahasa awam, dan bagian "Jawaban Anda" dengan sorotan jawaban penentu.
- Langkah selanjutnya dengan batas waktu (mis. konsultasi dokter dalam 24–72 jam).
- Tab edukasi non-farmakologis Lakukan, Hindari, Segera ke dokter bila (Tabel 4.10 PAIM). Saran yang sesuai dengan pemicu yang dicentang ditampilkan paling atas (Tabel 4.11 PAIM), misalnya "beri jarak 2–3 jam antara makan malam dan tidur" bila E06 dicentang. Untuk R20 ditampilkan edukasi pemantauan umum.
- Aksi: Buka Peta & Cari Faskes Terdekat di tab `Faskes` sesuai triase (K14: `T2` menyorot Puskesmas/Klinik/RS; `T3` menyorot Apotek untuk Oralit/termometer/konsultasi apoteker) atau pintasan langsung ke Google Maps, Bagikan ke Dokter, Unduh PDF, Skrining Ulang, Kembali ke Beranda.
- ReminderWorker dijadwalkan otomatis: 12 jam untuk T2, 24 jam untuk T3 dan R20.
- Kriteria terima: TC03–TC09, TC12, TC18, TC19, TC21, TC23, TC26–TC29 sesuai tabel uji.

### F-7 Riwayat skrining S7 (P0)

- Linimasa dari cache Room, disinkronkan dengan GET /screenings (filter triase/periode, pagination). Empty state "Belum ada riwayat" dengan CTA skrining.
- Detail sesi (`history/{sessionId}`): jawaban, skor CF, jejak aturan, catatan ahli pakar, dan status berbagi.
- Aksi di detail: Unduh PDF (dibuat di perangkat, bisa offline), Bagikan ke Dokter, Kelola Akses Aktif.
- Hapus sesi (geser untuk hapus, dengan konfirmasi): menghapus lokal dan server (DELETE /screenings/{id}).
- Kriteria terima: riwayat tampil tanpa internet; sesi baru muncul tanpa muat ulang (Flow); TC14 (akses sesi pasien lain → 403).

### F-8 Bagikan ke Ahli Pakar S8 (P0)

- Cek awal:
  - Online, sesi belum tersinkron: sinkronkan dulu.
  - Offline: info "Berbagi butuh internet" dengan tawaran Unduh PDF.
- Langkah 1: cari ahli pakar terverifikasi (status_verifikasi = VERIFIED; cari nama/faskes).
- Langkah 2: data minimization dan TTL, yaitu pilih cakupan data dan masa berlaku 1/3/7 hari.
- Langkah 3: konfirmasi persetujuan eksplisit (UU PDP). Setelah Setuju: server menerbitkan token acak 256-bit di berbagi_hasil (status ACTIVE, waktu_persetujuan, kedaluwarsa), mencatat log_audit, dan mengirim notifikasi ke portal ahli pakar.
- Alternatif langkah 1: pasien dapat membagikan kode `SCR-…` yang dibuka ahli pakar di portal web.
- Status berbagi di detail sesi: "Aktif hingga [tanggal]", jumlah dan waktu terakhir ahli pakar membuka ringkasan.
- Cabut Akses berlaku seketika (PATCH /shares/{id}/revoke, status REVOKED, log_audit).
- Catatan tindak lanjut dari ahli pakar dikirim sebagai push notification. Ketuk notifikasi untuk membuka detail sesi.

### F-9 Edukasi (P1)

- **20 modul edukasi non-farmakologis siap offline** (disinkronkan mengikuti `versi_kb`, data-driven dari KB v2 untuk pengelolaan Ahli Pakar S9 & Admin S10):
  - **5 profil lengkap gangguan pencernaan (`P01–P05`)**: gambaran umum & mekanisme awam, gejala khas, penyebab & faktor pemicu, tab *Lakukan / Hindari / Ke Dokter & IGD* (memisahkan tanda konsultasi T2 vs darurat IGD T1), *Mitos vs Fakta Klinis*, dan referensi pedoman klinis (ACG 2022, NICE CG184, WGO/WHO, Rome IV/AGA, WSES 2020, Kemenkes PPK FKTP).
  - **15 panduan praktis pencernaan**: 7 Tanda Bahaya (IGD/119), Beda GERD vs Maag vs Usus Buntu, Skala Tinja Bristol 1–7 & Arti Warna Feses, Panduan Hidrasi & Dehidrasi Dewasa/Anak, 5 Kunci Keamanan Pangan WHO, Alergi vs Intoleransi Makanan & Anafilaksis, Bahaya Swamedikasi Sembarangan, Persiapan Konsultasi Dokter/IGD, Pola Makan/Tidur/Puasa Ramah Lambung, Stres & Gut–Brain Axis + Napas Diafragma, Panduan Serat Lokal 20–30 g/hari, Pencernaan Ibu Hamil, Diare/Nyeri Perut Balita & Anak, Pencernaan Lansia (≥ 60 thn), serta Cuci Tangan 6 Langkah WHO & Pencegahan Penularan di Rumah.
- Pencarian menyeluruh (judul, gejala, pemicu, mitos/fakta, kata kunci awam) dan filter kategori (`Semua`, `Gangguan Pencernaan`, `Keselamatan & IGD`, `Pola Makan & Hidrasi`, `Panduan Praktis`).
- CTA "Punya gejala serupa? Mulai Skrining" membuka consent skrining. Tanpa rekomendasi obat atau dosis.

### F-10 Profil, pengaturan, dan privasi (P1)

- Profil: nama, email, no. HP, tanggal lahir, jenis kelamin, riwayat alergi makanan/obat (opsional; mengisi E11 dan ikut ringkasan dokter/IGD; data kesehatan sensitif).
- Edit profil dengan validasi (tanggal lahir tidak di masa depan), lalu PATCH /users/me. Cache Room diperbarui, dan perubahan otomatis memengaruhi aturan F02 (usia) dan syarat tampil G22 (jenis kelamin).
- Pengaturan:
  - Notifikasi: pengingat follow-up T2/T3 dan catatan ahli pakar.
  - Ubah kata sandi: verifikasi sandi lama, sandi baru ≥ 8 karakter huruf+angka. Hash disimpan, sesi di perangkat lain dicabut, log_audit dicatat.
  - Kontak darurat keluarga: disimpan lokal, dipakai tombol Hubungi Keluarga di S5.
- Privasi & Data (UU PDP):
  - Daftar izin berbagi aktif, dengan opsi cabut satu per satu atau semua token.
  - Tinjau disclaimer dan kebijakan privasi.
  - Hapus akun (right to erasure): konfirmasi kata sandi, data dianonimkan untuk statistik agregat, log_audit dicatat, lalu kembali ke Login.
- Logout:
  - Bila ada pending sync: tawarkan sinkron cepat atau konfirmasi keluar.
  - Lalu POST /auth/logout (refresh token dicabut), Secure Storage dan cache sensitif Room dihapus, log_audit dicatat, kembali ke Login.

### F-11 Pengingat pemantauan dan push notification (P1)

- ReminderWorker menampilkan notifikasi "Bagaimana kondisi Anda?" yang membuka skrining ulang.
- Push notification (FCM) untuk catatan ahli pakar.
- Izin POST_NOTIFICATIONS diminta di Android 13+; notifikasi dapat dimatikan di Pengaturan.

### F-12 Fitur stretch (P2)

- Tata letak dua panel di tablet (WindowSizeClass).
- Grafik distribusi triase di Riwayat (Compose Canvas).

## Kebutuhan fungsional: portal web (admin & ahli pakar)

Web tidak memiliki halaman pendaftaran dan tidak melayani pasien (K2, K3).

### W-1 Login web (P0)

- Form email/username dan kata sandi, satu halaman untuk admin dan ahli pakar.
- Validasi format dan kredensial di tabel users (email/username dan password_hash).
- Bila kredensial salah: pesan "Email/username atau kata sandi salah".
- Bila role pasien: ditolak dengan pesan arahan ke aplikasi Android.
- Bila berhasil: sesi login dibuat, log_audit dicatat, lalu pengguna diarahkan sesuai peran (admin ke S10, pakar ke S9).
- Usulan keamanan (belum ada di diagram): lockout setelah batas percobaan, batas waktu sesi idle, wajib ganti kata sandi sementara saat login pertama, logout.

### W-2 Pembuatan akun

- **Admin pertama** dibuat langsung di basis data lewat skrip seeder/CLI. Kata sandi tetap disimpan dalam bentuk hash bcrypt/argon2, tidak pernah sebagai teks asli. Admin tambahan dapat dibuat oleh admin dari dashboard.
- **Ahli pakar** dibuat admin dari dashboard: nama, email/username, no. STR, spesialisasi, fasilitas kesehatan, dan kata sandi sementara.
  - Admin mengecek STR sebelum menyimpan, lalu status_verifikasi diisi VERIFIED.
  - Kredensial diserahkan langsung kepada ahli pakar.
  - Pembuatan akun dicatat di log_audit.
- Lupa kata sandi ahli pakar: admin mereset dari dashboard (tidak ada reset mandiri di web).

### W-3 Dashboard Ahli Pakar S9 (P0)

- Ringkasan masuk (kotak masuk dan buka lewat kode): nama pasien, usia, tanggal, triase, status (baru/ditinjau), sisa masa akses.
- Membuka tautan/ringkasan memeriksa token. Bila ACTIVE dan belum kedaluwarsa: akses dicatat di log_audit dan ringkasan ditampilkan. Bila tidak: HTTP 410/403 dengan pesan "Tautan kedaluwarsa atau dicabut" (TC15).
- Detail dua kolom:
  - Kiri: jawaban gejala dan fakta kontekstual.
  - Kanan: triase, dugaan + CF, jejak aturan, kolom Catatan Tindak Lanjut (dikirim sebagai push notification ke pasien).
- Konsol basis pengetahuan: membuat draf versi dan mengubah aturan, gejala, edukasi, teks triase, pilihan durasi, bobot CF_pakar, dan ambang konversi jawaban; tab Perubahan membandingkan draf dengan versi terbit.
- Validasi klinis memakai prinsip empat mata: draf divalidasi oleh ahli pakar lain yang tidak ikut mengubah draf tersebut.
- Statistik anonim: distribusi triase dan dugaan.
- Ganti kata sandi.

### W-4 Dashboard Admin S10 (P0)

- Ringkasan: total pengguna, skrining hari ini, proporsi red flag, distribusi T1/T2/T3 (agregat anonim).
- Manajemen akun:
  - Buat, ubah, nonaktifkan, dan reset kata sandi ahli pakar.
  - Lihat dan nonaktifkan akun pasien, tanpa akses ke isi jawaban kesehatan.
- Basis pengetahuan: penyakit, gejala, aturan, CF, status (draf/tervalidasi/terbit), dan versi. Tombol "Jalankan Uji Regresi" dan "Publikasikan Versi" hanya aktif untuk aturan yang sudah divalidasi ahli pakar.
- Log audit dengan filter dan ekspor.

## Sistem pakar dan basis pengetahuan

Mesin inferensi menjalankan 25 aturan IF-THEN (R01, R02, R02b, R02c, R02d, R03–R08, R08b, R09–R21) dengan forward chaining (match, select, act), berjalan di perangkat. Aturan red flag berprioritas tertinggi. Sesuai K6, red flag tidak menghentikan pertanyaan. Inferensi dijalankan setelah semua jawaban terkumpul, dan red flag memastikan triase akhir T1. Basis aturan, bobot CF_pakar, dan ambang konversi jawaban masih draf berbasis literatur. Semuanya wajib divalidasi dokter sebelum rilis publik.

### Tingkat triase

| Kode | Tingkat | Warna | Tindakan yang disarankan |
| --- | --- | --- | --- |
| T1 | Gawat Darurat | Merah #C62828 | Segera ke IGD atau hubungi 119. Jangan makan/minum, jangan minum pencahar atau antinyeri tanpa arahan tenaga medis. |
| T2 | Perlu Konsultasi Dokter | Oranye #E08E0B | Konsultasi ke dokter/puskesmas dalam 24–72 jam. |
| T3 | Perawatan Mandiri & Pemantauan | Hijau #2E7D32 | Ikuti edukasi, pantau gejala, skrining ulang atau ke dokter bila memburuk. |

### Penyakit

| Kode | Penyakit | Rentang triase |
| --- | --- | --- |
| P01 | GERD (asam lambung naik) | T3 sampai T2 |
| P02 | Gastritis/Dispepsia (maag) | T3 sampai T2 |
| P03 | Diare (gastroenteritis akut) | T3 sampai T1 |
| P04 | Konstipasi (sembelit) | T3 sampai T2 |
| P05 | Apendisitis akut | Selalu T1 |

### Gejala, tipe jawaban, dan konversi ke CF_user

Setiap jawaban diubah menjadi nilai CF_user 0–1. Untuk aturan deterministik (red flag, triase), sebuah gejala dianggap "Ya" bila CF_user ≥ 0,2. Nilai 0,6 untuk jawaban ringan dan semua ambang di bawah adalah draf yang wajib divalidasi dokter.

| Kode | Gejala | Tipe jawaban | Pilihan dan konversi CF_user | Dasar ambang | Terkait |
| --- | --- | --- | --- | --- | --- |
| G01 | Panas/terbakar di dada (heartburn) | Frekuensi | Berapa hari dalam 7 hari terakhir: 0 → 0; 1 hari → 0,6; 2–3 hari → 1,0; 4–7 hari → 1,0 | Definisi Montreal: gejala ≥ 2 hari/minggu (Vakil dkk., 2006) | P01 |
| G02 | Regurgitasi asam/makanan ke mulut | Ya/Tidak | Ya 1,0 / Tidak 0 | Gejala klasik GERD (Katz dkk., 2022) | P01 |
| G03 | Rasa pahit/asam di mulut | Ya/Tidak | Ya 1,0 / Tidak 0 |  | P01 |
| G04 | Memburuk saat berbaring/membungkuk atau setelah makan | Ya/Tidak | Ya 1,0 / Tidak 0 |  | P01 |
| G05 | Nyeri/perih ulu hati | Intensitas 3 tingkat | Tidak 0 / Ada, tidak mengganggu aktivitas 0,6 / Mengganggu aktivitas 1,0 | Rome IV: gejala "bothersome" (Stanghellini dkk., 2016) | P02 |
| G06 | Mual | Intensitas 3 tingkat | Tidak 0 / Ringan: nafsu makan turun, masih makan-minum seperti biasa 0,6 / Berat: asupan makan-minum berkurang 1,0 | Grading mual CTCAE v5.0 | P02, P03, P05 |
| G07 | Kembung, begah, cepat kenyang | Intensitas 3 tingkat | Tidak 0 / Ada, tidak mengganggu 0,6 / Mengganggu aktivitas 1,0 | Rome IV | P02, P04 |
| G08 | Nafsu makan menurun | Intensitas 3 tingkat | Tidak 0 / Sedikit menurun 0,6 / Sangat menurun 1,0 |  | P02, P05 |
| G09 | BAB cair/lembek | Frekuensi | Berapa kali dalam 24 jam: 0–2 → 0; 3–5 → 1,0; ≥ 6 → 1,0 (gambar Bristol tipe 6–7 sebagai bantuan) | WHO: ≥ 3 kali BAB cair/lembek per hari | P03 |
| G10 | Kram atau mulas | Intensitas 3 tingkat | Tidak 0 / Ada, tidak mengganggu 0,6 / Mengganggu aktivitas 1,0 |  | P03 |
| G11 | Demam | Suhu | Tidak demam/< 37,5 °C → 0; badan terasa panas, belum diukur → 1,0; 37,5–38,4 °C → 1,0; ≥ 38,5 °C → 1,0 (dicatat sebagai demam tinggi) | ≥ 37,5 °C; ≥ 38,5 °C memperkuat R16 (Basis Aturan v1.0) | P03, P05 |
| G12 | Frekuensi BAB per minggu | Frekuensi | Berapa kali seminggu terakhir: < 3 → 1,0; 3–6 → 0; ≥ 7 → 0 | Rome IV: < 3 kali BAB spontan per minggu (Mearin dkk., 2016) | P04 |
| G13 | Feses keras | Pilihan gambar | Bristol Stool Chart: tipe 1–2 → 1,0; tipe 3–7 → 0 | Rome IV: Bristol tipe 1–2 (Lewis & Heaton, 1997) | P04 |
| G14 | BAB tidak tuntas | Ya/Tidak | Ya 1,0 / Tidak 0 | Rome IV | P04 |
| G15 | Nyeri dari pusar pindah ke kanan bawah | Ya/Tidak | Ya 1,0 / Tidak 0 | Alvarado/WSES 2020 | P05 |
| G16 | Nyeri kanan bawah bertambah saat berjalan, batuk, ditekan | Ya/Tidak | Ya 1,0 / Tidak 0 | Alvarado/WSES 2020 | P05 |
| G17 | Muntah darah atau hitam seperti ampas kopi | Ya/Tidak | Ya 1,0 / Tidak 0 | Red flag | Semua |
| G18 | BAB berdarah atau hitam seperti aspal | Ya/Tidak | Ya 1,0 / Tidak 0 | Red flag | Semua |
| G19 | Dehidrasi berat (sangat lemas/penurunan kesadaran, mata cekung, tidak mampu minum, tidak BAK > 8 jam, cubitan kulit kembali ≥ 2 detik) | Ya/Tidak | Ya 1,0 / Tidak 0 | Red flag, WHO 2024 | Semua |
| G20 | Nyeri perut hebat terus-menerus, perut keras seperti papan, tidak bisa kentut/BAB | Ya/Tidak | Ya 1,0 / Tidak 0 | Red flag | Semua |
| G21 | Nyeri dada berat seperti ditekan, menjalar ke lengan/bahu/leher/rahang/punggung, atau disertai sesak dan keringat dingin | Ya/Tidak | Ya 1,0 / Tidak 0 | Red flag kardiak (ACG 2022) | Semua |
| G22 | Nyeri perut bawah hebat disertai telat haid/curiga hamil atau perdarahan jalan lahir (hanya subjek perempuan usia reproduktif) | Ya/Tidak | Ya 1,0 / Tidak 0 | Red flag obstetri (WSES 2020) | Semua |
| G23 | Reaksi alergi berat: setelah makan, minum, atau minum obat muncul bengkak bibir/lidah/wajah, biduran atau gatal di banyak bagian tubuh, sesak atau napas berbunyi, suara serak, atau pusing seperti mau pingsan | Ya/Tidak | Ya 1,0 / Tidak 0 | Red flag anafilaksis (kriteria NIAID/FAAN; Sampson dkk., 2006) | Semua |

Red flag sengaja dibuat biner (Ya/Tidak) demi keselamatan. Gejala saluran cerna yang muncul cepat setelah paparan alergen disertai keterlibatan kulit, napas, atau sirkulasi memenuhi kriteria anafilaksis, sehingga G23 ditempatkan sebagai red flag. Batas usia reproduktif untuk menampilkan G22 diusulkan 12–50 tahun dan menunggu konfirmasi dokter.

### Fakta kontekstual

| Kode | Fakta | Cara diisi | Dampak |
| --- | --- | --- | --- |
| F01 | Durasi gejala (hari, 0–365) | Chip cepat atau isian angka | Ambang triase: 3 hari (diare), 14 hari (GERD/gastritis), 21 hari (konstipasi) |
| F02 | Kelompok rentan | Otomatis dari usia subjek (< 5 atau ≥ 60 tahun; ≥ 50 tahun untuk dispepsia/konstipasi onset baru) + centang hamil, penyakit kronis, imunokompromais | Mendorong triase minimal ke T2 |
| F03 | Tanda waspada (alarm features) | Centang: disfagia, BB turun tanpa sebab, muntah berulang, pucat ekstrem, perubahan pola BAB mendadak | Mendorong triase minimal ke T2 |
| F04 | Faktor risiko obat/spesifik | Centang: rutin minum NSAID (ibuprofen, asam mefenamat, diklofenak, aspirin), nyeri ulu hati menjalar ke punggung | Mendorong P01/P02 ke T2 |

### Faktor pemicu dan riwayat alergi (K10)

Pemicu ditanyakan dalam satu layar centang sesuai jalur ("dalam 3 hari terakhir", kecuali disebut lain). Pemicu hanya boleh menaikkan skor dugaan atau triase, tidak pernah menurunkannya, dan tidak pernah membentuk dugaan tanpa gejala kunci.

| Kode | Pemicu | Jalur | Dipakai untuk |
| --- | --- | --- | --- |
| E01 | Makan makanan mentah/setengah matang, basi atau disimpan lama di suhu ruang, jajanan kurang bersih, seafood, susu/jus tidak dipasteurisasi | B | Premis R08b (menambah CF diare) |
| E02 | Orang lain yang makan makanan sama juga sakit | B | R16: triase minimal T2 (kemungkinan keracunan makanan massal) |
| E03 | Minum air yang tidak dimasak atau air tidak bersih | B | Premis R08b |
| E04 | Baru bepergian ke luar kota/luar negeri | B | Ringkasan dokter, edukasi |
| E05 | Minum antibiotik dalam 3 bulan terakhir | B | R16: triase minimal T2 (diare setelah antibiotik perlu dievaluasi dokter) |
| E06 | Makan ≤ 2–3 jam sebelum tidur, porsi besar/berlemak, kopi/alkohol/cokelat/pedas, merokok | A | Edukasi GERD dipersonalisasi (ACG 2022) |
| E07 | Telat atau tidak teratur makan, stres berat | A | Edukasi gastritis/dispepsia (bukti lemah; hanya edukasi) |
| E08 | Kurang sayur/buah, kurang minum, jarang bergerak/duduk lama, sering menahan BAB, perubahan rutinitas/perjalanan, obat baru (zat besi, kalsium, antasida) | C | Edukasi konstipasi dipersonalisasi, ringkasan dokter |
| E09 | Jam terakhir makan dan minum | D | Hanya ringkasan IGD (persiapan bila perlu puasa); tidak memengaruhi dugaan apendisitis |
| E10 | Keluhan muncul setelah makan makanan yang biasanya membuat alergi atau "tidak cocok" (susu, seafood, kacang, telur, gandum, lainnya) | Semua | R21; edukasi menghindari pemicu |
| E11 | Pernah didiagnosis dokter alergi makanan atau intoleransi laktosa (dari profil) | Semua (layar Kondisi Anda) | Membedakan reaksi baru (R21) dan yang sudah diketahui |

### Jalur pertanyaan per keluhan (K10 disempurnakan K13)

| Jalur | Pembuka | Urutan gejala inti (12 gejala) | Gerbang efisiensi (turunan dilewati bila…) | Pertanyaan silang keselamatan | Risiko penentu triase (Langkah 4) |
| --- | --- | --- | --- | --- | --- |
| A Dada/ulu hati | – *(dihapus, K13)* | `G01` → `G02` *(gabungan refluks/asam/berbaring)* → `G05` → `G06` *(mual/begah/cepat kenyang)* | `G01 = 0 hari` → lewati `G02` | `G16` (+ `G15` bila Ya) | `F03` GI atas, `F04` NSAID/tembus punggung, `E10` |
| B BAB cair | – | `G09` → `G11` → `G10` *(kram/mulas/mual)* | `G09 = 0–2×` → lewati `G10` | `G16` (+ `G15` bila Ya) | `E05` antibiotik 3 bln, `E02` keracunan bersama, `F03`, `E10` |
| C Sulit BAB | – | `G13` (Bristol) → `G12` → `G14` *(mengejan/tak tuntas/begah)* | `G13` normal ∧ `G12 ≥ 3×` → lewati `G14` | Tercakup `G20` & `F03` | `F03` perubahan BAB mendadak / BB turun / pucat, `E08` obat baru |
| D Nyeri perut | Peta Lokasi Nyeri interaktif | `G16` → `G15` → `G11` → `G06` *(mual/hilang nafsu makan)* → `G05`/`G01` *(bila ulu hati & ¬G16)* | `G15` hanya bila `G16 = Ya` atau lokasi RLQ/pusar | Lokasi nyeri tidak pernah melewati `G16` | `F03`, `F04` NSAID, `E10`, `E09` *(kondisional RLQ/G16/RF)* |

Gerbang aman karena hanya melewati gejala yang tidak bisa mengaktifkan aturan tanpa gejala kuncinya (mis. R03 dan R04 sama-sama mensyaratkan G01). Red flag tidak pernah dilewati. Gejala yang sudah dijawab di jalur lain tidak ditanyakan ulang. Kalimat pertanyaan boleh berbeda per jalur dengan kode yang sama (mis. G06 "Apakah perihnya disertai mual?" di jalur A dan "Apakah diarenya disertai mual?" di jalur B).

### Rumus Certainty Factor

- Premis AND (∧): CF_premis = min(CF_E1, CF_E2, …)
- Premis OR (∨): CF_premis = max(CF_E1, CF_E2, …)
- Aturan dugaan aktif bila CF_premis ≥ 0,2 (ambang klasik MYCIN; Shortliffe & Buchanan, 1975)
- CF satu aturan: CF_aturan = CF_premis × CF_pakar
- Dua aturan untuk penyakit yang sama: CF_combine = CF1 + CF2 × (1 − CF1)
- Dugaan ditampilkan bila CF_combine ≥ 0,2, diurutkan dari yang tertinggi
- Red flag dan triase tidak memakai CF. Bila lebih dari satu triase aktif, dipilih urgensi tertinggi (T1 > T2 > T3).

### Basis aturan

Prioritas lebih kecil dieksekusi lebih dulu. ∧ = DAN, ∨ = ATAU, ¬ = TIDAK.

| Kode | IF | THEN | Jenis | CF_pakar (draf) | Prioritas |
| --- | --- | --- | --- | --- | --- |
| R01 | G17 ∨ G18 | Red flag perdarahan; T1 | Red flag | – | 1 |
| R02 | G19 ∨ G20 | Red flag dehidrasi/abdomen akut; T1 | Red flag | – | 1 |
| R02b | G21 | Red flag kardiak; T1 | Red flag | – | 1 |
| R02c | G22 | Red flag obstetri/ektopik; T1 | Red flag | – | 1 |
| R02d | G23 | Red flag reaksi alergi berat; T1 | Red flag | – | 1 |
| R03 | G01 ∧ G02 | Dugaan P01 | Dugaan | 0,85 | 3 |
| R04 | G01 ∧ (G03 ∨ G04) | Dugaan P01 | Dugaan | 0,75 | 3 |
| R05 | G05 ∧ G06 ∧ (G07 ∨ G08) | Dugaan P02 | Dugaan | 0,75 | 3 |
| R06 | G05 ∧ G07 ∧ G08 | Dugaan P02 | Dugaan | 0,70 | 3 |
| R07 | G09 ∧ G10 | Dugaan P03 | Dugaan | 0,85 | 3 |
| R08 | G09 ∧ (G06 ∨ G11) | Dugaan P03 | Dugaan | 0,75 | 3 |
| R08b | G09 ∧ (E01 ∨ E03) | Dugaan P03 (pemicu makanan/air) | Dugaan | 0,60 | 3 |
| R09 | G12 ∧ G13 | Dugaan P04 | Dugaan | 0,85 | 3 |
| R10 | G13 ∧ G14 ∧ G07 | Dugaan P04 | Dugaan | 0,75 | 3 |
| R11 | G15 ∧ G16 | Dugaan P05 | Dugaan | 0,90 | 2 |
| R12 | G16 ∧ G11 ∧ (G06 ∨ G08) | Dugaan P05 | Dugaan | 0,80 | 2 |
| R13 | Dugaan P05 | T1 (curiga apendisitis) | Triase | – | 2 |
| R14 | (P01 ∨ P02) ∧ (F01 ≥ 14 ∨ F02 ∨ F03 ∨ F04) | T2 | Triase | – | 4 |
| R15 | (P01 ∨ P02) ∧ F01 < 14 ∧ ¬F02 ∧ ¬F03 ∧ ¬F04 | T3 | Triase | – | 5 |
| R16 | P03 ∧ (F01 ≥ 3 ∨ G11 ∨ F02 ∨ F03 ∨ E02 ∨ E05) | T2 | Triase | – | 4 |
| R17 | P03 ∧ F01 < 3 ∧ ¬G11 ∧ ¬F02 ∧ ¬F03 ∧ ¬E02 ∧ ¬E05 | T3 | Triase | – | 5 |
| R18 | P04 ∧ (F01 ≥ 21 ∨ F02 ∨ F03) | T2 | Triase | – | 4 |
| R19 | P04 ∧ F01 < 21 ∧ ¬F02 ∧ ¬F03 | T3 | Triase | – | 5 |
| R20 | Tidak ada dugaan ∧ tidak ada red flag | Tidak teridentifikasi; T2 bila F02 ∨ F03, selain itu T3 | Default | – | 6 |
| R21 | E10 ∧ ¬E11 | Dugaan reaksi makanan baru (alergi/intoleransi) perlu dipastikan dokter; T2 | Triase | – | 4 |

### Mekanisme inferensi

1. Kumpulkan semua jawaban (K6) dan ubah ke fakta: CF_user per gejala, nilai boolean G11, F01–F04, dan E01–E11, serta usia dan jenis kelamin subjek. Pertanyaan yang dilewati gerbang bernilai "tidak ditanyakan" (CF 0 untuk aturan).
2. Match: aturan yang premisnya terpenuhi oleh working memory dan belum pernah dieksekusi masuk agenda (aturan dugaan: CF_premis ≥ 0,2).
3. Select: pilih aturan dengan prioritas terkecil (conflict resolution). Refraksi mencegah aturan dieksekusi dua kali.
4. Act: konklusi ditambahkan ke working memory (bersama CF_aturan untuk aturan dugaan, digabung dengan CF_combine bila penyakit sudah ada) dan dicatat sebagai jejak (fired_rule, cf_hasil).
5. Berhenti bila agenda kosong. Bila tidak ada dugaan dan tidak ada red flag, jalankan R20.
6. Triase akhir adalah urgensi tertinggi dari semua fakta triase (T1 > T2 > T3). T1 membuka S5; T2/T3/R20 membuka S6.

Contoh 1 (CF): dewasa 30 tahun, BAB cair 5 kali sejak 2 hari, mulas mengganggu aktivitas, mual berat, tanpa demam.

- R07: min(1,0; 1,0) × 0,85 = 0,85 → P03.
- R08: min(1,0; max(1,0; 0)) × 0,75 = 0,75 → digabung 0,85 + 0,75 × 0,15 = 0,9625.
- R17 → T3.
- Hasil: Diare Akut, keyakinan 96%, Perawatan Mandiri.

Bila mulasnya "ada, tidak mengganggu" (0,6), R07 = 0,6 × 0,85 = 0,51 dan gabungannya 0,51 + 0,75 × 0,49 = 0,8775 (88%). Triase tetap T3.

Contoh 2 (pemicu): pasien yang sama mencentang E01 (makan seafood setengah matang). R08b: min(1,0; 1,0) × 0,60 = 0,60, sehingga CF gabungan naik dari 0,9625 menjadi 0,9625 + 0,60 × 0,0375 = 0,985 (99%). Triase tetap T3 karena E01 bukan pemicu triase. Bila E02 (orang lain ikut sakit) dicentang, R16 menjadi aktif dan triase naik ke T2.

Contoh 3 (red flag, K6): pasien yang sama menjawab G19 = Ya di Tahap 1. Skrining tetap berlanjut dengan banner 119 di setiap layar. Di akhir, R02 menghasilkan T1 dan R07/R08 tetap menghasilkan dugaan P03 96%. S5 menampilkan "Anda menjawab Ya pada: Dehidrasi berat" beserta dugaan Diare Akut 96% dan daftar jawaban.

Di kode, InferenceRule (abstract) diturunkan menjadi RedFlagRule, DiagnosisRule (memiliki cfPakar), dan TriageRule yang meng-override fire(). CertaintyFactor menghitung premis dan kombinasi. AnswerType (sealed interface) mengubah jawaban mentah ke CF_user. ForwardChainingEngine.infer() mengembalikan ScreeningResult.

### Edukasi per kondisi (non-farmakologis)

| Kondisi | Lakukan / hindari | Segera ke dokter/IGD bila |
| --- | --- | --- |
| P01 GERD | Makan porsi kecil tapi sering; tidak berbaring 2–3 jam setelah makan; tinggikan kepala saat tidur; kurangi kopi, cokelat, makanan berlemak, pedas, alkohol; berhenti merokok; jaga berat badan | Sulit/nyeri menelan, BB turun, muntah darah, BAB hitam, nyeri dada menjalar ke lengan/rahang |
| P02 Gastritis | Makan teratur; hindari pedas, asam, berlemak; batasi kopi dan alkohol; kelola stres; jangan pakai antinyeri NSAID tanpa anjuran dokter | Muntah darah/ampas kopi, BAB hitam, nyeri hebat, keluhan > 2 minggu |
| P03 Diare akut | Minum lebih banyak (air, oralit sesuai kemasan); tetap makan makanan lunak; cuci tangan dengan sabun; jaga kebersihan makanan dan air | Tanda dehidrasi, BAB berdarah, demam tinggi, diare > 3 hari, terjadi pada balita/lansia/ibu hamil |
| P04 Konstipasi | Serat 25–30 g/hari; minum cukup; aktif bergerak; jangan menahan BAB; biasakan jadwal BAB | BAB berdarah, nyeri hebat, perut keras, tidak bisa buang angin, keluhan > 3 minggu, BB turun |
| P05 Apendisitis | Tidak ada perawatan mandiri. Jangan makan/minum, jangan minum pencahar, jangan kompres perut dengan air panas, jangan menunda | Segera ke IGD atau hubungi 119 |

### Edukasi tambahan berdasarkan pemicu (ditampilkan paling atas)

| Pemicu | Saran tambahan (non-farmakologis) |
| --- | --- |
| E01, E03 | Masak makanan hingga matang, jangan makan makanan basi atau yang lama di suhu ruang, minum air matang atau kemasan, cuci tangan dengan sabun sebelum makan |
| E02 | Beri tahu orang lain yang makan makanan sama untuk memantau gejala; laporkan ke puskesmas bila banyak yang sakit |
| E04 | Sampaikan riwayat perjalanan kepada dokter |
| E05 | Sampaikan riwayat minum antibiotik kepada dokter; jangan menghentikan atau memulai obat sendiri |
| E06 | Beri jarak 2–3 jam antara makan dan tidur, makan porsi kecil, kurangi makanan berlemak/pedas, kopi, alkohol, dan rokok |
| E07 | Makan teratur dan kelola stres |
| E08 | Serat 25–30 g/hari, minum cukup, aktif bergerak, jangan menahan BAB; tanyakan ke dokter atau apoteker bila keluhan muncul setelah obat baru |
| E10, E11 | Catat makanan yang dicurigai dan hindari dulu, baca label kemasan; pastikan ke dokter bila reaksi baru pertama kali (R21) |

## Kebutuhan non-fungsional

Keselamatan pengguna dan privasi data kesehatan adalah batasan yang tidak boleh dikompromikan. Kinerja dan kegunaan mengikuti setelahnya.

| Kategori | Kebutuhan |
| --- | --- |
| Keselamatan | Red flag selalu ditanyakan pertama dan memiliki prioritas aturan tertinggi. Setelah red flag dilaporkan, banner 119 dan tombol "Lewati sisa pertanyaan" tampil di setiap layar. Red flag dan triase tidak memakai CF. Setiap hasil berlabel "bukan diagnosis". Disclaimer: "Screna adalah alat bantu skrining awal dan edukasi, bukan pengganti pemeriksaan oleh tenaga medis. Hasil skrining bukan diagnosis. Bila Anda merasa kondisi memburuk atau ragu, segera hubungi fasilitas kesehatan terdekat atau layanan darurat 119." |
| Keterjelasan | Setiap hasil dapat dijelaskan lewat jejak aturan, skor CF, dan daftar "Jawaban Anda" (explanation facility). |
| Offline-first | Skrining, hasil, riwayat, edukasi, unduh PDF, dan tombol 119 berjalan tanpa internet. Sesi disimpan dulu di Room, lalu disinkronkan idempoten lewat antrean pending sync. Login pertama, registrasi, dan berbagi membutuhkan internet. |
| Privasi | Persetujuan eksplisit sebelum skrining dan sebelum berbagi, dengan waktu consent dicatat. Data minimization saat berbagi. Mengikuti UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi: kata sandi di-hash (bcrypt/argon2), token berbagi acak 256-bit dan kedaluwarsa, hak hapus akun, log audit. Admin tidak membaca jawaban pasien yang teridentifikasi. |
| Keamanan akses | RBAC least privilege dengan guard peran di mobile dan web. Token di Secure Storage (Android Keystore). Rate limiting dan lockout 15 menit. Pesan error generik. OTP 10 menit sekali pakai. Pasien yang membuka ringkasan pasien lain mendapat HTTP 403 (TC14). Token kedaluwarsa atau dicabut ditolak dengan pesan yang jelas (TC15). Akun admin seeder memakai hash, bukan teks asli. |
| Aksesibilitas | Kontras teks minimal 4,5:1 (WCAG 2.1 AA), target sentuh ≥ 48 × 48 dp, huruf dasar 16 sp, mendukung font scaling, status ditandai ikon dan teks (tidak hanya warna), contentDescription pada ikon dan gambar Bristol. |
| Kegunaan | Bahasa awam, satu pertanyaan per layar, bentuk jawaban sesuai jenis pertanyaan, skrining ≤ 4 menit, skor SUS ≥ 68. |
| Kinerja | Transisi pertanyaan halus (AnimatedContent); LazyColumn dengan key; derivedStateOf untuk filter riwayat. Inferensi dan I/O berjalan di Dispatchers.IO. Transaksi simpan sesi < 20 ms. |
| Keandalan | Kegagalan jaringan ditampilkan sebagai banner/Snackbar "Coba lagi" tanpa menghentikan skrining. State bertahan saat rotasi layar. POST /screenings idempoten (Idempotency-Key = id_sesi). |
| Pemeliharaan | MVVM, Repository Pattern (ScreeningRepository, AuthRepository) dengan implementasi produksi dan fake. Basis pengetahuan berversi; versi baru hanya terbit setelah validasi ahli pakar dan uji regresi. |
| Kompatibilitas | Android, ponsel 360 × 800 dp sebagai acuan; tablet dua panel sebagai stretch. Portal web desktop 1440 × 1024 px. |

### Izin Android

| Izin | Alasan | Bila ditolak |
| --- | --- | --- |
| INTERNET | Autentikasi, sinkronisasi sesi, berbagi, pembaruan basis pengetahuan | Skrining, riwayat lokal, PDF, dan 119 tetap berjalan |
| ACCESS_COARSE_LOCATION | Mencari IGD terdekat, diminta hanya saat tombol ditekan | Maps dibuka dengan pencarian "IGD terdekat" tanpa lokasi |
| POST_NOTIFICATIONS | Pengingat pemantauan dan catatan ahli pakar di Android 13+ | Notifikasi tidak tampil; dapat diaktifkan di Pengaturan |

Tombol 119 dan Hubungi Keluarga memakai Intent.ACTION_DIAL sehingga tidak membutuhkan izin CALL_PHONE. Kontak darurat diisi manual, tanpa izin baca kontak.

### Design system

| Elemen | Spesifikasi |
| --- | --- |
| Gaya | Sky Medical Blue + Obsidian Ink modern & lega (K15, menggantikan K12). Acuan rinci di kode: `ui/theme/DESIGN_SYSTEM.md` |
| Warna primer | Terang `#1D74D8` (kontras 4,68:1 terhadap putih), gelap `#58AEFF`; aksen Sky `#318FE4` & Obsidian Ink CTA `#181D24`; gradien hero `#2886E6` → `#53AAF7`; *sky mist* `#CFE7FF` → `#EAF4FF` |
| Warna triase | Token semantik `triageSurfaceColors(code)` dan `triageBadgeColor(code)`; T1 danger `#C62828`, T2 warn (`#B45309` / latar `#FFFBEB`), T3 success (`#047857` / latar `#ECFDF5`); jangan hardcode warna di layar |
| Netral | Terang: latar `#F5F9FE`, permukaan `#FFFFFF`, sub-tile `#F1F6FD`, teks `#141921` / `#526071`; gelap: latar `#0B121C`, permukaan `#121C2A`, sub-tile `#182537`, teks `#F2F6FC` / `#98A9BE` |
| Tipografi | Plus Jakarta Sans (lokal, 4 weight): largeTitle 30 sp, title1 24 sp, title2 20 sp, headline/body 16 sp, footnote 13 sp, caption 12/11 sp |
| Spasi dan bentuk | Grid 4/8 dp, margin layar 20 dp, tinggi tombol 52 dp, target sentuh ≥ 48 dp; radius kartu 20 dp, hero/bento 26 dp, tombol & input 16 dp, search bar & dock `pill`; web 12 kolom |
| Navigasi | Floating Pill Dock 5 tab (K14/K15): Beranda, Riwayat, Faskes, Edukasi, Profil; tata letak tablet 640 dp |
| Komponen jawaban | Tombol Ya/Tidak besar, chip frekuensi, kartu intensitas 3 tingkat, grid gambar Bristol 1–7, chip suhu, gambar lokasi nyeri, layar centang pemicu |
| Tema | Material 3 (`ScrenaTheme`), tema gelap adaptif, SplashScreen API, ikon adaptif monokrom |

## Alur pengguna, arsitektur, dan data

Alur mengikuti enam diagram alur sistem: Login (mobile), Beranda, Core Screening, Riwayat & Berbagi, Profil & Edukasi, dan Login Admin (web). Perubahan terhadap diagram Core Screening sesuai K6: cabang "Jawaban soal ini memicu red flag? Ya → Early Exit T1" diganti dengan "catat red flag → tampilkan banner 119 → lanjut ke soal berikutnya". Tombol "Lewati sisa pertanyaan" mengarah langsung ke inferensi dan S5.

*Diagram: alur login, beranda, core screening, riwayat & berbagi, profil & edukasi, login admin (enam gambar terlampir di laporan PAIM Bagian 5.b)*

### Daftar layar dan rute (Android)

| Rute | Layar | Kode | Argumen |
| --- | --- | --- | --- |
| splash (start) | SplashScreen | S1 | - |
| onboarding | OnboardingScreen | S1 | - |
| disclaimer | DisclaimerScreen | S1 | - |
| auth/login | LoginScreen | S2 | - |
| auth/register | RegisterScreen | S2 | - |
| auth/otp/{purpose} | OtpScreen | S2 | purpose: REGISTER / RESET |
| auth/forgot_password | ForgotPasswordScreen | S2 | - |
| home | HomeScreen (+ EmergencyBottomSheet) | S3 | - |
| notifications | NotificationScreen | S3 | - |
| screening/consent | ConsentScreen | S4 | - |
| screening/subject | SubjectScreen | S4 | - |
| screening/subject_profile | SubjectProfileScreen | S4 | - |
| screening/complaint/{sessionId} | ComplaintScreen (pilih 1 keluhan utama; dipanggil lagi untuk keluhan tambahan) | S4 | sessionId: String (UUID) |
| screening/red_flag/{sessionId} | RedFlagScreen | S4 | sessionId: String |
| screening/context/{sessionId} | ContextScreen (durasi, kondisi Anda, tanda waspada) | S4 | sessionId: String |
| screening/triggers/{sessionId} | TriggerScreen (centang pemicu per jalur) | S4 | sessionId: String |
| screening/symptoms/{sessionId} | SymptomQuestionScreen (jalur A–D, gerbang, pertanyaan silang) | S4 | sessionId: String |
| emergency/{sessionId} | EmergencyScreen | S5 | sessionId: String |
| result/{sessionId} | ResultScreen | S6 | sessionId: String |
| history | HistoryScreen | S7 | - |
| history/{sessionId} | HistoryDetailScreen | S7 | sessionId: String |
| share/{sessionId} | ShareWizardScreen | S8 | sessionId: String |
| facilities | FacilityScreen (lokasi on-device GPS/manual, pratinjau peta OSM, 5 kategori faskes → Google Maps; K14) | Tab | - |
| education | EducationListScreen | Tab | - |
| education/{diseaseCode} | EducationDetailScreen | Tab | diseaseCode: P01 sampai P05 |
| profile | ProfileScreen | Tab | - |
| profile/edit | EditProfileScreen | Tab | - |
| settings/notifications | NotificationSettingsScreen | Tab | - |
| settings/password | ChangePasswordScreen | Tab | - |
| settings/emergency_contact | EmergencyContactScreen | Tab | - |
| privacy | PrivacyScreen | Tab | - |
| privacy/shares | ActiveSharesScreen | Tab | - |
| privacy/policy | PolicyScreen | Tab | - |
| privacy/delete_account | DeleteAccountScreen | Tab | - |

Rute screening/\* berada dalam nested graph "screening" yang berbagi satu ScreeningViewModel. Rute auth/\* berada dalam nested graph "auth". id_sesi memakai UUID buatan perangkat agar sinkronisasi idempoten.

### Halaman portal web

| Halaman | Peran | Isi |
| --- | --- | --- |
| Login web | Admin, Ahli Pakar | Email/username + kata sandi, pengalihan peran, tolak pasien |
| S9 Dashboard Ahli Pakar | Ahli Pakar | Ringkasan masuk, detail dua kolom, catatan tindak lanjut, validasi aturan & CF, statistik anonim, ganti sandi |
| S10 Dashboard Admin | Admin | Statistik agregat, manajemen akun ahli pakar (buat/ubah/nonaktif/reset sandi), akun pasien (status saja), basis pengetahuan (uji regresi, publikasi), log audit |

### Lapisan arsitektur Android

| Lapisan | Kelas | Tanggung jawab |
| --- | --- | --- |
| UI | ScrenaApp dan seluruh Screen (Composable) | Menampilkan state, meneruskan event; tanpa logika bisnis |
| ViewModel | AuthViewModel, HomeViewModel, ScreeningViewModel, HistoryViewModel, ShareViewModel, ProfileViewModel | Menyimpan UiState sebagai StateFlow read-only, memproses event (sealed interface) |
| Domain | ForwardChainingEngine, InferenceRule, RedFlagRule, DiagnosisRule, TriageRule, CertaintyFactor, AnswerType | Forward chaining, CF, conflict resolution, urgensi tertinggi, konversi jawaban |
| Repository | ScreeningRepository dan AuthRepository (interface); OfflineFirstScreeningRepository, RemoteAuthRepository; FakeScreeningRepository, FakeAuthRepository | Kontrak data; implementasi produksi dan implementasi untuk test/preview |
| Data source | ScrenaDatabase (ScreeningDao, KnowledgeBaseDao, SyncDao), ScrenaApi (Retrofit), TokenAuthenticator, SecureCipher, SettingsRepository (DataStore) | Penyimpanan lokal, API backend, token, preferensi |
| Background | ScreeningSyncWorker, ReminderWorker (CoroutineWorker), ScrenaMessagingService (FCM), NotificationHelper | Sinkronisasi pending, pengingat 12/24 jam, push catatan ahli pakar |

Nama kelas di tabel ini adalah target dokumen PAB. Per 21 Des 2026, kelas yang sudah ada di repo `screna-mobile-app` antara lain: `ScrenaApp` (navigasi), `ForwardChainingEngine` dan `HybridScreeningEvaluator` (CF, G21/G22), `AuthViewModel`, `HomeViewModel`, `ScreeningViewModel`, `HistoryListViewModel`, `HistoryDetailViewModel`, `ShareWizardViewModel`, `ProfileViewModel`, `NotificationViewModel`, `EducationViewModel`, `AuthRepository`, `KnowledgeBaseRepository`, `ScreeningRepository`, `OfflineFirstHistoryRepository`, `OfflineFirstHomeRepository`, `RemoteProfileRepository` beserta versi Fake-nya, `ScrenaDatabase` (Room v2, kolom terenkripsi), `ScreeningSyncWorker`, `ReminderWorker`, `KbSyncWorker`, `SecureCipher`, `SettingsRepository`, `ScrenaApi`, dan komponen UI `Screna*`. Kelas baru memakai awalan `Screna`. Selisih yang tersisa ada di `docs/TUGAS.md`.

### Data lokal (Room)

| Tabel | Isi |
| --- | --- |
| disease, symptom, rule, rule_premise | Basis pengetahuan versi aktif: P01–P05, G01–G22 dengan tipe jawaban dan opsi konversi, R01–R20 dengan cf_expert |
| screening_session | Satu sesi: UUID, subjek (untuk siapa, usia, jenis kelamin), keluhan utama dan tambahan (jalur), lokasi nyeri, jam makan terakhir, F01–F04, red flag, dugaan utama + CF, triase, versi KB, waktu consent, status DRAFT/FINAL, sync_status |
| screening_answer | Jawaban mentah dan cf_user per gejala dan pemicu (E01–E11); status "tidak ditanyakan" untuk pertanyaan yang dilewati gerbang |
| suspected_condition | Peringkat dugaan dan CF gabungan per sesi |
| fired_rule | Jejak aturan terpicu, urutan, cf_result |
| share_cache | Status berbagi (ahli pakar, kedaluwarsa, status, waktu dibuka) |
| notification | Cache notifikasi (catatan ahli pakar, pengingat) |
| pending_sync | Antrean sesi yang belum terkirim (percobaan, galat terakhir) |

Secure Storage menyimpan access dan refresh token. DataStore menyimpan onboardingDone, disclaimerAccepted, kbVersion, reminderEnabled, expertNoteNotifEnabled, dan kontak darurat keluarga.

### Data server

Nama tabel mengikuti skema yang sudah berjalan di `screna-pwa/server/db/schema.pg.sql` (sumber nama teknis). Tabel yang sudah ada: users (peran pasien/dokter/admin, tanggal_lahir, jenis_kelamin, disclaimer_waktu, kebijakan_privasi_waktu, aktif, token_versi), profil_dokter (nomor_str, spesialisasi, instansi, status_verifikasi, verified_by), kode_otp, sesi_refresh, percobaan_login, tingkat_triase, penyakit, gejala, versi_kb (status DRAFT/VALIDATED/PUBLISHED/ARCHIVED, hasil uji regresi), aturan, detail_aturan, triase_versi, penyakit_versi, gejala_versi, kontributor_versi, sesi_skrining, jawaban_skrining, jejak_inferensi, berbagi_hasil (token_akses, opsi_data, durasi_hari, kedaluwarsa, dicabut_pada, jumlah_dibuka, catatan_dokter), log_audit.

Kolom dan tabel yang masih harus ditambahkan untuk dokumen ini: aturan.cf_pakar; gejala.tipe_jawaban dan opsi_jawaban; jawaban_skrining.jawaban_mentah dan nilai_cf_user; jejak_inferensi.cf_hasil; sesi_skrining (client_uuid, untuk_siapa, usia_subjek, jenis_kelamin_subjek, faktor_risiko_obat, cf_dugaan_akhir, waktu_consent); dugaan_sesi (atau tetap di kolom JSON daftar_dugaan dengan CF); notifikasi dan token perangkat FCM; users.wajib_ganti_sandi, users.dibuat_oleh, dan users.riwayat_alergi; gejala.kategori (gejala/red_flag/pemicu), gejala.jalur, dan gejala.pertanyaan_per_jalur; sesi_skrining.keluhan_utama, keluhan_tambahan, lokasi_nyeri, jam_makan_terakhir. Rincian konseptual ada di Tabel 4.13 laporan PAIM.

### API

Base path `/api` di server `screna-pwa` (port 3000; emulator memakai `http://10.0.2.2:3000/`). Endpoint bertanda **(baru)** belum ada di kode dan masuk daftar tugas (`docs/TUGAS.md`).

| Endpoint | Klien | Catatan |
| --- | --- | --- |
| POST /api/auth/register/start, POST /api/auth/register/verify, POST /api/auth/otp/resend | Android | Registrasi pasien + OTP (mode pengembangan menyertakan `kodeUji`) |
| POST /api/auth/login | Android & web | Body `aplikasi: "android"` dari aplikasi; role ≠ pasien di Android → 403; pasien di web ditolak; lockout 15 menit setelah 5 kali gagal |
| POST /api/auth/refresh, POST /api/auth/logout | Android | Refresh token berotasi; logout mencabut refresh token |
| POST /api/auth/password/forgot, POST /api/auth/password/reset | Android | OTP 10 menit, sekali pakai; cabut semua sesi |
| GET /api/auth/me, PATCH /api/users/me, POST /api/users/me/consent | Android & web | Profil dan pencatatan persetujuan |
| PATCH /api/users/me/password, DELETE /api/users/me **(baru)** | Android | Ubah sandi (cabut sesi lain), hapus akun + anonimisasi |
| GET /api/home **(baru)** | Android | Agregat Beranda: profil, notifikasi, sesi terakhir, edukasi, versi_kb |
| GET /kb/version.json, GET /kb/knowledge_base.json | Android | Unduh basis pengetahuan terbit bila versi lebih baru; dipakai hanya bila lolos cek keselamatan red flag |
| POST /api/screening/infer | Publik | Inferensi di server (untuk uji dan penilaian ulang) |
| POST /api/screenings, GET /api/screenings, GET /api/screenings/:id, DELETE /api/screenings/:id | Android | Simpan (server menilai ulang dengan KB terbit), riwayat, detail, hapus; RBAC (TC14). Tambahkan idempotensi dengan client_uuid **(baru)** |
| GET /api/doctors | Android | Ahli pakar terverifikasi |
| GET /api/shares, POST /api/shares, POST /api/shares/:id/revoke | Android | Token/kode berbagi, opsi data, durasi 1/3/7 hari, cabut |
| POST /api/shares/revoke-all **(baru)** | Android | Cabut semua izin berbagi |
| GET /api/notifications, PATCH /api/notifications/:id/read, POST /api/devices **(baru)** | Android | Daftar notifikasi, tandai dibaca, token FCM |
| GET /api/doctor/inbox, GET /api/doctor/shares/:token, POST /api/doctor/shares/:token/note | Web (dokter) | TC15: token kedaluwarsa/dicabut ditolak |
| GET/POST /api/kb-admin/versions…, …/rules, …/symptoms, …/diseases, …/triage, …/context-facts, …/regression, …/validate, …/publish | Web (dokter/admin) | Siklus basis pengetahuan dengan validasi empat mata dan publikasi admin |
| GET /api/admin/stats, /api/admin/users, POST /api/admin/users/:id/status, GET /api/admin/doctors, POST /api/admin/doctors/:id/verify, GET /api/admin/audit | Web (admin) | Statistik, status akun, verifikasi STR, log audit |
| POST /api/admin/doctors, POST /api/admin/users/:id/reset-password **(baru)** | Web (admin) | Admin membuat akun ahli pakar dan mereset sandinya (pengganti registrasi dokter di web) |
| POST /api/auth/register dengan peran dokter, halaman `/daftar` web | Web | **Dihapus** sesuai K3 |

## Rencana rilis, pengujian, dan risiko

Rilis publik baru boleh dilakukan setelah basis aturan, bobot CF, dan ambang konversi jawaban divalidasi dokter, dan sensitivitas red flag terbukti 100% pada vignette uji. Sebelum itu, Screna hanya untuk demo dan expo kelas.

### Urutan pengerjaan (semua masuk rilis utama)

1. Backend inti: auth pasien, GET /home, POST/GET /screenings, basis pengetahuan berversi, seeder admin.
2. Aplikasi Android: F-1 sampai F-8 dan F-11 untuk expo PAB, termasuk unit test dan Compose UI test.
3. Portal web: login web, Dashboard Admin (buat akun ahli pakar, basis pengetahuan, log audit), Dashboard Ahli Pakar (ringkasan, catatan, validasi aturan).
4. Polishing: F-9, F-10, animasi, dark theme, aksesibilitas, lalu fitur stretch F-12 bila waktu cukup.
5. Validasi pakar: minimal satu dokter meninjau gejala, tipe jawaban dan ambangnya, aturan, bobot CF, ambang durasi, dan edukasi; 30 vignette diuji; uji SUS 10 sampai 20 responden.

### Rencana pengujian

| Jenis | Cakupan | Kelas / alat |
| --- | --- | --- |
| Unit test mesin inferensi | TC01–TC13, TC16–TC19, TC21, TC23, TC25–TC29 | ForwardChainingEngineTest / HybridScreeningEvaluatorTest |
| Unit test alur jalur | Urutan jalur A–D, gerbang, pertanyaan silang G16, tidak mengulang pertanyaan (TC30) | ScreeningViewModelTest |
| Unit test CF dan konversi jawaban | min/max, CF_combine, ambang 0,2, AnswerType → CF_user | CertaintyFactorTest, AnswerTypeTest |
| Unit test ViewModel | Alur state skrining, banner red flag, lewati sisa pertanyaan, error repository, lockout login, role guard | ScreeningViewModelTest, AuthViewModelTest + FakeRepository |
| Compose UI test | Jawab Ya pada red flag menampilkan banner 119; menyelesaikan skrining membuka EmergencyScreen | RedFlagFlowTest |
| Black-box API dan web | TC14 RBAC 403, TC15 token kedaluwarsa, TC20 role guard mobile, TC22 lockout, TC24 login web pasien ditolak | Uji API (Postman/REST client) |
| Akurasi aturan | Minimal 30 vignette, 6 per penyakit, termasuk red flag dan kasus negatif | Kesimpulan pakar independen vs keluaran sistem |
| Kegunaan | SUS ≥ 68 | Kuesioner SUS |

Daftar kasus uji (masukan memakai nilai CF_user; "Ya" = 1,0):

| ID | Masukan | Aturan | Keluaran yang diharapkan |
| --- | --- | --- | --- |
| TC01 | G17 = Ya | R01 | T1, S5 setelah semua pertanyaan dijawab, alasan "muntah darah" |
| TC02 | G19 = Ya | R02 | T1, S5 |
| TC03 | G01 (≥ 2 hari), G02; F01 = 5 | R03 → R15 | P01 85%, T3 |
| TC04 | G01 (≥ 2 hari), G04; F01 = 20 | R04 → R14 | P01 75%, T2 |
| TC05 | G05, G06, G08 (mengganggu/berat); F01 = 4 | R05 → R15 | P02 75%, T3 |
| TC06 | G05, G07, G08; F03 = Ya | R06 → R14 | P02 70%, T2 |
| TC07 | G09 (3–5 kali), G10 (mengganggu); F01 = 1 | R07 → R17 | P03 85%, T3 |
| TC08 | G09, G11 (37,5–38,4 °C); F01 = 1 | R08 → R16 | P03 75%, T2 |
| TC09 | G12 (< 3), G13 (Bristol 1); F01 = 30 | R09 → R18 | P04 85%, T2 |
| TC10 | G15, G16 | R11 → R13 | P05 90%, T1, S5 dengan skor |
| TC11 | G16, G11, G06 (berat) | R12 → R13 | P05 80%, T1 |
| TC12 | Semua gejala = Tidak, F02 = F03 = Tidak | R20 | Tidak teridentifikasi, T3 |
| TC13 | G09, G10, G15, G16 | R07, R11 → R13, R17 | T1; P05 90%, P03 85% |
| TC14 | Pasien membuka sesi pasien lain | RBAC | HTTP 403 |
| TC15 | Ahli pakar membuka tautan kedaluwarsa/dicabut | Token | HTTP 410/403, pesan kedaluwarsa |
| TC16 | G21 = Ya | R02b | T1 (kardiak) |
| TC17 | Subjek perempuan 25 tahun, G22 = Ya | R02c | T1 (obstetri) |
| TC18 | G05, G06, G07; F01 = 3; F04 = Ya (NSAID) | R05 → R14 | P02, T2 |
| TC19 | G09, G10, G06 (semua 1,0); F01 = 2 | R07, R08 → R17 | P03 CF_combine 0,9625, T3 |
| TC20 | Akun pakar/admin login di aplikasi Android | Role guard | HTTP 403, arahan ke portal web |
| TC21 | Semua gejala = Tidak, F02 = Ya (usia 65) | R20 | Tidak teridentifikasi, T2 |
| TC22 | 5 kali login gagal berturut-turut (batas usulan) | Rate limit | Lockout 15 menit |
| TC23 | G09 (3–5 kali), G10 ringan (0,6), G06 = Tidak, G11 = Tidak; F01 = 1 | R07 → R17 | P03 51%, T3 |
| TC24 | Akun pasien login di portal web | Role guard web | Ditolak, pesan arahan ke aplikasi Android |
| TC25 | G23 = Ya (bibir bengkak dan sesak setelah makan udang) | R02d | T1, S5 dengan larangan makan/minum makanan yang dicurigai |
| TC26 | Jalur B: G09 (3–5 kali), G10 (mengganggu), E01; F01 = 1 | R07, R08b → R17 | P03 94%, T3, edukasi kebersihan makanan di urutan atas |
| TC27 | Jalur B: G09, G10; E02 = Ya; F01 = 1 | R07 → R16 | P03 85%, T2 |
| TC28 | Jalur B: G09, G10; E05 = Ya; F01 = 1 | R07 → R16 | P03 85%, T2 |
| TC29 | Semua gejala = Tidak; E10 = Ya; E11 = Tidak | R20, R21 | Tidak teridentifikasi, T2 (reaksi makanan baru) |
| TC30 | Jalur A, G01 = 0 hari, G05 = tidak ada | Gerbang | G02–G04, G07, G08 tidak ditanyakan; G06 dan G16 tetap ditanyakan |

Uji regresi dijalankan ulang setiap kali basis pengetahuan berubah, sebelum versi baru diterbitkan.

### Pembagian peran tim

| Anggota | NIM | Peran |
| --- | --- | --- |
| Farel Hafidh Irdyansyah | 24523085 | ViewModel/Logic lead |
| Farrel Faza | 24523031 | Data/API lead |
| Mohammad Rizky Hidayat | 24523091 | Testing lead |
| Dzaki Putra Gunawan | 24523065 | Documentation lead |
| Galuh Tirta Permans | 24523233 | UI/Compose lead |

### Risiko dan mitigasi

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Red flag tidak menghentikan skrining (K6) | Pasien dengan tanda bahaya tertunda ± 2–3 menit sebelum melihat layar darurat | Banner merah dan tombol 119 menetap di setiap layar setelah red flag; tombol "Lewati sisa pertanyaan"; triase tetap T1 apa pun jawaban berikutnya; keputusan ini dibawa ke validasi dokter |
| Aturan, CF, dan ambang jawaban belum divalidasi dokter | Arahan triase atau peringkat dugaan bisa keliru | Label "bukan diagnosis", disclaimer, rilis publik ditahan sampai validasi |
| Kasus gawat darurat lolos sebagai T2/T3 | Keterlambatan penanganan | Red flag ditanyakan pertama dengan prioritas tertinggi, red flag dan triase tanpa CF, target sensitivitas 100%, urgensi tertinggi selalu dipakai |
| Pemicu dianggap penyebab pasti ("cuma salah makan") | Kondisi serius diremehkan | Pemicu hanya menaikkan skor/triase, tidak pernah menurunkan; red flag dan G16 tetap ditanyakan di semua jalur; label "bukan diagnosis" |
| Gerbang melewati pertanyaan yang ternyata penting | Dugaan tidak muncul | Gerbang hanya untuk gejala yang tidak bisa mengaktifkan aturan tanpa gejala kunci; diuji TC30 dan uji regresi |
| Jawaban "ringan" menurunkan CF di bawah ambang | Dugaan yang relevan tidak muncul | Ambang 0,2 dan nilai 0,6 divalidasi pakar; TC23 menguji kasus ringan |
| Pengguna menganggap hasil sebagai diagnosis | Swamedikasi atau menunda berobat | Bahasa hati-hati, tidak ada rekomendasi obat, daftar "Segera ke dokter bila" di setiap hasil |
| Kebocoran data kesehatan | Pelanggaran privasi dan UU PDP | Token di Keystore, berbagi hanya dengan persetujuan dan masa berlaku, token dapat dicabut, log audit, hak hapus akun |
| Akun admin/ahli pakar disalahgunakan | Perubahan aturan tidak sah atau akses ringkasan tanpa hak | Tanpa registrasi web, akun dibuat admin, seeder dengan hash, wajib ganti sandi sementara (usulan), log audit |
| Paksa login ulang saat offline | Pengguna offline dengan token kedaluwarsa tidak bisa skrining | Perlu cabang offline di diagram Login (lihat Diagram yang masih kurang) |
| JSON basis pengetahuan rusak atau dimanipulasi | Aturan salah dimuat | Validasi skema sebelum upsert, fallback ke basis pengetahuan lokal, publikasi hanya lewat admin setelah uji regresi |
| Pengguna di luar cakupan (penyakit lain, balita) | Hasil tidak relevan | Batas usia di onboarding, R20 "tidak teridentifikasi" dengan saran pemantauan, F02 otomatis untuk balita |

### Asumsi

- Pengguna dapat membaca bahasa Indonesia dan menjawab dengan jujur.
- Ambang durasi (3, 14, 21 hari), daftar kelompok rentan, tipe jawaban, dan nilai konversinya mengikuti rujukan pada Basis Aturan v1.0 dan akan dikonfirmasi dokter.
- Penyerahan kredensial ahli pakar dilakukan langsung (tatap muka atau kanal pribadi), di luar sistem.
- Notifikasi push memakai Firebase Cloud Messaging.

### Diagram yang masih kurang

1. Dashboard Ahli Pakar (S9) belum ada diagramnya: login pakar, ringkasan masuk, detail, catatan tindak lanjut, validasi aturan/CF, statistik, ganti sandi.
2. Dashboard Admin (S10) setelah login: buat akun ahli pakar (cek STR, serahkan kredensial), ubah/nonaktif/reset sandi, akun pasien, siklus basis pengetahuan, log audit, statistik.
3. Diagram Login Admin perlu diubah menjadi login web bersama admin + ahli pakar: pengalihan peran, tolak akun pasien, lockout, logout, batas waktu sesi, wajib ganti sandi sementara.
4. Prosedur akun admin pertama (seeder dengan hash). Cukup prosedur tertulis bila tidak dibuat diagram.
5. Diagram Core Screening perlu digambar ulang sesuai K6 (red flag dicatat lalu lanjut, banner 119, tombol "Lewati sisa pertanyaan"), K5 (tipe jawaban per soal), dan K10 (pilih keluhan dulu, jalur A–D, layar pemicu, gerbang, keluhan tambahan, G23). Diagram Login sudah memakai nama Screna (K11).
6. Splash saat offline dengan token kedaluwarsa (saat ini memaksa login ulang).
7. S5: tombol Hubungi Keluarga belum digambar, begitu juga cabang izin lokasi ditolak.
8. Hapus sesi di Riwayat (lokal dan server).
9. Skrining anggota keluarga: penyesuaian pertanyaan untuk balita, dan apakah G22 memakai data subjek.
10. Gagal sinkron berulang dan nasib draf saat logout.
11. Ketuk notifikasi pengingat (skrining ulang atau detail sesi) dan halaman detail artikel edukasi.

### Pertanyaan terbuka

- [ ] Siapa dokter yang akan memvalidasi basis aturan, bobot CF, dan ambang jawaban, dan kapan?
- [ ] Untuk anak di bawah 17 tahun yang didampingi orang tua, apakah pertanyaan perlu disesuaikan?
- [ ] Berapa batas percobaan login sebelum lockout (usulan: 5 kali), dan berapa batas waktu sesi web?
- [ ] Batas usia reproduktif untuk G22 (usulan 12–50 tahun)?
- [ ] Validasi dokter untuk CF_pakar R08b (0,60), jendela waktu pemicu (3 hari; antibiotik 3 bulan), dan apakah alergi/intoleransi perlu menjadi kondisi tersendiri (P06) di versi berikutnya?
- [ ] Halaman `/pakar/daftar` di web bertentangan dengan K3. Dihapus, atau K3 diubah?
- [ ] Siapa dosen pengampu dan kelas, untuk melengkapi identitas dokumen?

## Sumber

- Final\_Project\_PAIM\_Screna (Lembar Kerja Asesmen F-SM-E-07, kelompok Pitipiwpiw).
- Project\_Preparation\_Kelompok\_Pitipiwpiw\_Screna (Mobile Application Development Final Project Worksheet).
- Enam diagram alur sistem: login-sistem, beranda-sistem, core-screening-sistem, riwayat-sistem, profiledll-sistem, Login - Sistem Admin.
- Spesifikasi Basis Aturan Klinis & Certainty Factor Screna v1.0 dan Saran Perbaikan & Validasi Dokumen Final Project PAIM Screna.
- Rujukan klinis dan metode: Di Saverio dkk. (2020), Sampson dkk. (2006), Katz dkk. (2022), Kusumadewi (2003), Lewis & Heaton (1997), Mearin dkk. (2016), Moayyedi dkk. (2017), Nirwan dkk. (2020), PGI (2013), Shane dkk. (2017), Shortliffe & Buchanan (1975), Stanghellini dkk. (2016), U.S. DHHS (2017) CTCAE v5.0, UU No. 27 Tahun 2022, Vakil dkk. (2006), WHO (2024).
