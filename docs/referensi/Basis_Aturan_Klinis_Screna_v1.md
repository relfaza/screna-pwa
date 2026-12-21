> Catatan: nama produk disesuaikan menjadi Screna (K11). Selain nama, isi dokumen asli tidak diubah; perubahan aturan sesudahnya ada di `../PRD_Screna.md` dan `../KEPUTUSAN.md`.

**Spesifikasi Basis Aturan Klinis & Certainty Factor --- Screna (v1.0)**

Model Sistem Pakar Hybrid (Deterministik Safety-First + Certainty Factor) Berbasis Pedoman Klinis & Jurnal

Tim Pengembang Screna --- Informatika UII \| Desember 2026

**1. Ringkasan & Prinsip Keselamatan Klinis**

Dokumen **Versi 1.0 (v1.0)** ini merupakan spesifikasi resmi basis pengetahuan sistem pakar **Screna** untuk lima gangguan saluran cerna utama: **GERD (P01)**, **Gastritis/Dispepsia (P02)**, **Diare Akut (P03)**, **Konstipasi (P04)**, dan **Apendisitis Akut (P05)**.

Model penalaran menggunakan pendekatan **Hybrid (Opsi B)** yang menggabungkan penalaran *forward chaining* deterministik dengan *Certainty Factor* (CF):

-   **Deterministik 100% untuk Keselamatan:** Seluruh aturan *red flag* (R01--R02c) dan penentuan tingkat triase (R13--R20) bersifat deterministik tanpa probabilitas agar tidak ada kondisi gawat darurat yang turun tingkat urgensinya.

-   **Certainty Factor Khusus Peringkat Dugaan:** Bobot CF_pakar diterapkan pada aturan dugaan kondisi (R03--R12) untuk membedakan bobot klinis gejala spesifik dibanding gejala umum, mengacu pada materi **Pertemuan 17&18 (Sistem Berbasis Aturan)**.

-   **Status Dokumen:** Seluruh nilai CF_pakar dalam dokumen v1.0 ini adalah **draf awal berbasis literatur medis** yang **wajib divalidasi oleh dokter** sebelum dipublikasikan ke lingkungan produksi. Screna berperan sebagai alat bantu skrining awal dan edukasi, bukan pengganti diagnosis tenaga medis.

**2. Skema Input Pasien & Rumus Certainty Factor**

Agar proses skrining tetap cepat (\< 3 menit) dan mudah dipahami masyarakat awam, pasien menjawab pertanyaan gejala dengan pilihan biner **Ya / Tidak** (CF_user = 1,0 untuk Ya; 0,0 untuk Tidak). Mesin inferensi menjalankan perhitungan berikut pada setiap aturan dugaan yang aktif:

-   **Premis Gabungan AND (∧):** CF_premis = min(CF_E1, CF_E2, \...)

-   **Premis Gabungan OR (∨):** CF_premis = max(CF_E1, CF_E2, \...)

-   **CF Satu Aturan:** CF_aturan = CF_premis × CF_pakar

-   **Kombinasi Beberapa Aturan untuk Penyakit Sama:** CF_combine = CF1 + CF2 × (1 − CF1)

-   **Resolusi Konflik Triase:** Jika lebih dari satu tingkat triase aktif dalam satu sesi, sistem wajib memilih urgensi tertinggi (T1 \> T2 \> T3).

**3. Gerbang Keselamatan (Red Flag Tahap 1 --- Prioritas 1)**

Seluruh pertanyaan *red flag* (G17--G22) diajukan paling awal sebelum pertanyaan gejala khas. Jawaban **\"Ya\"** pada salah satu *red flag* memicu ***early exit***: skrining dihentikan seketika, sesi disimpan dengan Triase = T1, dan aplikasi langsung menampilkan layar Peringatan Gawat Darurat (S5).

  -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  **Kode**   **Gejala Red Flag**                                                                                                                                    **Aturan IF--THEN**                                           **Bukti Klinis & Pedoman**
  ---------- ------------------------------------------------------------------------------------------------------------------------------------------------------ ------------------------------------------------------------- -----------------------------------------------------------------------------------------------------------------------------------------------------------------
  **G17**    Muntah darah segar atau muntahan hitam seperti ampas kopi                                                                                              **R01:** G17 ∨ G18 → RF_PERDARAHAN = Ya; Triase = T1          Tanda perdarahan saluran cerna atas (hematemesis) yang memerlukan evaluasi emergensi segera.

  **G18**    BAB berdarah segar atau hitam pekat seperti aspal (melena)                                                                                             *(Bagian dari R01)*                                           Menandakan perdarahan saluran cerna bawah/atas atau disentri bakteri invasif (*Shigella*, *STEC*, *Salmonella*).

  **G19**    Dehidrasi berat: sangat lemas/penurunan kesadaran, mata cekung, tidak mampu minum, tidak BAK \> 8 jam, atau cubitan kulit kembali lambat (≥ 2 detik)   **R02:** G19 ∨ G20 → RF_DEHIDRASI_ABDOMEN = Ya; Triase = T1   Kriteria dehidrasi berat WHO 2024 yang membutuhkan rehidrasi intravena segera untuk mencegah syok.

  **G20**    Nyeri perut hebat terus-menerus, perut keras seperti papan (*rigidity*), atau tidak bisa buang angin/BAB                                               *(Bagian dari R02)*                                           Menandakan iritasi peritoneum/perforasi (LR+ guarding/rigidity = 3,8) atau obstruksi usus akut.

  **G21**    Nyeri/panas di dada terasa berat seperti ditekan, menjalar ke lengan/bahu/leher/rahang/punggung, atau disertai sesak napas & keringat dingin           **R02b:** G21 → RF_KARDIAK = Ya; Triase = T1                  ACG 2022 & literatur kardiologi menegaskan nyeri dada *Acute Myocardial Infarction* (AMI/ACS) sering menyerupai *heartburn* GERD dan wajib disingkirkan di IGD.

  **G22**    *(Khusus jenis_kelamin = P usia reproduktif)* Nyeri perut bawah hebat disertai telat haid/curiga hamil atau perdarahan jalan lahir                     **R02c:** G22 → RF_OBSTETRI_EKTOPIK = Ya; Triase = T1         Panduan emergensi apendisitis mewajibkan menyingkirkan kehamilan ektopik pada wanita usia subur dengan nyeri perut bawah akut.
  -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

**4. Fakta Kontekstual Pendukung Triase (F01--F04)**

Apabila seluruh *red flag* (G17--G22) dijawab \"Tidak\", sistem mengumpulkan empat fakta kontekstual penentu tingkat triase:

  -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  **Kode**   **Fakta Kontekstual**              **Kriteria Berbasis Pedoman Klinis**                                                                                                                                                                             **Dampak Triase**
  ---------- ---------------------------------- ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- ----------------------------------------------------------
  **F01**    Durasi gejala (hari)               Diare: akut \< 7 hari, *prolonged* 7--13 hari, persisten ≥ 14 hari (ambang aman konsultasi ≥ 3 hari). GERD/Gastritis: ≥ 14 hari. Konstipasi: ≥ 21 hari.                                                          Penentu ambang T2 vs T3.

  **F02**    Kelompok rentan                    Usia \< 5 tahun atau ≥ 60 tahun (otomatis dari tgl_lahir), hamil, penyakit kronis/imunokompromais. Untuk dispepsia/konstipasi onset baru di populasi Asia Tenggara, kewaspadaan dimulai sejak usia ≥ 50 tahun.   Mendorong triase minimal ke T2.

  **F03**    Tanda waspada (*alarm features*)   Sulit/nyeri menelan (disfagia), berat badan turun tanpa sebab, muntah berulang/persisten, anemia/pucat ekstrem, atau perubahan pola BAB mendadak (ACG, Rome IV, WGO 2025).                                       Mendorong triase minimal ke T2.

  **F04**    Faktor risiko obat/spesifik        Konsumsi rutin obat antinyeri golongan NSAID (ibuprofen, asam mefenamat, diklofenak, aspirin) atau nyeri ulu hati menjalar ke punggung (ACG/CAG Dyspepsia).                                                      Kewaspadaan gastritis erosif/tukak peptik & bilier → T2.
  -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

**5. Basis Aturan Dugaan Kondisi (R03--R12) & Draf CF_pakar**

Setiap bobot CF_pakar diturunkan secara proporsional dari kekuatan diagnostik (sensitivitas, spesifisitas, dan LR+) masing-masing kombinasi gejala dalam jurnal klinis:

  --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  **Kode**   **Premis (IF) & Dugaan (THEN)**               **Prioritas**   **Draf CF**   **Bukti Statistik & Dasar Jurnal**
  ---------- --------------------------------------------- --------------- ------------- -----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  **R03**    G01 ∧ G02 → P01 (GERD)                        3               **0,85**      *Heartburn* + regurgitasi adalah gejala klasik utama GERD; sensitivitas gabungan 78% & spesifisitas esofagitis 62--96% (ACG 2022); GERD-Q Indonesia tervalidasi sensitivitas 65%, spesifisitas 71% (PGI).

  **R04**    G01 ∧ (G03 ∨ G04) → P01 (GERD)                3               **0,75**      *Heartburn* disertai rasa pahit/asam di mulut atau memberat saat berbaring/setelah makan (gejala refluks nokturnal/postprandial, ACG 2022).

  **R05**    G05 ∧ G06 ∧ (G07 ∨ G08) → P02 (Gastritis)     3               **0,75**      Menggabungkan *Epigastric Pain Syndrome* (G05) dan *Postprandial Distress Syndrome* (G07) sesuai Rome IV & ACG/CAG; nyeri ulu hati & mual menjadi pembeda dari GERD.

  **R06**    G05 ∧ G07 ∧ G08 → P02 (Gastritis)             3               **0,70**      Nyeri ulu hati + kembung + nafsu makan turun tanpa mual; bersifat lebih non-spesifik terhadap gangguan saluran cerna atas lain.

  **R07**    G09 ∧ G10 → P03 (Diare Akut)                  3               **0,85**      BAB cair ≥ 3×/24 jam + kram/mulas perut merupakan presentasi khas gastroenteritis akut (WHO 2024 & IDSA).

  **R08**    G09 ∧ (G06 ∨ G11) → P03 (Diare Akut)          3               **0,75**      BAB cair + mual/demam mendukung infeksi saluran cerna; demam menandakan proses inflamasi/infeksi (IDSA).

  **R09**    G12 ∧ G13 → P04 (Konstipasi)                  3               **0,85**      Memenuhi ≥ 2 kriteria inti Rome IV (\< 3× BAB spontan/minggu + feses keras Bristol tipe 1--2 / mengejan); konsistensi feses adalah indikator kuat (WGO 2025).

  **R10**    G13 ∧ G14 ∧ G07 → P04 (Konstipasi)            3               **0,75**      Feses keras + rasa tidak tuntas + kembung (memenuhi ≥ 2 kriteria Rome IV meski frekuensi tidak \< 3×/minggu).

  **R11**    G15 ∧ G16 → P05 (Apendisitis)                 2               **0,90**      Nyeri RLQ (G16) memiliki sensitivitas 83,25% & LR+ = 8, nyeri lepas/batuk/berjalan spesifisitas 72,13%, migrasi nyeri (G15) sensitivitas 59,34% (Meta-analisis 32 studi Alvarado & WSES 2020).

  **R12**    G16 ∧ G11 ∧ (G06 ∨ G08) → P05 (Apendisitis)   2               **0,80**      Nyeri RLQ + demam (spesifisitas 73,64%) + mual (66,29%) / anoreksia (68,77%). Keterlambatan \> 48 jam menaikkan risiko perforasi 2,5× lipat (risiko perforasi 16--40%).
  --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

**6. Basis Aturan Triase Deterministik (R13--R20)**

Aturan triase berjalan setelah aturan dugaan selesai dieksekusi, menggunakan resolusi konflik **T1 \> T2 \> T3**:

  ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  **Kode**   **Premis (IF)**                                         **Konklusi (THEN)**                                                          **Prioritas**   **Catatan Klinis & Proteksi Differential**
  ---------- ------------------------------------------------------- ---------------------------------------------------------------------------- --------------- ------------------------------------------------------------------------------------------------------------------------------------------
  **R13**    Dugaan = P05                                            Triase = T1 (Layar S5)                                                       2               Apendisitis selalu T1 tanpa perawatan mandiri. Melindungi kasus tumpang tindih diare + nyeri RLQ (*Yersinia* vs apendisitis retrosekal).

  **R14**    (Dugaan = P01 ∨ P02) ∧ (F01 ≥ 14 ∨ F02 ∨ F03 ∨ F04)     Triase = T2 (Dokter 24--72 jam)                                              4               Keluhan menetap ≥ 14 hari, usia rentan, tanda alarm, atau penggunaan NSAID rutin wajib dievaluasi dokter.

  **R15**    (Dugaan = P01 ∨ P02) ∧ F01 \< 14 ∧ ¬F02 ∧ ¬F03 ∧ ¬F04   Triase = T3 (Perawatan Mandiri)                                              5               Keluhan ringan durasi singkat tanpa faktor risiko; edukasi modifikasi gaya hidup non-farmakologis.

  **R16**    Dugaan = P03 ∧ (F01 ≥ 3 ∨ G11 ∨ F02 ∨ F03)              Triase = T2 (Dokter 24--72 jam)                                              4               Diare ≥ 3 hari, demam (terutama ≥ 38,5 °C), atau pada balita/lansia/hamil berisiko dehidrasi cepat.

  **R17**    Dugaan = P03 ∧ F01 \< 3 ∧ ¬G11 ∧ ¬F02 ∧ ¬F03            Triase = T3 (Perawatan Mandiri)                                              5               Diare akut ringan; edukasi rehidrasi oral (Oralit/ORS) & higienitas sesuai WHO 2024.

  **R18**    Dugaan = P04 ∧ (F01 ≥ 21 ∨ F02 ∨ F03)                   Triase = T2 (Dokter 24--72 jam)                                              4               Konstipasi ≥ 21 hari, onset baru usia lanjut (≥ 50 tahun), atau tanda alarm wajib evaluasi klinis (Rome IV).

  **R19**    Dugaan = P04 ∧ F01 \< 21 ∧ ¬F02 ∧ ¬F03                  Triase = T3 (Perawatan Mandiri)                                              5               Konstipasi ringan; edukasi serat 25--30 g/hari, cairan cukup, dan aktivitas fisik.

  **R20**    Tidak ada Dugaan ∧ Tidak ada Red Flag                   Hasil = Tidak teridentifikasi; Triase = T2 (bila F02 ∨ F03), selain itu T3   6               Edukasi umum: pantau perkembangan gejala dan skrining ulang dalam 24 jam atau periksa ke dokter.
  ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

**7. Contoh Penelusuran (Trace) Inferensi Hybrid + CF**

**Kasus 1 --- Diare Akut Ringan (Pasien Dewasa 30 Tahun):**

-   **Fakta awal:** G09 = Ya (1,0), G10 = Ya (1,0), G06 = Ya (1,0), G11 = Tidak (0,0), G17--G22 = Tidak, F01 = 2 hari, F02 = Tidak, F03 = Tidak.

-   **Iterasi 1 (R07):** CF_R07 = min(1,0; 1,0) × 0,85 = 0,85 → Dugaan = P03.

-   **Iterasi 2 (R08):** CF_R08 = min(1,0; max(1,0; 0,0)) × 0,75 = 0,75 → Dugaan = P03.

-   **Kombinasi CF P03:** CF_combine = 0,85 + 0,75 × (1 − 0,85) = 0,9625 (**96,3%**).

-   **Iterasi 3 (R17):** Triase = T3 (deterministik).

-   **Hasil Akhir:** Kartu Hijau (**T3 --- Perawatan Mandiri & Pemantauan**), dugaan **Diare Akut (P03, keyakinan 96,3%)**, edukasi rehidrasi oral, dan peringatan kapan harus ke dokter.

**Kasus 2 --- Gejala Tumpang Tindih (TC13: Diare + Apendisitis):**

-   **Fakta awal:** G09 = Ya, G10 = Ya, G15 = Ya, G16 = Ya, G17--G22 = Tidak, F01 = 1 hari, F02 = Tidak, F03 = Tidak.

-   **Aturan Dugaan Aktif:** R11 → P05 (**CF 90%**, prioritas 2) dan R07 → P03 (**CF 85%**, prioritas 3).

-   **Aturan Triase Aktif:** R13 → T1 dan R17 → T3.

-   **Conflict Resolution (T1 \> T2 \> T3):** Sistem memilih **T1 (Layar Darurat S5)**, menonaktifkan tab perawatan mandiri, dan menampilkan dugaan utama **Curiga Apendisitis (P05, CF 90%)** dengan catatan gejala penyerta diare (P03, CF 85%) untuk ditunjukkan kepada petugas IGD.

**8. Daftar Referensi Jurnal & Pedoman Klinis**

1.  Di Saverio, S., Podda, M., De Simone, B., et al. (2020). *Diagnosis and treatment of acute appendicitis: 2020 update of the WSES Jerusalem guidelines*. World Journal of Emergency Surgery, 15, 27.

2.  Katz, P. O., Dunbar, K. B., Schnoll-Sussman, F. H., et al. (2022). *ACG Clinical Guideline for the Diagnosis and Management of Gastroesophageal Reflux Disease*. The American Journal of Gastroenterology, 117(1), 27--56.

3.  Perkumpulan Gastroenterologi Indonesia (PGI). (2013). *Revisi Konsensus Nasional Penatalaksanaan Penyakit Refluks Gastroesofageal (GERD) di Indonesia*. Acta Medica Indonesiana.

4.  Moayyedi, P., Lacy, B. E., Andrews, C. N., et al. (2017). *ACG and CAG Clinical Guideline: Management of Dyspepsia*. The American Journal of Gastroenterology.

5.  World Health Organization (WHO). (2024). *Diarrhoeal disease: Fact sheet*. Geneva: WHO.

6.  Shane, A. L., Mody, R. K., Crump, J. A., et al. (2017). *Infectious Diseases Society of America (IDSA) Clinical Practice Guidelines for the Diagnosis and Management of Infectious Diarrhea*. Clinical Infectious Diseases.

7.  Mearin, F., Lacy, B. E., Chang, L., et al. (2016) & World Gastroenterology Organisation (WGO). (2025). *Rome IV Functional Bowel Disorders* & *WGO Global Guidelines: Constipation --- A Global Cascade Approach*.

8.  Systematic Review & Meta-Analysis of Alvarado Score Components (2022). *Diagnostic Accuracy of Alvarado Score Components in Patients with Appendicitis* (32 studi).

9.  Bohamad, A. H. (2023). *Comparing GERD and Non-GERD Patients Based on Knowledge Level of Acute Myocardial Infarction Symptoms*. PMC10038176.

**9. Lembar Validasi Pakar (Dokter)**

Mohon dokter validator meninjau draf aturan dan bobot CF_pakar versi 1.0 di bawah ini sebelum dipublikasikan ke basis pengetahuan Screna.

  ----------------------------------------------------------------------------------------------------------------------------------------------------------
  **Kode Aturan**   **Ringkasan Aturan**                                   **Draf CF_pakar**   **Status Validasi**         **Saran Revisi Bobot / Premis**
  ----------------- ------------------------------------------------------ ------------------- --------------------------- ---------------------------------
  **R01--R02c**     6 *Red Flag* (G17--G22, termasuk Kardiak & Obstetri)   Deterministik       \[ \] Setuju \[ \] Revisi   

  **R03--R04**      Dugaan GERD (P01)                                      0,85 / 0,75         \[ \] Setuju \[ \] Revisi   

  **R05--R06**      Dugaan Gastritis/Dispepsia (P02)                       0,75 / 0,70         \[ \] Setuju \[ \] Revisi   

  **R07--R08**      Dugaan Diare Akut (P03)                                0,85 / 0,75         \[ \] Setuju \[ \] Revisi   

  **R09--R10**      Dugaan Konstipasi (P04)                                0,85 / 0,75         \[ \] Setuju \[ \] Revisi   

  **R11--R12**      Dugaan Apendisitis Akut (P05)                          0,90 / 0,80         \[ \] Setuju \[ \] Revisi   

  **R13--R20**      Aturan Triase Deterministik (T1 \> T2 \> T3)           Deterministik       \[ \] Setuju \[ \] Revisi   
  ----------------------------------------------------------------------------------------------------------------------------------------------------------

**Validator Klinis:**

  ---------------------------------------------------------------------------------------------
  **Nama Dokter & Gelar**   **Nomor STR**   **Spesialisasi / Faskes**     **Tanggal & Paraf**
  ------------------------- --------------- ----------------------------- ---------------------
  \[Nama Dokter & Gelar\]   \[Nomor STR\]   \[Spesialisasi / Instansi\]   

  ---------------------------------------------------------------------------------------------
