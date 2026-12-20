import { Elysia } from 'elysia';
import type { AppContext } from '../context';
import type { PgDatabase } from '../db/client';
import { runRegressionSuite } from '../../shared/clinicalVignettes';
import { writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, notFound, requireUser, toIso, toIsoOrNull } from '../lib/http';

export type ConditionReleaseStatus = 'Draf' | 'Tervalidasi' | 'Terbit';

export interface ConditionReleaseItem {
  code: string;
  name: string;
  version: string;
  status: ConditionReleaseStatus;
  activeRulesCount: number;
  summary: string;
  regressionPassed: boolean | null;
  publishedAt: string | null;
  updatedAt: string;
}

export interface KbRegressionSummary {
  passed: boolean;
  needsRevision: boolean;
  passedCases: number;
  totalCases: number;
  tcPassed: number;
  tcTotal: number;
  vignettePassed: number;
  vignetteTotal: number;
  triageAccuracy: number;
  redFlagSensitivity: number;
  testedTargets: string[];
  executedAt: string;
}

interface ReleaseRow {
  kode: string;
  nama: string;
  versi: string;
  status: ConditionReleaseStatus;
  jumlah_aturan: number;
  ringkasan: string;
  uji_regresi_lulus: boolean | null;
  dipublikasikan_pada: Date | string | null;
  updated_at: Date | string;
}

const INITIAL_CONDITION_RELEASES: Array<{
  kode: string;
  urutan: number;
  nama: string;
  versi: string;
  status: ConditionReleaseStatus;
  jumlahAturan: number;
  ringkasan: string;
}> = [
  {
    kode: 'P01',
    urutan: 1,
    nama: 'GERD',
    versi: 'v2.4.0',
    status: 'Tervalidasi',
    jumlahAturan: 12,
    ringkasan: '12 aturan aktif • Ambang durasi > 14 hari memicu eskalasi T2; disfagia/hematemesis memicu T1.',
  },
  {
    kode: 'P02',
    urutan: 2,
    nama: 'Gastritis',
    versi: 'v2.1.3',
    status: 'Terbit',
    jumlahAturan: 9,
    ringkasan: '9 aturan aktif • Evaluasi nyeri epigastrium, penggunaan OAINS, dan tanda perdarahan saluran cerna.',
  },
  {
    kode: 'P03',
    urutan: 3,
    nama: 'Diare Akut',
    versi: 'v1.9.0',
    status: 'Draf',
    jumlahAturan: 11,
    ringkasan: '11 aturan aktif • Penilaian frekuensi BAB cair, tanda dehidrasi berat, dan demam tinggi.',
  },
  {
    kode: 'P04',
    urutan: 4,
    nama: 'Konstipasi',
    versi: 'v1.5.2',
    status: 'Tervalidasi',
    jumlahAturan: 8,
    ringkasan: '8 aturan aktif • Skrining frekuensi defekasi, nyeri abdomen progresif, dan penurunan berat badan.',
  },
  {
    kode: 'P05',
    urutan: 5,
    nama: 'Apendisitis Akut',
    versi: 'v3.0.1',
    status: 'Terbit',
    jumlahAturan: 7,
    ringkasan: '7 aturan aktif • Deteksi nyeri kuadran kanan bawah, demam, dan mual/muntah akut (prioritas T1).',
  },
];

export async function ensureReleaseTable(db: PgDatabase): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS rilis_kondisi_kb (
      kode TEXT PRIMARY KEY,
      urutan INTEGER NOT NULL,
      nama TEXT NOT NULL,
      versi TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Draf', 'Tervalidasi', 'Terbit')),
      jumlah_aturan INTEGER NOT NULL,
      ringkasan TEXT NOT NULL,
      uji_regresi_lulus BOOLEAN,
      dipublikasikan_oleh INTEGER REFERENCES users(id),
      dipublikasikan_pada TIMESTAMPTZ,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const existing = await db.query<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM rilis_kondisi_kb');
  if (Number(existing.rows[0]?.cnt ?? 0) > 0) return;

  for (const item of INITIAL_CONDITION_RELEASES) {
    await db.query(
      `INSERT INTO rilis_kondisi_kb (kode, urutan, nama, versi, status, jumlah_aturan, ringkasan, uji_regresi_lulus, dipublikasikan_pada)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (kode) DO NOTHING`,
      [
        item.kode,
        item.urutan,
        item.nama,
        item.versi,
        item.status,
        item.jumlahAturan,
        item.ringkasan,
        item.status === 'Terbit' ? true : null,
        item.status === 'Terbit' ? new Date().toISOString() : null,
      ]
    );
  }
}

function mapReleaseRow(r: ReleaseRow): ConditionReleaseItem {
  return {
    code: r.kode,
    name: r.nama,
    version: r.versi,
    status: r.status,
    activeRulesCount: Number(r.jumlah_aturan),
    summary: r.ringkasan,
    regressionPassed: r.uji_regresi_lulus,
    publishedAt: toIsoOrNull(r.dipublikasikan_pada),
    updatedAt: toIso(r.updated_at),
  };
}

async function listReleases(db: PgDatabase, queryText?: string): Promise<ConditionReleaseItem[]> {
  await ensureReleaseTable(db);
  const q = queryText?.trim() ? `%${queryText.trim().toLowerCase()}%` : null;
  const { rows } = await db.query<ReleaseRow>(
    `SELECT kode, nama, versi, status, jumlah_aturan, ringkasan, uji_regresi_lulus, dipublikasikan_pada, updated_at
     FROM rilis_kondisi_kb
     WHERE ($1::text IS NULL
            OR LOWER(nama) LIKE $1
            OR LOWER(versi) LIKE $1
            OR LOWER(kode) LIKE $1)
     ORDER BY urutan ASC`,
    [q]
  );
  return rows.map(mapReleaseRow);
}

export const adminKnowledgeBaseRoutes = ({ db, kb }: AppContext) => {
  let lastRegression: KbRegressionSummary | null = null;

  return new Elysia({ prefix: '/api/admin/knowledge-base' })
    .get('/', async ({ headers, query }) => {
      await requireUser(db, headers, { roles: ['admin'] });
      const q = typeof query.q === 'string' ? query.q : undefined;
      const items = await listReleases(db, q);
      return { items, lastRegression };
    })
    .post('/regression', async ({ headers }) => {
      const admin = await requireUser(db, headers, { roles: ['admin'] });
      await ensureReleaseTable(db);

      const allItems = await listReleases(db);
      const validatedItems = allItems.filter((item) => item.status === 'Tervalidasi');
      const report = runRegressionSuite(kb.kb);

      const tcPassed = report.tcDetails.filter((tc) => tc.passed).length;
      const tcTotal = report.tcDetails.length;
      const vignettePassed = report.vignetteDetails.filter((v) => v.passed).length;
      const vignetteTotal = report.totalVignettes;
      const passedCases = tcPassed + vignettePassed;
      const totalCases = tcTotal + vignetteTotal;
      const executedAt = new Date().toISOString();

      const testedTargets = validatedItems.map((item) => `${item.name} ${item.version}`);
      const summary: KbRegressionSummary = {
        passed: report.passed,
        needsRevision: !report.passed,
        passedCases,
        totalCases,
        tcPassed,
        tcTotal,
        vignettePassed,
        vignetteTotal,
        triageAccuracy: report.triageAccuracy,
        redFlagSensitivity: report.redFlagSensitivity,
        testedTargets,
        executedAt,
      };
      lastRegression = summary;

      const ip = clientIp(headers);
      await db.transaction(async (tx) => {
        if (validatedItems.length > 0) {
          await tx.query(
            `UPDATE rilis_kondisi_kb
             SET uji_regresi_lulus = $1, updated_at = NOW()
             WHERE status = 'Tervalidasi'`,
            [report.passed]
          );
          for (const item of validatedItems) {
            await writeAuditLog(tx, {
              userId: admin.id,
              peran: admin.peran,
              aksi: 'Menjalankan Uji Regresi',
              entitas: `Basis Pengetahuan • ${item.name} ${item.version}`,
              entitasId: item.code,
              detail: `Pelaku: ${admin.nama} — ${report.passed ? 'LULUS' : 'GAGAL (Perlu revisi Pakar)'}: ${passedCases}/${totalCases} kasus, akurasi triase ${report.triageAccuracy}%, sensitivitas red flag ${report.redFlagSensitivity}%`,
              ip,
            });
          }
        } else {
          await writeAuditLog(tx, {
            userId: admin.id,
            peran: admin.peran,
            aksi: 'Menjalankan Uji Regresi',
            entitas: 'Basis Pengetahuan',
            detail: `Pelaku: ${admin.nama} — ${report.passed ? 'LULUS' : 'GAGAL'}: ${passedCases}/${totalCases} kasus, akurasi triase ${report.triageAccuracy}%, sensitivitas red flag ${report.redFlagSensitivity}%`,
            ip,
          });
        }
      });

      const items = await listReleases(db);
      return {
        ok: true,
        report: summary,
        items,
      };
    })
    .post('/:code/publish', async ({ headers, params }) => {
      const admin = await requireUser(db, headers, { roles: ['admin'] });
      await ensureReleaseTable(db);

      const code = params.code.trim().toUpperCase();
      const existing = await db.query<ReleaseRow>(
        `SELECT kode, nama, versi, status, jumlah_aturan, ringkasan, uji_regresi_lulus, dipublikasikan_pada, updated_at
         FROM rilis_kondisi_kb WHERE kode = $1`,
        [code]
      );
      const row = existing.rows[0];
      if (!row) throw notFound('Kondisi basis pengetahuan tidak ditemukan.');

      if (row.status !== 'Tervalidasi') {
        throw badRequest(
          row.status === 'Draf'
            ? 'Versi berstatus Draf belum dapat dipublikasikan. Diperlukan validasi Pakar terlebih dahulu.'
            : 'Versi ini sudah berstatus Terbit.'
        );
      }

      if (row.uji_regresi_lulus === false) {
        throw badRequest('Publikasi ditahan karena uji regresi terakhir gagal. Diperlukan revisi oleh Pakar.');
      }

      // Pengecekan keselamatan klinis wajib sebelum publikasi
      const report = runRegressionSuite(kb.kb);
      if (!report.passed) {
        await db.query('UPDATE rilis_kondisi_kb SET uji_regresi_lulus = FALSE, updated_at = NOW() WHERE kode = $1', [code]);
        throw badRequest(
          'Uji regresi tidak memenuhi syarat keselamatan (sensitivitas red flag 100%, akurasi triase ≥ 90%). Publikasi ditahan untuk revisi Pakar.'
        );
      }

      await db.transaction(async (tx) => {
        await tx.query(
          `UPDATE rilis_kondisi_kb
           SET status = 'Terbit', uji_regresi_lulus = TRUE, dipublikasikan_oleh = $2, dipublikasikan_pada = NOW(), updated_at = NOW()
           WHERE kode = $1`,
          [code, admin.id]
        );
        await writeAuditLog(tx, {
          userId: admin.id,
          peran: admin.peran,
          aksi: 'Mempublikasikan Versi',
          entitas: `Basis Pengetahuan • ${row.nama} ${row.versi}`,
          entitasId: row.kode,
          detail: `Pelaku: ${admin.nama} — Mempublikasikan ${row.nama} ${row.versi} (${row.jumlah_aturan} aturan aktif)`,
          ip: clientIp(headers),
        });
      });

      const updated = await db.query<ReleaseRow>(
        `SELECT kode, nama, versi, status, jumlah_aturan, ringkasan, uji_regresi_lulus, dipublikasikan_pada, updated_at
         FROM rilis_kondisi_kb WHERE kode = $1`,
        [code]
      );
      const item = mapReleaseRow(updated.rows[0]);
      return {
        ok: true,
        item,
        message: `${item.name} ${item.version} berhasil dipublikasikan.`,
      };
    });
};
