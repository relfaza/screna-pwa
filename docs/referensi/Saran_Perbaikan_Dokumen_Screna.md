> Catatan: nama produk disesuaikan menjadi Screna (K11). Selain nama, isi dokumen asli tidak diubah; perubahan aturan sesudahnya ada di `../PRD_Screna.md` dan `../KEPUTUSAN.md`.

**Saran Perbaikan & Validasi Dokumen Final Project PAIM --- Screna**

Usulan Penyempurnaan Model Sistem Pakar (Hybrid + Certainty Factor), Arsitektur Mobile--Web, dan Alur Skrining

Tim Pengembang Screna --- Informatika UII \| Desember 2026

**1. Ringkasan Eksekutif & Tujuan Validasi**

Dokumen ini disusun sebagai bahan tinjauan dan validasi bersama tim sebelum memperbarui draf utama **Final_Project_PAIM_Screna.pdf** (26 halaman). Secara umum, draf utama sudah memiliki fondasi yang kuat pada latar belakang, basis aturan R01--R20, desain basis data relasional, dan spesifikasi antarmuka.

Berdasarkan keselarasan dengan materi kuliah **Pertemuan 17&18 (Sistem Berbasis Aturan)**, hasil analisis flowchart revisi tim, serta penerapan standar *system design* industri, terdapat **6 area perbaikan utama** yang direkomendasikan agar dokumen dan rancangan aplikasi semakin matang dan konsisten.

  -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  **Area Perbaikan**                               **Prioritas**   **Halaman PDF**          **Fokus Perubahan**
  ------------------------------------------------ --------------- ------------------------ -------------------------------------------------------------------------------------------
  1\. Model Sistem Pakar (Opsi B: Hybrid + CF)     Tinggi          Hal. 3, 10--17           Tambah *Certainty Factor* khusus dugaan P01--P05; *red flag* & triase tetap deterministik

  2\. Logika *Red Flag* & Alur Skrining (S4--S6)   Kritis          Hal. 6, 14--16, 22--24   Pastikan *red flag* langsung berhenti (*early exit*), keluhan ganda, & *edge case*

  3\. Pemisahan Platform Mobile vs Web             Tinggi          Hal. 5--6, 21--22        Tegaskan Mobile khusus Pasien (S1--S8) dan Web khusus Dokter/Admin (S9--S10)

  4\. Arsitektur Data, Sinkronisasi & Keamanan     Sedang          Hal. 8, 17--18, 22--24   Selaraskan *Room* (lokal) + *Server*, *token* sesi, *Pending Sync*, & *consent* UU PDP

  5\. Penyesuaian Basis Data & ERD                 Tinggi          Hal. 17--19              Tambah atribut cf_pakar, nilai_cf, dan pencatatan *consent* pada skema relasional

  6\. Kelengkapan Administratif & Rubrik           Wajib           Hal. 1, 19--20, 25--26   Lengkapi identitas tim, hasil uji TC01--TC15, *mockup* Figma, presentasi, & poster
  -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

**2. Perbaikan Model Sistem Pakar (Opsi B: Hybrid + Certainty Factor)**

Pada draf saat ini (Tabel 1.1, Hal. 3), Screna menyatakan tidak menggunakan *Certainty Factor* (CF) dan hanya menampilkan persentase kecocokan gejala sederhana (misalnya 3/4 = 75%). Kelemahannya, semua gejala dianggap berbobot sama---padahal secara medis gejala spesifik seperti nyeri pindah ke perut kanan bawah (G15) jauh lebih bermakna dibanding gejala umum seperti mual (G06).

Dengan mengadopsi **Opsi B (Hybrid)**, Screna menggabungkan keamanan deterministik dan ketepatan peringkat berbasis CF sesuai materi **Pertemuan 17&18 (Slide 15--16)**:

-   **Tetap 100% Deterministik (Safety-First):** Aturan *red flag* (R01--R02) dan aturan penentuan triase (R13--R19) tidak menggunakan CF agar tidak ada kompromi probabilitas pada kondisi gawat darurat.

-   **CF Khusus Peringkat Dugaan (R03--R12):** Setiap aturan dugaan diberi bobot keyakinan pakar (CF_pakar bernilai 0,1--1,0) yang divalidasi dokter.

-   **Pengalaman Pengguna Tetap Sederhana:** Pasien tetap menjawab Ya/Tidak (CF_user = 1,0 untuk Ya, 0,0 untuk Tidak) atau opsi skala awam 3 tingkat (*Tidak = 0,0*, *Ringan = 0,6*, *Jelas = 1,0*) agar tidak membebani pengguna awam.

-   **Rumus Perhitungan (Slide 15--16):** Untuk premis AND, CF_aturan = min(CF_E1, CF_E2, \...) × CF_pakar. Jika dua aturan mengarah ke penyakit sama (misalnya R07 dan R08 ke P03), digabungkan dengan CF_combine = CF1 + CF2 × (1 − CF1).

Selain itu, terdapat dua penyempurnaan pada **Bab 4 (Hal. 10--17)** agar sepenuhnya selaras dengan materi kuliah:

-   **Tambahkan Graf Rantai Forward Chaining (Slide 13):** Lengkapi Tabel 4.9 dengan diagram graf node-panah (G09, G10 → R07 → Dugaan P03 → R17 → Triase T3) untuk memperlihatkan proses *multi-step chaining* secara visual.

-   **Pemetaan Istilah Slide 5:** Tambahkan keterangan singkat pada Tabel 4.1 yang menyetarakan komponen *Inference Engine* Screna dengan istilah *Interpreter*, *Scheduler*, *Consistency Enforcer*, serta *Working Memory* sebagai *Blackboard*.

**3. Perbaikan Logika Alur Skrining (S4--S6) & Flowchart Tim**

Berdasarkan perbandingan draf PDF dengan *Flowchart Alur Skrining Screna (Revisi)* buatan tim, penyesuaian berikut perlu disepakati sebelum masuk tahap prototipe dan implementasi:

  ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  **Aspek Alur**                    **Kondisi Sebelumnya**                                                                                                 **Saran Perbaikan (Best Practice & Sesuai PDF)**
  --------------------------------- ---------------------------------------------------------------------------------------------------------------------- ---------------------------------------------------------------------------------------------------------------------------------------------------
  **Deteksi Red Flag (G17--G20)**   Pada flowchart revisi tim, jawaban \"Ya\" tetap melanjutkan skrining ke F01--F03 dan G01--G16.                         **Wajib Early Exit:** Begitu ada satu jawaban \"Ya\", langsung eksekusi R01/R02, simpan sesi T1, hentikan skrining, dan buka layar Darurat S5.

  **Jalur Apendisitis (P05)**       Belum ditegaskan apakah P05 (Tahap 3) masuk layar S5 atau S6 versi merah.                                              Arahkan P05 (R11/R12 → R13) ke layar Darurat S5 yang sama melalui gerbang Triase Akhir = T1.

  **Tampilan Edukasi pada T1**      Jalur Lihat hasil lengkap pada flowchart tim mengarah ke blok edukasi perawatan mandiri.                               Untuk T1, jangan tampilkan tab perawatan mandiri; tampilkan hanya ringkasan *red flag*/dugaan dan daftar larangan (Tabel 4.8).

  **Keluhan Utama Ganda (TC13)**    Tahap 3 mengasumsikan 1 keluhan utama, padahal TC13 menggabungkan diare (G09--G10) dan nyeri kanan bawah (G15--G16).   Jadikan keluhan utama bersifat *multi-select*, atau selalu ajukan skrining nyeri kanan bawah bila pasien mengeluh nyeri/kram perut.

  **Penanganan Edge Case**          Cabang tolak *consent*, tombol Kembali, Batal, dan edukasi R20 belum rinci.                                            Tambahkan cabang tolak *consent* (kembali ke S3), evaluasi ulang *working memory* saat klik Kembali, draf lokal saat Batal, dan edukasi umum R20.

  **Notifikasi Pemantauan**         Ada FollowUpReminderWorker (T2: 12 jam, T3: 24 jam) di flowchart tim, tetapi belum ada di PDF.                         **Sangat baik dipertahankan:** Tambahkan fitur pengingat pemantauan ini ke Tabel 2.1, Tabel 3.2, dan Subbab 5.3.5 agar dokumen sinkron.
  ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

**4. Pemisahan Platform, Arsitektur Data & Keamanan**

Keputusan tim untuk memisahkan **Aplikasi Mobile khusus Pasien (S1--S8)** dan **Portal Web khusus Dokter & Admin (S9--S10)** perlu dipertegas di dokumen agar konsisten dari Bab 2 hingga Bab 5:

-   **Revisi Logika Login Mobile (Tabel 2.3 & Subbab 5.3.1, Hal. 6 & 22):** Ubah kalimat yang menyebut login mobile mengarahkan dokter/admin ke dashboard menjadi **Strict Role Guard**: API mobile hanya menerima akun role = pasien; jika akun dokter/admin mencoba masuk di mobile, sistem menolak (HTTP 403) dan mengarahkan mereka ke Portal Web Screna.

-   **Standar Keamanan Autentikasi Mobile:** Tambahkan penjelasan penggunaan *Access Token* & *Refresh Token* di *Secure Storage* (Android Keystore/iOS Keychain), *rate limiting*, pesan error generik (anti *account enumeration*), verifikasi OTP saat registrasi/reset sandi, serta pencatatan waktu persetujuan (*disclaimer* & privasi) sesuai **UU PDP No. 27 Tahun 2022**.

-   **Sinkronisasi Room (Lokal) dan Backend (PostgreSQL/MySQL):** Karena flowchart tim menggunakan *Room* di Android sementara Bagikan ke Dokter (S8) membutuhkan akses dokter via Web (S9), jelaskan pola **Stale-While-Revalidate** di dokumen: data disimpan cepat di *Room* (*auto-save* draf & *Pending Sync Queue* saat sinyal lemah), lalu disinkronkan secara idempoten ke *server* saat *online* beserta pengecekan versi_kb terbaru.

**5. Penyesuaian Desain Basis Data (Tabel 4.10 & ERD)**

Untuk mendukung penerapan **Opsi B (Hybrid + CF)** dan pencatatan *consent* UU PDP, berikut penambahan atribut minimal pada skema relasional Screna (Hal. 17--19):

  -----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  **Tabel Terdampak**   **Atribut Baru**                         **Tipe Data**            **Fungsi**
  --------------------- ---------------------------------------- ------------------------ -------------------------------------------------------------------------------------------------
  aturan                cf_pakar                                 DECIMAL(3,2)             Bobot keyakinan pakar (0.10--1.00) untuk aturan dugaan R03--R12 (NULL untuk *red flag*/triase).

  jawaban_skrining      nilai_cf_user                            DECIMAL(3,2)             Bobot jawaban pasien (1.00 Ya / 0.00 Tidak, atau skala 3 tingkat bila dipakai).

  jejak_inferensi       cf_hasil                                 DECIMAL(4,3)             Nilai CF hasil eksekusi tiap aturan untuk transparansi di *Explanation Facility*.

  sesi_skrining         cf_dugaan_akhir, waktu_consent           DECIMAL(4,3), DATETIME   Skor CF gabungan dugaan utama dan bukti waktu persetujuan skrining (UU PDP).

  users                 waktu_consent_privasi, versi_kebijakan   DATETIME, VARCHAR(20)    Bukti kepatuhan persetujuan kebijakan privasi dan *disclaimer* saat registrasi.
  -----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

**6. Kelengkapan Administratif & Deliverables Rubrik Penilaian**

Sebelum pengumpulan akhir, pastikan seluruh bagian kosong dan komponen penilaian pada **Rubrik Penilaian Kelompok (Hal. 25--26)** telah dilengkapi:

-   **Halaman 1 (Identitas):** Isi bagian bertanda kuning untuk kelas, nomor/nama kelompok, serta daftar lengkap Nama dan NIM seluruh anggota.

-   **Tabel 4.12 (Hal. 19--20):** Isi kolom **Hasil Aktual** untuk seluruh 15 kasus uji (TC01--TC15) setelah prototipe dijalankan, plus 1--2 kasus uji baru untuk perhitungan CF dan penolakan *role* Dokter/Admin di mobile.

-   **Validasi Pakar (Hal. 20):** Siapkan lembar validasi dokter (termasuk persetujuan nilai cf_pakar pada R03--R12) dan 30 *vignette* klinis untuk pengujian akurasi triase (target ≥ 90%) dan sensitivitas *red flag* (100%).

-   **Desain Antarmuka (20%):** Lampirkan tangkapan layar *mockup* Figma aktual (S1--S8 mobile 360 × 800 px dan S9--S10 web 1440 × 1024 px).

-   **Presentasi (15%) & Poster (10%):** Siapkan dek presentasi sistematis (memuat graf *Forward Chaining* + contoh perhitungan CF) dan poster proyek yang merepresentasikan keseluruhan sistem Screna.

**7. Lembar Validasi & Persetujuan Tim**

Tinjau setiap usulan perbaikan di bawah ini bersama anggota tim sebelum revisi dokumen utama dan pembuatan alur desain lanjutan (S4--S8) dijalankan.

  ---------------------------------------------------------------------------------------------------------------------------------------------------------
  **No**   **Poin Keputusan Tim**   **Opsi Keputusan**                                                            **Status Validasi**         **Catatan**
  -------- ------------------------ ----------------------------------------------------------------------------- --------------------------- -------------
  1        Model Sistem Pakar       Adopsi Opsi B (*Hybrid*: Deterministik + CF untuk dugaan P01--P05)            \[ \] Setuju \[ \] Revisi   

  2        Skala Input Gejala       Tetap Ya/Tidak (1,0 / 0,0) atau 3 tingkat (*Tidak / Ringan / Jelas*)          \[ \] Setuju \[ \] Revisi   

  3        Aturan *Red Flag*        Revisi flowchart tim agar *red flag* langsung berhenti (*early exit* ke S5)   \[ \] Setuju \[ \] Revisi   

  4        Keluhan Utama Tahap 3    Ubah menjadi *multi-select* untuk gejala tumpang tindih (TC13)                \[ \] Setuju \[ \] Revisi   

  5        Pemisahan Platform       Mobile khusus Pasien (S1--S8, *Strict Role Guard*) & Web Dokter/Admin         \[ \] Setuju \[ \] Revisi   

  6        Notifikasi Pemantauan    Masukkan FollowUpReminderWorker (T2: 12 jam, T3: 24 jam) ke PDF               \[ \] Setuju \[ \] Revisi   
  ---------------------------------------------------------------------------------------------------------------------------------------------------------

**Diperiksa dan divalidasi oleh:**

  ---------------------------------------------------------------------------------------------------------------
  **Anggota Tim**              **Peran / Tanggung Jawab**                      **Tanggal**   **Paraf / Status**
  ---------------------------- ----------------------------------------------- ------------- --------------------
  \[Nama Anggota 1 --- NIM\]   \[Isi peran, mis. System Design / Mobile\]                    

  \[Nama Anggota 2 --- NIM\]   \[Isi peran, mis. Sistem Pakar / Basis Data\]                 

  \[Nama Anggota 3 --- NIM\]   \[Isi peran, mis. UI/UX Figma\]                               

  \[Nama Anggota 4 --- NIM\]   \[Isi peran, mis. Dokumentasi / Pengujian\]                   
  ---------------------------------------------------------------------------------------------------------------
