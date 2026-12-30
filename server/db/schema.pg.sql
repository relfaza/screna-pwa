-- Skema PostgreSQL Screna (Dokumen PAIM)

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  nama TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  no_hp TEXT,
  password_hash TEXT NOT NULL,
  peran TEXT NOT NULL CHECK (peran IN ('pasien', 'dokter', 'admin')),
  tahun_lahir INTEGER,
  kelompok_rentan_manual BOOLEAN NOT NULL DEFAULT FALSE,
  pengingat_aktif BOOLEAN NOT NULL DEFAULT TRUE,
  disclaimer_disetujui BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profil_dokter (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  nomor_str TEXT NOT NULL,
  spesialisasi TEXT NOT NULL DEFAULT 'Dokter Umum',
  instansi TEXT NOT NULL DEFAULT 'Puskesmas / Klinik',
  status_verifikasi TEXT NOT NULL DEFAULT 'PENDING' CHECK (status_verifikasi IN ('PENDING', 'VERIFIED', 'REJECTED')),
  catatan_verifikasi TEXT,
  verified_by INTEGER REFERENCES users(id),
  verified_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS tingkat_triase (
  kode TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  warna_hex TEXT NOT NULL,
  bg_hex TEXT NOT NULL,
  batas_waktu TEXT NOT NULL,
  rekomendasi TEXT NOT NULL,
  pengingat_jam INTEGER,
  daftar_jangan JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS penyakit (
  kode TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  deskripsi_singkat TEXT NOT NULL,
  rentang_triase TEXT NOT NULL,
  gejala_terkait JSONB NOT NULL DEFAULT '[]'::jsonb,
  edukasi_lakukan JSONB NOT NULL DEFAULT '[]'::jsonb,
  edukasi_hindari JSONB NOT NULL DEFAULT '[]'::jsonb,
  edukasi_ke_dokter JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS gejala (
  kode TEXT PRIMARY KEY,
  pertanyaan TEXT NOT NULL,
  label TEXT NOT NULL,
  penjelasan TEXT NOT NULL,
  is_red_flag BOOLEAN NOT NULL DEFAULT FALSE,
  lokasi_nyeri TEXT,
  kategori_keluhan JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS versi_kb (
  versi INTEGER PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('DRAFT', 'VALIDATED', 'PUBLISHED', 'ARCHIVED')),
  catatan TEXT,
  dibuat_oleh INTEGER REFERENCES users(id),
  divalidasi_dokter_id INTEGER REFERENCES users(id),
  uji_regresi_lulus BOOLEAN NOT NULL DEFAULT FALSE,
  sensitivitas_red_flag REAL,
  akurasi_triase REAL,
  published_by INTEGER REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS aturan (
  id SERIAL PRIMARY KEY,
  versi_kb INTEGER NOT NULL REFERENCES versi_kb(versi) ON DELETE CASCADE,
  kode TEXT NOT NULL,
  jenis TEXT NOT NULL CHECK (jenis IN ('RED_FLAG', 'DIAGNOSIS', 'TRIAGE', 'DEFAULT')),
  prioritas INTEGER NOT NULL,
  ekspresi TEXT NOT NULL,
  konklusi TEXT NOT NULL,
  label_konklusi TEXT NOT NULL,
  penjelasan TEXT NOT NULL,
  status_validasi TEXT NOT NULL DEFAULT 'VALIDATED' CHECK (status_validasi IN ('DRAFT', 'VALIDATED', 'REJECTED')),
  diusulkan_oleh INTEGER REFERENCES users(id),
  divalidasi_oleh INTEGER REFERENCES users(id),
  UNIQUE (versi_kb, kode)
);

CREATE TABLE IF NOT EXISTS detail_aturan (
  id SERIAL PRIMARY KEY,
  aturan_id INTEGER NOT NULL REFERENCES aturan(id) ON DELETE CASCADE,
  clause_group INTEGER NOT NULL DEFAULT 1,
  kode_fakta TEXT NOT NULL,
  operator TEXT NOT NULL DEFAULT 'EQ',
  nilai TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sesi_skrining (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  keluhan_utama TEXT NOT NULL,
  durasi_hari INTEGER NOT NULL DEFAULT 0,
  kelompok_rentan BOOLEAN NOT NULL DEFAULT FALSE,
  tanda_waspada BOOLEAN NOT NULL DEFAULT FALSE,
  is_red_flag BOOLEAN NOT NULL DEFAULT FALSE,
  alasan_red_flag TEXT,
  dugaan_utama TEXT REFERENCES penyakit(kode),
  daftar_dugaan JSONB NOT NULL DEFAULT '[]'::jsonb,
  kode_triase TEXT NOT NULL REFERENCES tingkat_triase(kode),
  versi_kb INTEGER NOT NULL DEFAULT 1,
  durasi_detik INTEGER NOT NULL DEFAULT 0,
  persetujuan_data BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS jawaban_skrining (
  id SERIAL PRIMARY KEY,
  sesi_id INTEGER NOT NULL REFERENCES sesi_skrining(id) ON DELETE CASCADE,
  kode_gejala TEXT NOT NULL REFERENCES gejala(kode),
  jawaban BOOLEAN NOT NULL,
  urutan INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS jejak_inferensi (
  id SERIAL PRIMARY KEY,
  sesi_id INTEGER NOT NULL REFERENCES sesi_skrining(id) ON DELETE CASCADE,
  urutan INTEGER NOT NULL,
  kode_aturan TEXT NOT NULL,
  jenis TEXT NOT NULL,
  prioritas INTEGER NOT NULL,
  ekspresi TEXT NOT NULL,
  konklusi TEXT NOT NULL,
  label_konklusi TEXT NOT NULL,
  penjelasan TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS berbagi_hasil (
  id SERIAL PRIMARY KEY,
  sesi_id INTEGER NOT NULL REFERENCES sesi_skrining(id) ON DELETE CASCADE,
  pasien_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dokter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  token_akses TEXT NOT NULL UNIQUE,
  opsi_data JSONB NOT NULL DEFAULT '{"jawaban":true,"jejakAturan":true,"konteks":true}'::jsonb,
  durasi_hari INTEGER NOT NULL CHECK (durasi_hari IN (1, 3, 7)),
  persetujuan_waktu TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kedaluwarsa TIMESTAMPTZ NOT NULL,
  dicabut_pada TIMESTAMPTZ,
  terakhir_dibuka_dokter TIMESTAMPTZ,
  jumlah_dibuka INTEGER NOT NULL DEFAULT 0,
  catatan_dokter TEXT,
  catatan_dokter_oleh INTEGER REFERENCES users(id),
  catatan_waktu TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS log_audit (
  id SERIAL PRIMARY KEY,
  waktu TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  peran TEXT,
  aksi TEXT NOT NULL,
  entitas TEXT NOT NULL,
  entitas_id TEXT,
  detail TEXT,
  ip_address TEXT
);

-- Migrasi aditif (aman dijalankan berulang pada database lama)
ALTER TABLE users ADD COLUMN IF NOT EXISTS aktif BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS alasan_nonaktif TEXT;
-- Waktu pasien menyetujui pernyataan "bukan alat diagnosis" (dicatat di server, bukan hanya di perangkat).
ALTER TABLE users ADD COLUMN IF NOT EXISTS disclaimer_waktu TIMESTAMPTZ;
UPDATE users SET disclaimer_waktu = created_at WHERE disclaimer_disetujui AND disclaimer_waktu IS NULL;

-- Alur masuk/daftar pasien Android: data pendaftaran, persetujuan UU PDP, dan pencabutan sesi.
ALTER TABLE users ADD COLUMN IF NOT EXISTS tanggal_lahir DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS jenis_kelamin TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS kebijakan_privasi_waktu TIMESTAMPTZ;
-- Dinaikkan saat kata sandi diganti: token akses lama langsung tidak berlaku.
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_versi INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS sandi_diubah_pada TIMESTAMPTZ;

-- Refresh token (hanya hash yang disimpan), dirotasi setiap dipakai.
CREATE TABLE IF NOT EXISTS sesi_refresh (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  aplikasi TEXT NOT NULL DEFAULT 'android',
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kedaluwarsa TIMESTAMPTZ NOT NULL,
  dicabut_pada TIMESTAMPTZ,
  diganti_oleh INTEGER
);
CREATE INDEX IF NOT EXISTS idx_sesi_refresh_user ON sesi_refresh(user_id);

-- Pembatasan percobaan masuk per identitas (email / nomor HP), termasuk identitas yang tidak terdaftar.
CREATE TABLE IF NOT EXISTS percobaan_login (
  kunci TEXT PRIMARY KEY,
  gagal INTEGER NOT NULL DEFAULT 0,
  jendela_mulai TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  terkunci_sampai TIMESTAMPTZ
);

-- Kode OTP pendaftaran & atur ulang kata sandi (hanya hash kode yang disimpan; sekali pakai).
CREATE TABLE IF NOT EXISTS kode_otp (
  id SERIAL PRIMARY KEY,
  ref TEXT NOT NULL UNIQUE,
  tujuan TEXT NOT NULL CHECK (tujuan IN ('DAFTAR', 'RESET_SANDI')),
  identitas TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  data JSONB,
  kode_hash TEXT NOT NULL,
  kedaluwarsa TIMESTAMPTZ NOT NULL,
  percobaan INTEGER NOT NULL DEFAULT 0,
  dikirim_pada TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  dipakai_pada TIMESTAMPTZ,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kode_otp_identitas ON kode_otp(tujuan, identitas);
ALTER TABLE versi_kb ADD COLUMN IF NOT EXISTS laporan_regresi JSONB;
ALTER TABLE versi_kb ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE jejak_inferensi ADD COLUMN IF NOT EXISTS fakta_cocok JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_sesi_user ON sesi_skrining(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_berbagi_token ON berbagi_hasil(token_akses);
CREATE INDEX IF NOT EXISTS idx_berbagi_dokter ON berbagi_hasil(dokter_id);
CREATE INDEX IF NOT EXISTS idx_audit_waktu ON log_audit(waktu DESC);

-- ---------------------------------------------------------------------------
-- Isi klinis berversi (Fase 1 tata kelola pakar → admin → Android)
-- Tabel gejala/penyakit/tingkat_triase di atas tetap menjadi registri kode
-- (dipakai foreign key riwayat skrining) dan diselaraskan dengan versi yang
-- dipublikasikan. Isi yang dipakai mesin inferensi dibaca per versi dari tabel
-- *_versi di bawah ini.
-- ---------------------------------------------------------------------------
ALTER TABLE versi_kb ADD COLUMN IF NOT EXISTS fakta_konteks JSONB;
ALTER TABLE versi_kb ADD COLUMN IF NOT EXISTS disclaimer TEXT;

CREATE TABLE IF NOT EXISTS triase_versi (
  versi_kb INTEGER NOT NULL REFERENCES versi_kb(versi) ON DELETE CASCADE,
  kode TEXT NOT NULL,
  nama TEXT NOT NULL,
  warna_hex TEXT NOT NULL,
  bg_hex TEXT NOT NULL,
  batas_waktu TEXT NOT NULL,
  rekomendasi TEXT NOT NULL,
  pengingat_jam INTEGER,
  daftar_jangan JSONB NOT NULL DEFAULT '[]'::jsonb,
  PRIMARY KEY (versi_kb, kode)
);

CREATE TABLE IF NOT EXISTS penyakit_versi (
  versi_kb INTEGER NOT NULL REFERENCES versi_kb(versi) ON DELETE CASCADE,
  kode TEXT NOT NULL,
  nama TEXT NOT NULL,
  deskripsi_singkat TEXT NOT NULL,
  rentang_triase TEXT NOT NULL,
  gejala_terkait JSONB NOT NULL DEFAULT '[]'::jsonb,
  edukasi_lakukan JSONB NOT NULL DEFAULT '[]'::jsonb,
  edukasi_hindari JSONB NOT NULL DEFAULT '[]'::jsonb,
  edukasi_ke_dokter JSONB NOT NULL DEFAULT '[]'::jsonb,
  PRIMARY KEY (versi_kb, kode)
);

CREATE TABLE IF NOT EXISTS gejala_versi (
  versi_kb INTEGER NOT NULL REFERENCES versi_kb(versi) ON DELETE CASCADE,
  kode TEXT NOT NULL,
  pertanyaan TEXT NOT NULL,
  label TEXT NOT NULL,
  penjelasan TEXT NOT NULL,
  is_red_flag BOOLEAN NOT NULL DEFAULT FALSE,
  lokasi_nyeri TEXT,
  kategori_keluhan JSONB NOT NULL DEFAULT '[]'::jsonb,
  PRIMARY KEY (versi_kb, kode)
);

-- Pakar yang mengubah isi suatu draf; validator wajib orang lain (prinsip empat mata).
CREATE TABLE IF NOT EXISTS kontributor_versi (
  versi_kb INTEGER NOT NULL REFERENCES versi_kb(versi) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  terakhir_ubah TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (versi_kb, user_id)
);

-- Migrasi database lama: versi yang belum punya isi berversi disalin dari registri global.
INSERT INTO triase_versi (versi_kb, kode, nama, warna_hex, bg_hex, batas_waktu, rekomendasi, pengingat_jam, daftar_jangan)
SELECT v.versi, t.kode, t.nama, t.warna_hex, t.bg_hex, t.batas_waktu, t.rekomendasi, t.pengingat_jam, t.daftar_jangan
FROM versi_kb v CROSS JOIN tingkat_triase t
WHERE NOT EXISTS (SELECT 1 FROM triase_versi x WHERE x.versi_kb = v.versi);

INSERT INTO penyakit_versi (versi_kb, kode, nama, deskripsi_singkat, rentang_triase, gejala_terkait,
                            edukasi_lakukan, edukasi_hindari, edukasi_ke_dokter)
SELECT v.versi, p.kode, p.nama, p.deskripsi_singkat, p.rentang_triase, p.gejala_terkait,
       p.edukasi_lakukan, p.edukasi_hindari, p.edukasi_ke_dokter
FROM versi_kb v CROSS JOIN penyakit p
WHERE NOT EXISTS (SELECT 1 FROM penyakit_versi x WHERE x.versi_kb = v.versi);

INSERT INTO gejala_versi (versi_kb, kode, pertanyaan, label, penjelasan, is_red_flag, lokasi_nyeri, kategori_keluhan)
SELECT v.versi, g.kode, g.pertanyaan, g.label, g.penjelasan, g.is_red_flag, g.lokasi_nyeri, g.kategori_keluhan
FROM versi_kb v CROSS JOIN gejala g
WHERE NOT EXISTS (SELECT 1 FROM gejala_versi x WHERE x.versi_kb = v.versi);

CREATE INDEX IF NOT EXISTS idx_aturan_versi ON aturan(versi_kb);
CREATE INDEX IF NOT EXISTS idx_detail_aturan ON detail_aturan(aturan_id);

-- ---------------------------------------------------------------------------
-- Sinkronisasi Mobile <-> Web (T19, T22, T23, T24, T38, T39)
-- ---------------------------------------------------------------------------
ALTER TABLE users ADD COLUMN IF NOT EXISTS riwayat_alergi TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS wajib_ganti_sandi BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE sesi_skrining ADD COLUMN IF NOT EXISTS client_uuid TEXT;
ALTER TABLE sesi_skrining ADD COLUMN IF NOT EXISTS lokasi_nyeri TEXT;
ALTER TABLE sesi_skrining ADD COLUMN IF NOT EXISTS jam_makan_terakhir TEXT;
ALTER TABLE sesi_skrining ADD COLUMN IF NOT EXISTS keluhan_tambahan TEXT;
ALTER TABLE sesi_skrining ADD COLUMN IF NOT EXISTS cf_dugaan_akhir REAL;
ALTER TABLE sesi_skrining ADD COLUMN IF NOT EXISTS metadata_klinis JSONB;
CREATE UNIQUE INDEX IF NOT EXISTS idx_sesi_user_client_uuid
  ON sesi_skrining(user_id, client_uuid)
  WHERE client_uuid IS NOT NULL;

-- Ekstensi KB v2 data-driven (K4/K5/K10/K13: CF pakar, panduan edukasi praktis, jalur skrining, tipe jawaban, opsi CF_user)
ALTER TABLE versi_kb ADD COLUMN IF NOT EXISTS panduan_edukasi JSONB;
ALTER TABLE versi_kb ADD COLUMN IF NOT EXISTS jalur_skrining JSONB;
ALTER TABLE versi_kb ADD COLUMN IF NOT EXISTS catatan_revisi_admin TEXT;
ALTER TABLE aturan ADD COLUMN IF NOT EXISTS cf_pakar REAL;
ALTER TABLE penyakit_versi ADD COLUMN IF NOT EXISTS edukasi_lanjutan JSONB;
ALTER TABLE gejala_versi ADD COLUMN IF NOT EXISTS tipe_jawaban TEXT;
ALTER TABLE gejala_versi ADD COLUMN IF NOT EXISTS petunjuk_jawaban TEXT;
ALTER TABLE gejala_versi ADD COLUMN IF NOT EXISTS opsi_jawaban JSONB;
ALTER TABLE gejala_versi ADD COLUMN IF NOT EXISTS pertanyaan_per_jalur JSONB;
ALTER TABLE gejala_versi ADD COLUMN IF NOT EXISTS khusus_perempuan_reproduktif BOOLEAN;

CREATE TABLE IF NOT EXISTS notifikasi (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tipe TEXT NOT NULL DEFAULT 'SYSTEM' CHECK (tipe IN ('DOCTOR_NOTE', 'REMINDER', 'SYSTEM')),
  judul TEXT NOT NULL,
  pesan TEXT NOT NULL,
  session_id INTEGER REFERENCES sesi_skrining(id) ON DELETE SET NULL,
  dibaca BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifikasi_user ON notifikasi(user_id, created_at DESC);

-- Pembersihan otomatis label lama pada database yang sudah terinisialisasi sebelumnya.
UPDATE users SET nama = 'Admin Sistem Screna' WHERE nama = 'Admin Sistem Healio';
UPDATE versi_kb
SET catatan = 'Paket awal pertanyaan skrining dan edukasi pencernaan Screna'
WHERE catatan LIKE '%PRD Healio%' OR catatan LIKE '%R01-R20%';
UPDATE versi_kb
SET disclaimer = REPLACE(disclaimer, 'Healio', 'Screna')
WHERE disclaimer LIKE '%Healio%';

-- Kolom dokumen STR dipindah ke skema agar tidak menjalankan DDL saat login Pakar.
ALTER TABLE profil_dokter ADD COLUMN IF NOT EXISTS dokumen_str TEXT;

-- Indeks performa untuk riwayat, detail sesi, berbagi, analitik, notifikasi, dan audit.
CREATE INDEX IF NOT EXISTS idx_jawaban_sesi ON jawaban_skrining(sesi_id, urutan);
CREATE INDEX IF NOT EXISTS idx_jejak_sesi ON jejak_inferensi(sesi_id, urutan);
CREATE INDEX IF NOT EXISTS idx_berbagi_sesi ON berbagi_hasil(sesi_id);
CREATE INDEX IF NOT EXISTS idx_berbagi_pasien ON berbagi_hasil(pasien_id);
CREATE INDEX IF NOT EXISTS idx_sesi_created_at ON sesi_skrining(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sesi_triase ON sesi_skrining(kode_triase);
CREATE INDEX IF NOT EXISTS idx_users_peran_aktif ON users(peran, aktif);
CREATE INDEX IF NOT EXISTS idx_notifikasi_user_unread ON notifikasi(user_id, dibaca) WHERE dibaca = FALSE;
CREATE INDEX IF NOT EXISTS idx_log_audit_user_waktu ON log_audit(user_id, waktu DESC);
