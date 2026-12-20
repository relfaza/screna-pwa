# Log Keputusan Tim Healio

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
Sumber: `referensi/Basis_Aturan_Klinis_Healio_v1.md`.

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
Nama teknis yang sudah ada di kode dipertahankan, dan dokumen yang menyesuaikan kode. Contohnya: peran `dokter`, tabel `profil_dokter`, `kode_otp`, `sesi_refresh`, `percobaan_login`, endpoint `/api/...` tanpa `/v1`, kelas `HealioApi`, `SecureCipher`, `SettingsRepository`. Label antarmuka untuk peran `dokter` adalah "Ahli Pakar".
Dampak: jangan mengganti nama di kode hanya demi menyamakan istilah dokumen.

**K9 · 2026-12-20 · Berlaku**
Fitur yang sudah ada di kode dan sejalan dengan dokumen dipertahankan, jadi jangan dihapus:
- Validasi empat mata versi KB: dokter lain yang tidak ikut mengubah draf yang memvalidasi.
- Kode berbagi `HLO-…`.
- Penilaian ulang hasil di server dengan KB terbit.
- Cek keselamatan red flag sebelum memakai KB unduhan.
- Rotasi refresh token.
