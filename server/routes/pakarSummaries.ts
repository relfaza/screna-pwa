import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { PgDatabase } from '../db/client';
import type { TriageCode } from '../../shared/types';
import { writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, HttpError, notFound, parseIntParam, requireUser, toIso, toIsoOrNull } from '../lib/http';

export type PakarReviewStatus = 'Baru' | 'Ditinjau';

export interface PakarSymptomAnswer {
  kode: string;
  label: string;
  jawaban: string;
  isRedFlag?: boolean;
}

export interface PakarRuleTrace {
  kode: string;
  judul: string;
  alasan: string;
  prioritas: number;
}

export interface PakarSummaryItem {
  id: number;
  kode: string;
  usiaTahun: number;
  tanggal: string;
  keluhanUtama: string;
  kodeTriase: TriageCode;
  labelTriase: string;
  dugaanUtama: string;
  aturanAktif: string[];
  status: PakarReviewStatus;
  sisaHariAkses: number;
  isExpired: boolean;
  alasanKedaluwarsa: 'expired' | 'revoked' | null;
  kedaluwarsa: string;
}

export interface PakarSummaryDetail extends PakarSummaryItem {
  jawabanGejala: PakarSymptomAnswer[];
  faktaKontekstual: {
    durasiHari: number;
    durasiLabel: string;
    kelompokRentan: string;
    tandaWaspada: string;
    adaTandaWaspada: boolean;
  };
  jejakAturan: PakarRuleTrace[];
  catatanDokter: string | null;
  catatanOlehNama: string | null;
  catatanWaktu: string | null;
}

export interface PakarSummaryListResponse {
  items: PakarSummaryItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface SummaryRow {
  id: number;
  kode: string;
  usia_tahun: number;
  tanggal_skrining: Date | string;
  keluhan_utama: string;
  kode_triase: TriageCode;
  label_triase: string;
  dugaan_utama: string;
  aturan_aktif: string[];
  status: PakarReviewStatus;
  kedaluwarsa: Date | string;
  dicabut_pada: Date | string | null;
  jawaban_gejala?: PakarSymptomAnswer[];
  durasi_hari?: number;
  kelompok_rentan?: string;
  tanda_waspada?: string;
  ada_tanda_waspada?: boolean;
  jejak_aturan?: PakarRuleTrace[];
  catatan_dokter?: string | null;
  catatan_oleh_nama?: string | null;
  catatan_waktu?: Date | string | null;
}

interface SeedSummarySpec {
  kode: string;
  usiaTahun: number;
  daysAgo: number;
  keluhanUtama: string;
  kodeTriase: TriageCode;
  labelTriase: string;
  dugaanUtama: string;
  aturanAktif: string[];
  status: PakarReviewStatus;
  daysRemaining: number;
  revoked?: boolean;
  durasiHari: number;
  kelompokRentan: string;
  tandaWaspada: string;
  adaTandaWaspada: boolean;
  jawabanGejala: PakarSymptomAnswer[];
  jejakAturan: PakarRuleTrace[];
  catatanDokter?: string | null;
}

const INITIAL_PAKAR_SUMMARIES: SeedSummarySpec[] = [
  {
    kode: 'SKR-2026-0101',
    usiaTahun: 54,
    daysAgo: 1,
    keluhanUtama: 'Nyeri perut kanan bawah hebat & tanda bahaya perdarahan',
    kodeTriase: 'T1',
    labelTriase: 'Gawat Darurat',
    dugaanUtama: 'Apendisitis Akut (P05)',
    aturanAktif: ['R-RF-01', 'R-APEND-01'],
    status: 'Baru',
    daysRemaining: 6,
    durasiHari: 2,
    kelompokRentan: 'Tidak ada',
    tandaWaspada: 'Nyeri akut kanan bawah & BAB hitam',
    adaTandaWaspada: true,
    jawabanGejala: [
      { kode: 'G18', label: 'BAB berwarna hitam seperti aspal / berdarah', jawaban: 'Ya', isRedFlag: true },
      { kode: 'G15', label: 'Nyeri berpindah ke perut kanan bawah', jawaban: 'Ya, berat', isRedFlag: true },
      { kode: 'G16', label: 'Nyeri bertambah saat ditekan atau bergerak', jawaban: 'Ya' },
      { kode: 'G06', label: 'Mual atau muntah menyertai keluhan', jawaban: 'Ya, sering' },
      { kode: 'G11', label: 'Demam tinggi (≥ 38°C)', jawaban: 'Ya' },
      { kode: 'G01', label: 'Rasa panas terbakar di dada (heartburn)', jawaban: 'Tidak' },
    ],
    jejakAturan: [
      {
        kode: 'Aturan R-RF-01',
        judul: 'Deteksi Red Flag Saluran Cerna (Prioritas 1)',
        alasan: 'Gejala tanda bahaya (BAB hitam / melena) aktif — aturan deterministik langsung menetapkan triase T1 Gawat Darurat.',
        prioritas: 1,
      },
      {
        kode: 'Aturan R-APEND-01',
        judul: 'Pola Nyeri Kuadran Kanan Bawah Akut',
        alasan: 'Kombinasi nyeri pindah ke perut kanan bawah, nyeri tekan/gerak, demam, dan mual mengarah kuat pada dugaan Apendisitis Akut.',
        prioritas: 1,
      },
    ],
  },
  {
    kode: 'SKR-2026-0102',
    usiaTahun: 36,
    daysAgo: 2,
    keluhanUtama: 'Rasa panas di dada (heartburn) > 14 hari & regurgitasi asam',
    kodeTriase: 'T2',
    labelTriase: 'Perlu Konsultasi Dokter',
    dugaanUtama: 'GERD (Refluks Gastroesofageal)',
    aturanAktif: ['R-GERD-04', 'R-RF-01'],
    status: 'Baru',
    daysRemaining: 13,
    durasiHari: 18,
    kelompokRentan: 'Tidak ada',
    tandaWaspada: 'Tidak ditemukan',
    adaTandaWaspada: false,
    jawabanGejala: [
      { kode: 'G01', label: 'Rasa panas terbakar di dada (heartburn)', jawaban: 'Ya, sering' },
      { kode: 'G02', label: 'Cairan asam atau pahit naik ke tenggorokan', jawaban: 'Ya' },
      { kode: 'G03', label: 'Keluhan memburuk saat berbaring setelah makan', jawaban: 'Ya' },
      { kode: 'G04', label: 'Sering bersendawa atau terasa mengganjal', jawaban: 'Kadang-kadang' },
      { kode: 'G17', label: 'Muntah darah atau BAB hitam', jawaban: 'Tidak' },
      { kode: 'G20', label: 'Kesulitan menelan progresif (disfagia)', jawaban: 'Tidak' },
    ],
    jejakAturan: [
      {
        kode: 'Aturan R-GERD-04',
        judul: 'Eskalasi Durasi GERD > 14 Hari',
        alasan: 'Gejala heartburn dan regurgitasi asam telah berlangsung 18 hari (melebihi ambang 14 hari), sehingga dieskalasi ke T2 Perlu Konsultasi Dokter.',
        prioritas: 2,
      },
      {
        kode: 'Aturan R-RF-01',
        judul: 'Verifikasi Bebas Tanda Bahaya (Red Flag Negatif)',
        alasan: 'Tidak ditemukan hematemesis, melena, ataupun disfagia progresif sehingga tidak masuk kategori T1 Gawat Darurat.',
        prioritas: 1,
      },
    ],
  },
  {
    kode: 'SKR-2026-0103',
    usiaTahun: 28,
    daysAgo: 3,
    keluhanUtama: 'Nyeri ulu hati ringan, mual, dan perut begah < 14 hari',
    kodeTriase: 'T3',
    labelTriase: 'Perawatan Mandiri & Pemantauan',
    dugaanUtama: 'Gastritis / Dispepsia Fungsional (P02)',
    aturanAktif: ['R-GAST-02', 'R-TRIASE-03'],
    status: 'Ditinjau',
    daysRemaining: 11,
    durasiHari: 4,
    kelompokRentan: 'Tidak ada',
    tandaWaspada: 'Tidak ditemukan',
    adaTandaWaspada: false,
    jawabanGejala: [
      { kode: 'G05', label: 'Nyeri atau perih di ulu hati', jawaban: 'Ya' },
      { kode: 'G06', label: 'Mual ringan tanpa muntah hebat', jawaban: 'Kadang-kadang' },
      { kode: 'G07', label: 'Perut terasa begah atau cepat kenyang', jawaban: 'Ya' },
      { kode: 'G08', label: 'Riwayat konsumsi obat pereda nyeri (OAINS)', jawaban: 'Tidak' },
      { kode: 'G17', label: 'Tanda perdarahan saluran cerna', jawaban: 'Tidak' },
    ],
    jejakAturan: [
      {
        kode: 'Aturan R-GAST-02',
        judul: 'Pola Dispepsia / Gastritis Ringan',
        alasan: 'Kombinasi nyeri ulu hati, mual ringan, dan rasa penuh tanpa red flag cocok dengan pola Gastritis ringan.',
        prioritas: 2,
      },
      {
        kode: 'Aturan R-TRIASE-03',
        judul: 'Triase Perawatan Mandiri (< 14 Hari, Non-Rentan)',
        alasan: 'Durasi keluhan 4 hari, pasien tidak termasuk kelompok rentan, dan tidak ada tanda waspada sehingga direkomendasikan T3 Perawatan Mandiri.',
        prioritas: 3,
      },
    ],
    catatanDokter:
      'Anjurkan pola makan porsi kecil namun sering, hindari kopi/makanan pedas-asam sementara, dan pantau gejala dalam 24–48 jam. Segera konsultasi bila nyeri memberat.',
  },
  {
    kode: 'SKR-2026-0104',
    usiaTahun: 62,
    daysAgo: 4,
    keluhanUtama: 'BAB cair berulang pada kelompok rentan dengan lemas',
    kodeTriase: 'T2',
    labelTriase: 'Perlu Konsultasi Dokter',
    dugaanUtama: 'Diare Akut (P03)',
    aturanAktif: ['R-DIARE-03', 'R-RENTAN-01'],
    status: 'Ditinjau',
    daysRemaining: 4,
    durasiHari: 2,
    kelompokRentan: 'Lansia (≥ 60 tahun)',
    tandaWaspada: 'Risiko dehidrasi pada lansia',
    adaTandaWaspada: true,
    jawabanGejala: [
      { kode: 'G09', label: 'BAB cair lebih dari 3 kali dalam 24 jam', jawaban: 'Ya, sering' },
      { kode: 'G10', label: 'Perut mulas atau melilit', jawaban: 'Ya' },
      { kode: 'G06', label: 'Mual menyertai diare', jawaban: 'Kadang-kadang' },
      { kode: 'G19', label: 'Tanda dehidrasi berat (tidak BAK > 8 jam / pingsan)', jawaban: 'Tidak' },
    ],
    jejakAturan: [
      {
        kode: 'Aturan R-DIARE-03',
        judul: 'Identifikasi Pola Diare Akut',
        alasan: 'Frekuensi BAB cair > 3x/hari disertai mulas selama 2 hari mengarah pada Diare Akut.',
        prioritas: 2,
      },
      {
        kode: 'Aturan R-RENTAN-01',
        judul: 'Eskalasi Kelompok Rentan (Lansia)',
        alasan: 'Pasien berusia 62 tahun (kelompok rentan) dengan diare akut — dieskalasi ke T2 Perlu Konsultasi Dokter untuk pencegahan dehidrasi.',
        prioritas: 2,
      },
    ],
    catatanDokter:
      'Prioritaskan rehidrasi oral bertahap dan jadwalkan pemeriksaan dokter dalam 12–24 jam mengingat usia pasien 62 tahun.',
  },
  {
    kode: 'SKR-2026-0105',
    usiaTahun: 45,
    daysAgo: 10,
    keluhanUtama: 'Sulit BAB lebih dari 3 minggu disertai nyeri perut bawah',
    kodeTriase: 'T2',
    labelTriase: 'Perlu Konsultasi Dokter',
    dugaanUtama: 'Konstipasi Kronis (P04)',
    aturanAktif: ['R-KONST-02', 'R-TRIASE-02'],
    status: 'Baru',
    daysRemaining: -2,
    durasiHari: 24,
    kelompokRentan: 'Tidak ada',
    tandaWaspada: 'Durasi konstipasi > 21 hari',
    adaTandaWaspada: true,
    jawabanGejala: [
      { kode: 'G12', label: 'Frekuensi BAB < 3 kali per minggu', jawaban: 'Ya' },
      { kode: 'G13', label: 'Feses keras dan harus mengejan kuat', jawaban: 'Ya, sering' },
      { kode: 'G18', label: 'Perdarahan saat BAB', jawaban: 'Tidak' },
    ],
    jejakAturan: [
      {
        kode: 'Aturan R-KONST-02',
        judul: 'Konstipasi Kronis (≥ 21 Hari)',
        alasan: 'Kesulitan defekasi telah berlangsung 24 hari sehingga memerlukan evaluasi dokter.',
        prioritas: 2,
      },
    ],
  },
  {
    kode: 'SKR-2026-0106',
    usiaTahun: 31,
    daysAgo: 12,
    keluhanUtama: 'Mual dan rasa perih di ulu hati setelah makan',
    kodeTriase: 'T3',
    labelTriase: 'Perawatan Mandiri & Pemantauan',
    dugaanUtama: 'Gastritis / Dispepsia (P02)',
    aturanAktif: ['R-GAST-02', 'R-TRIASE-03'],
    status: 'Ditinjau',
    daysRemaining: 5,
    revoked: true,
    durasiHari: 3,
    kelompokRentan: 'Tidak ada',
    tandaWaspada: 'Tidak ditemukan',
    adaTandaWaspada: false,
    jawabanGejala: [
      { kode: 'G05', label: 'Nyeri atau perih di ulu hati', jawaban: 'Ya' },
      { kode: 'G06', label: 'Mual setelah makan', jawaban: 'Kadang-kadang' },
    ],
    jejakAturan: [
      {
        kode: 'Aturan R-GAST-02',
        judul: 'Dispepsia Ringan Tanpa Red Flag',
        alasan: 'Keluhan ringan berdurasi 3 hari tanpa faktor risiko maupun tanda bahaya.',
        prioritas: 3,
      },
    ],
  },
];

async function ensurePakarSummariesTable(db: PgDatabase): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS ringkasan_masuk_pakar (
      id SERIAL PRIMARY KEY,
      kode TEXT NOT NULL UNIQUE,
      usia_tahun INTEGER NOT NULL,
      tanggal_skrining TIMESTAMPTZ NOT NULL,
      keluhan_utama TEXT NOT NULL,
      kode_triase TEXT NOT NULL CHECK (kode_triase IN ('T1', 'T2', 'T3')),
      label_triase TEXT NOT NULL,
      dugaan_utama TEXT NOT NULL,
      aturan_aktif JSONB NOT NULL DEFAULT '[]'::jsonb,
      status TEXT NOT NULL DEFAULT 'Baru' CHECK (status IN ('Baru', 'Ditinjau')),
      kedaluwarsa TIMESTAMPTZ NOT NULL,
      dicabut_pada TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE ringkasan_masuk_pakar ADD COLUMN IF NOT EXISTS jawaban_gejala JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE ringkasan_masuk_pakar ADD COLUMN IF NOT EXISTS durasi_hari INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE ringkasan_masuk_pakar ADD COLUMN IF NOT EXISTS kelompok_rentan TEXT NOT NULL DEFAULT 'Tidak ada';
    ALTER TABLE ringkasan_masuk_pakar ADD COLUMN IF NOT EXISTS tanda_waspada TEXT NOT NULL DEFAULT 'Tidak ditemukan';
    ALTER TABLE ringkasan_masuk_pakar ADD COLUMN IF NOT EXISTS ada_tanda_waspada BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE ringkasan_masuk_pakar ADD COLUMN IF NOT EXISTS jejak_aturan JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE ringkasan_masuk_pakar ADD COLUMN IF NOT EXISTS catatan_dokter TEXT;
    ALTER TABLE ringkasan_masuk_pakar ADD COLUMN IF NOT EXISTS catatan_dokter_oleh INTEGER REFERENCES users(id) ON DELETE SET NULL;
    ALTER TABLE ringkasan_masuk_pakar ADD COLUMN IF NOT EXISTS catatan_waktu TIMESTAMPTZ;
  `);

  const existing = await db.query<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM ringkasan_masuk_pakar');
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  if (Number(existing.rows[0]?.cnt ?? 0) === 0) {
    for (const item of INITIAL_PAKAR_SUMMARIES) {
      const tanggal = new Date(now - item.daysAgo * dayMs).toISOString();
      const kedaluwarsa = new Date(now + item.daysRemaining * dayMs).toISOString();
      const dicabut = item.revoked ? new Date(now - dayMs).toISOString() : null;

      await db.query(
        `INSERT INTO ringkasan_masuk_pakar (
          kode, usia_tahun, tanggal_skrining, keluhan_utama, kode_triase, label_triase,
          dugaan_utama, aturan_aktif, status, kedaluwarsa, dicabut_pada,
          jawaban_gejala, durasi_hari, kelompok_rentan, tanda_waspada, ada_tanda_waspada,
          jejak_aturan, catatan_dokter, catatan_waktu
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12::jsonb, $13, $14, $15, $16, $17::jsonb, $18, $19)
        ON CONFLICT (kode) DO NOTHING`,
        [
          item.kode,
          item.usiaTahun,
          tanggal,
          item.keluhanUtama,
          item.kodeTriase,
          item.labelTriase,
          item.dugaanUtama,
          JSON.stringify(item.aturanAktif),
          item.status,
          kedaluwarsa,
          dicabut,
          JSON.stringify(item.jawabanGejala),
          item.durasiHari,
          item.kelompokRentan,
          item.tandaWaspada,
          item.adaTandaWaspada,
          JSON.stringify(item.jejakAturan),
          item.catatanDokter ?? null,
          item.catatanDokter ? new Date(now - dayMs).toISOString() : null,
        ]
      );
    }
    return;
  }

  // Backfill detail klinis untuk baris seed Tahap 2 yang sebelumnya belum memiliki kolom detail Tahap 3.
  for (const item of INITIAL_PAKAR_SUMMARIES) {
    await db.query(
      `UPDATE ringkasan_masuk_pakar
       SET dugaan_utama = $2,
           aturan_aktif = $3::jsonb,
           jawaban_gejala = $4::jsonb,
           durasi_hari = $5,
           kelompok_rentan = $6,
           tanda_waspada = $7,
           ada_tanda_waspada = $8,
           jejak_aturan = $9::jsonb,
           catatan_dokter = COALESCE(catatan_dokter, $10)
       WHERE kode = $1 AND jsonb_array_length(jawaban_gejala) = 0`,
      [
        item.kode,
        item.dugaanUtama,
        JSON.stringify(item.aturanAktif),
        JSON.stringify(item.jawabanGejala),
        item.durasiHari,
        item.kelompokRentan,
        item.tandaWaspada,
        item.adaTandaWaspada,
        JSON.stringify(item.jejakAturan),
        item.catatanDokter ?? null,
      ]
    );
  }
}

function mapSummaryRow(r: SummaryRow): PakarSummaryItem {
  const now = Date.now();
  const expMs = new Date(r.kedaluwarsa).getTime();
  const isRevoked = Boolean(r.dicabut_pada);
  const diffMs = expMs - now;
  const remainingDays = isRevoked || diffMs <= 0 ? 0 : Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  const isExpired = isRevoked || remainingDays <= 0;

  return {
    id: r.id,
    kode: r.kode,
    usiaTahun: Number(r.usia_tahun),
    tanggal: toIso(r.tanggal_skrining),
    keluhanUtama: r.keluhan_utama,
    kodeTriase: r.kode_triase,
    labelTriase: r.label_triase,
    dugaanUtama: r.dugaan_utama,
    aturanAktif: Array.isArray(r.aturan_aktif) ? r.aturan_aktif : [],
    status: r.status,
    sisaHariAkses: remainingDays,
    isExpired,
    alasanKedaluwarsa: isRevoked ? 'revoked' : remainingDays <= 0 ? 'expired' : null,
    kedaluwarsa: toIso(r.kedaluwarsa),
  };
}

function mapDetailRow(r: SummaryRow): PakarSummaryDetail {
  const base = mapSummaryRow(r);
  const durasiHari = Number(r.durasi_hari ?? 0);
  return {
    ...base,
    jawabanGejala: Array.isArray(r.jawaban_gejala) ? r.jawaban_gejala : [],
    faktaKontekstual: {
      durasiHari,
      durasiLabel: durasiHari > 0 ? `${durasiHari} hari` : '< 1 hari',
      kelompokRentan: r.kelompok_rentan || 'Tidak ada',
      tandaWaspada: r.tanda_waspada || 'Tidak ditemukan',
      adaTandaWaspada: Boolean(r.ada_tanda_waspada),
    },
    jejakAturan: Array.isArray(r.jejak_aturan) ? r.jejak_aturan : [],
    catatanDokter: r.catatan_dokter ?? null,
    catatanOlehNama: r.catatan_oleh_nama ?? null,
    catatanWaktu: toIsoOrNull(r.catatan_waktu ?? null),
  };
}

async function requireVerifiedPakar(db: PgDatabase, headers: Record<string, string | undefined>) {
  const pakar = await requireUser(db, headers, { roles: ['dokter'] });
  if (pakar.statusVerifikasi !== 'VERIFIED') {
    throw new HttpError(403, 'Akses Dashboard Pakar hanya tersedia bagi dokter dengan STR Terverifikasi.');
  }
  return pakar;
}

async function loadDetailRow(db: PgDatabase, id: number): Promise<SummaryRow | null> {
  const { rows } = await db.query<SummaryRow>(
    `SELECT r.id, r.kode, r.usia_tahun, r.tanggal_skrining, r.keluhan_utama, r.kode_triase, r.label_triase,
            r.dugaan_utama, r.aturan_aktif, r.status, r.kedaluwarsa, r.dicabut_pada,
            r.jawaban_gejala, r.durasi_hari, r.kelompok_rentan, r.tanda_waspada, r.ada_tanda_waspada,
            r.jejak_aturan, r.catatan_dokter, u.nama AS catatan_oleh_nama, r.catatan_waktu
     FROM ringkasan_masuk_pakar r
     LEFT JOIN users u ON u.id = r.catatan_dokter_oleh
     WHERE r.id = $1`,
    [id]
  );
  return rows[0] ?? null;
}

export const pakarSummariesRoutes = ({ db }: AppContext) => {
  const handleSaveNote = async ({
    headers,
    params,
    body,
  }: {
    headers: Record<string, string | undefined>;
    params: { id: string };
    body: { catatan: string };
  }) => {
    const pakar = await requireVerifiedPakar(db, headers);
    await ensurePakarSummariesTable(db);

    const id = parseIntParam(params.id, 'ID ringkasan');
    const catatan = body.catatan.trim();
    if (!catatan) throw badRequest('Catatan tindak lanjut wajib diisi.');
    if (catatan.length > 2000) throw badRequest('Catatan tindak lanjut maksimal 2000 karakter.');

    const existing = await loadDetailRow(db, id);
    if (!existing) throw notFound('Ringkasan skrining tidak ditemukan.');

    const mappedExisting = mapDetailRow(existing);
    if (mappedExisting.isExpired) {
      throw new HttpError(410, 'Akses ringkasan ini telah kedaluwarsa atau dicabut oleh pasien.');
    }

    await db.transaction(async (tx) => {
      await tx.query(
        `UPDATE ringkasan_masuk_pakar
         SET catatan_dokter = $2, catatan_dokter_oleh = $3, catatan_waktu = NOW(), status = 'Ditinjau'
         WHERE id = $1`,
        [id, catatan, pakar.id]
      );

      await writeAuditLog(tx, {
        userId: pakar.id,
        peran: pakar.peran,
        aksi: 'Menyimpan Catatan Tindak Lanjut',
        entitas: `Ringkasan Skrining • ${existing.kode} (Usia ${existing.usia_tahun} tahun)`,
        entitasId: id,
        detail: `Pelaku: ${pakar.nama} — Menyimpan catatan tindak lanjut (${existing.kode_triase}); status diperbarui ke Ditinjau`,
        ip: clientIp(headers),
      });
    });

    const updated = (await loadDetailRow(db, id))!;
    return {
      ok: true as const,
      detail: mapDetailRow(updated),
      message: 'Catatan tindak lanjut tersimpan dan terlihat oleh pasien',
    };
  };

  return new Elysia({ prefix: '/api/pakar/summaries' })
    .get('/', async ({ headers, query }): Promise<PakarSummaryListResponse> => {
      await requireVerifiedPakar(db, headers);
      await ensurePakarSummariesTable(db);

      const statusParam = typeof query.status === 'string' ? query.status.trim() : 'semua';
      const q = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';
      const sortAsc = String(query.sort ?? 'tanggal_desc').toLowerCase() === 'tanggal_asc';
      const pageSize = Math.max(1, Math.min(50, Number(query.pageSize) || 3));
      const requestedPage = Math.max(1, Number(query.page) || 1);

      const orderSql = sortAsc ? 'tanggal_skrining ASC, id ASC' : 'tanggal_skrining DESC, id DESC';
      const { rows } = await db.query<SummaryRow>(
        `SELECT id, kode, usia_tahun, tanggal_skrining, keluhan_utama, kode_triase, label_triase,
                dugaan_utama, aturan_aktif, status, kedaluwarsa, dicabut_pada
         FROM ringkasan_masuk_pakar
         ORDER BY ${orderSql}`
      );

      let items = rows.map(mapSummaryRow);

      if (statusParam === 'Baru' || statusParam === 'Ditinjau') {
        items = items.filter((item) => item.status === statusParam);
      }

      if (q) {
        items = items.filter(
          (item) =>
            item.kode.toLowerCase().includes(q) ||
            item.keluhanUtama.toLowerCase().includes(q) ||
            item.kodeTriase.toLowerCase().includes(q) ||
            item.labelTriase.toLowerCase().includes(q) ||
            item.dugaanUtama.toLowerCase().includes(q) ||
            item.aturanAktif.some((code) => code.toLowerCase().includes(q)) ||
            `${item.usiaTahun} tahun`.includes(q) ||
            (item.isExpired && 'kedaluwarsa'.includes(q))
        );
      }

      const total = items.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const page = Math.min(requestedPage, totalPages);
      const offset = (page - 1) * pageSize;

      return {
        items: items.slice(offset, offset + pageSize),
        total,
        page,
        pageSize,
        totalPages,
      };
    })
    .get('/:id', async ({ headers, params }): Promise<PakarSummaryDetail> => {
      await requireVerifiedPakar(db, headers);
      await ensurePakarSummariesTable(db);

      const id = parseIntParam(params.id, 'ID ringkasan');
      const row = await loadDetailRow(db, id);
      if (!row) throw notFound('Ringkasan skrining tidak ditemukan.');

      const detail = mapDetailRow(row);
      if (detail.isExpired) {
        throw new HttpError(410, 'Akses ringkasan ini telah kedaluwarsa atau dicabut oleh pasien.');
      }

      return detail;
    })
    .post('/:id/note', handleSaveNote, {
      body: t.Object({
        catatan: t.String(),
      }),
    })
    .patch('/:id/note', handleSaveNote, {
      body: t.Object({
        catatan: t.String(),
      }),
    });
};
