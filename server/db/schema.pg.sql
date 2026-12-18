-- Skema PostgreSQL Healio Fase 2 (Dokumen PAIM)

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
ALTER TABLE versi_kb ADD COLUMN IF NOT EXISTS laporan_regresi JSONB;
ALTER TABLE versi_kb ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE jejak_inferensi ADD COLUMN IF NOT EXISTS fakta_cocok JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_sesi_user ON sesi_skrining(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_berbagi_token ON berbagi_hasil(token_akses);
CREATE INDEX IF NOT EXISTS idx_berbagi_dokter ON berbagi_hasil(dokter_id);
CREATE INDEX IF NOT EXISTS idx_audit_waktu ON log_audit(waktu DESC);
