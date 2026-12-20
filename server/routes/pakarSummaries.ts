import { Elysia } from 'elysia';
import type { AppContext } from '../context';
import type { PgDatabase } from '../db/client';
import type { TriageCode } from '../../shared/types';
import { HttpError, requireUser, toIso } from '../lib/http';

export type PakarReviewStatus = 'Baru' | 'Ditinjau';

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
}

const INITIAL_PAKAR_SUMMARIES: Array<{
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
}> = [
  {
    kode: 'SKR-2026-0101',
    usiaTahun: 54,
    daysAgo: 1,
    keluhanUtama: 'Nyeri perut kanan bawah hebat & tanda bahaya perdarahan',
    kodeTriase: 'T1',
    labelTriase: 'Gawat Darurat',
    dugaanUtama: 'P05 • Apendisitis Akut',
    aturanAktif: ['R01', 'R11'],
    status: 'Baru',
    daysRemaining: 6,
  },
  {
    kode: 'SKR-2026-0102',
    usiaTahun: 36,
    daysAgo: 2,
    keluhanUtama: 'Rasa panas di dada (heartburn) > 14 hari & regurgitasi asam',
    kodeTriase: 'T2',
    labelTriase: 'Perlu Konsultasi Dokter',
    dugaanUtama: 'P01 • GERD',
    aturanAktif: ['R03', 'R14'],
    status: 'Baru',
    daysRemaining: 13,
  },
  {
    kode: 'SKR-2026-0103',
    usiaTahun: 28,
    daysAgo: 3,
    keluhanUtama: 'Nyeri ulu hati ringan, mual, dan perut begah < 14 hari',
    kodeTriase: 'T3',
    labelTriase: 'Perawatan Mandiri & Pemantauan',
    dugaanUtama: 'P02 • Gastritis',
    aturanAktif: ['R05', 'R15'],
    status: 'Ditinjau',
    daysRemaining: 11,
  },
  {
    kode: 'SKR-2026-0104',
    usiaTahun: 62,
    daysAgo: 4,
    keluhanUtama: 'BAB cair berulang pada kelompok rentan dengan lemas',
    kodeTriase: 'T2',
    labelTriase: 'Perlu Konsultasi Dokter',
    dugaanUtama: 'P03 • Diare Akut',
    aturanAktif: ['R07', 'R16'],
    status: 'Ditinjau',
    daysRemaining: 4,
  },
  {
    kode: 'SKR-2026-0105',
    usiaTahun: 45,
    daysAgo: 10,
    keluhanUtama: 'Sulit BAB lebih dari 3 minggu disertai nyeri perut bawah',
    kodeTriase: 'T2',
    labelTriase: 'Perlu Konsultasi Dokter',
    dugaanUtama: 'P04 • Konstipasi',
    aturanAktif: ['R10', 'R18'],
    status: 'Baru',
    daysRemaining: -2,
  },
  {
    kode: 'SKR-2026-0106',
    usiaTahun: 31,
    daysAgo: 12,
    keluhanUtama: 'Mual dan rasa perih di ulu hati setelah makan',
    kodeTriase: 'T3',
    labelTriase: 'Perawatan Mandiri & Pemantauan',
    dugaanUtama: 'P02 • Gastritis',
    aturanAktif: ['R05', 'R15'],
    status: 'Ditinjau',
    daysRemaining: 5,
    revoked: true,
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
  `);

  const existing = await db.query<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM ringkasan_masuk_pakar');
  if (Number(existing.rows[0]?.cnt ?? 0) > 0) return;

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  for (const item of INITIAL_PAKAR_SUMMARIES) {
    const tanggal = new Date(now - item.daysAgo * dayMs).toISOString();
    const kedaluwarsa = new Date(now + item.daysRemaining * dayMs).toISOString();
    const dicabut = item.revoked ? new Date(now - dayMs).toISOString() : null;

    await db.query(
      `INSERT INTO ringkasan_masuk_pakar (
        kode, usia_tahun, tanggal_skrining, keluhan_utama, kode_triase, label_triase,
        dugaan_utama, aturan_aktif, status, kedaluwarsa, dicabut_pada
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11)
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

export const pakarSummariesRoutes = ({ db }: AppContext) =>
  new Elysia({ prefix: '/api/pakar/summaries' }).get(
    '/',
    async ({ headers, query }): Promise<PakarSummaryListResponse> => {
      const pakar = await requireUser(db, headers, { roles: ['dokter'] });
      if (pakar.statusVerifikasi !== 'VERIFIED') {
        throw new HttpError(403, 'Akses Dasbor Pakar hanya tersedia bagi dokter dengan STR Terverifikasi.');
      }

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
    }
  );
