import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { PgDatabase } from '../db/client';
import type { TriageCode } from '../../shared/types';
import { writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, HttpError, notFound, requireUser, toIso } from '../lib/http';
import { ensureReleaseTable } from './adminKnowledgeBase';

export type ClinicalDraftStatus = 'Draf' | 'Tervalidasi';

export interface ClinicalRuleCondition {
  id: string;
  parameter: string;
  tipe: 'gejala' | 'durasi';
  operator: string;
  nilai: string;
}

export interface PakarClinicalDraft {
  code: string;
  name: string;
  draftVersion: string;
  releaseVersion: string;
  status: ClinicalDraftStatus;
  activeRulesCount: number;
  conditions: ClinicalRuleCondition[];
  conclusionDisease: string;
  conclusionTriage: TriageCode;
  durationThresholdDays: number;
  symptomQuestion: string;
  selfCareEducation: string;
  updatedAt: string;
}

interface DraftRow {
  kode: string;
  nama: string;
  versi_draf: string;
  status: ClinicalDraftStatus;
  jumlah_aturan: number;
  aturan_kondisi: ClinicalRuleCondition[];
  kesimpulan_dugaan: string;
  kesimpulan_triase: TriageCode;
  ambang_durasi: number;
  pertanyaan_gejala: string;
  teks_edukasi: string;
  updated_at: Date | string;
}

const VALID_DISEASES = new Set(['P01', 'P02', 'P03', 'P04', 'P05']);
const VALID_TRIAGES = new Set<TriageCode>(['T1', 'T2', 'T3']);

const INITIAL_CLINICAL_DRAFTS: Array<{
  kode: string;
  urutan: number;
  nama: string;
  versiDraf: string;
  status: ClinicalDraftStatus;
  jumlahAturan: number;
  conditions: ClinicalRuleCondition[];
  conclusionDisease: string;
  conclusionTriage: TriageCode;
  durationThresholdDays: number;
  symptomQuestion: string;
  selfCareEducation: string;
}> = [
  {
    kode: 'P01',
    urutan: 1,
    nama: 'GERD',
    versiDraf: 'v2.5.0-draf',
    status: 'Draf',
    jumlahAturan: 12,
    conditions: [
      { id: 'c1', parameter: 'Rasa terbakar di dada (Heartburn)', tipe: 'gejala', operator: 'EQ', nilai: 'Ya' },
      { id: 'c2', parameter: 'Durasi keluhan (hari)', tipe: 'durasi', operator: 'GT', nilai: '14' },
    ],
    conclusionDisease: 'P01',
    conclusionTriage: 'T2',
    durationThresholdDays: 14,
    symptomQuestion: 'Apakah Anda merasakan sensasi panas terbakar di dada (heartburn) atau rasa asam naik ke tenggorokan?',
    selfCareEducation:
      'Makan porsi kecil namun teratur, hindari berbaring minimal 2–3 jam setelah makan, tinggikan posisi kepala saat tidur, serta batasi makanan pedas, berlemak, kopi, dan minuman bersoda.',
  },
  {
    kode: 'P02',
    urutan: 2,
    nama: 'Gastritis',
    versiDraf: 'v2.2.0-draf',
    status: 'Draf',
    jumlahAturan: 9,
    conditions: [
      { id: 'c1', parameter: 'Nyeri atau perih di ulu hati', tipe: 'gejala', operator: 'EQ', nilai: 'Ya' },
      { id: 'c2', parameter: 'Durasi keluhan (hari)', tipe: 'durasi', operator: 'LTE', nilai: '14' },
    ],
    conclusionDisease: 'P02',
    conclusionTriage: 'T3',
    durationThresholdDays: 14,
    symptomQuestion: 'Apakah Anda mengalami nyeri perih di ulu hati yang disertai mual atau perut terasa cepat penuh?',
    selfCareEducation:
      'Jangan menunda jam makan, konsumsi makanan lunak dan tidak terlalu asam/pedas, hindari rokok serta alkohol, dan pantau gejala dalam 24–48 jam.',
  },
  {
    kode: 'P03',
    urutan: 3,
    nama: 'Diare Akut',
    versiDraf: 'v1.9.0-draf',
    status: 'Draf',
    jumlahAturan: 11,
    conditions: [
      { id: 'c1', parameter: 'BAB cair > 3 kali sehari', tipe: 'gejala', operator: 'EQ', nilai: 'Ya' },
      { id: 'c2', parameter: 'Durasi keluhan (hari)', tipe: 'durasi', operator: 'GTE', nilai: '3' },
    ],
    conclusionDisease: 'P03',
    conclusionTriage: 'T2',
    durationThresholdDays: 3,
    symptomQuestion: 'Apakah Anda mengalami BAB cair lebih dari 3 kali dalam sehari disertai perut mulas?',
    selfCareEducation:
      'Perbanyak asupan cairan bersih dan larutan rehidrasi oral setiap selesai BAB cair, pilih makanan mudah dicerna, jaga kebersihan tangan, dan segera ke dokter bila muncul tanda dehidrasi.',
  },
  {
    kode: 'P04',
    urutan: 4,
    nama: 'Konstipasi',
    versiDraf: 'v1.6.0-draf',
    status: 'Draf',
    jumlahAturan: 8,
    conditions: [
      { id: 'c1', parameter: 'Frekuensi BAB < 3 kali/minggu', tipe: 'gejala', operator: 'EQ', nilai: 'Ya' },
      { id: 'c2', parameter: 'Durasi keluhan (hari)', tipe: 'durasi', operator: 'GTE', nilai: '21' },
    ],
    conclusionDisease: 'P04',
    conclusionTriage: 'T2',
    durationThresholdDays: 21,
    symptomQuestion: 'Apakah frekuensi BAB Anda kurang dari 3 kali dalam seminggu dengan feses keras dan sulit dikeluarkan?',
    selfCareEducation:
      'Tingkatkan konsumsi serat dari sayur dan buah, minum air putih yang cukup setiap hari, lakukan aktivitas fisik ringan secara rutin, dan jangan menahan keinginan BAB.',
  },
  {
    kode: 'P05',
    urutan: 5,
    nama: 'Apendisitis Akut',
    versiDraf: 'v3.1.0-draf',
    status: 'Draf',
    jumlahAturan: 7,
    conditions: [
      { id: 'c1', parameter: 'Nyeri pindah ke perut kanan bawah', tipe: 'gejala', operator: 'EQ', nilai: 'Ya' },
      { id: 'c2', parameter: 'Demam tinggi (≥ 38°C)', tipe: 'gejala', operator: 'EQ', nilai: 'Ya' },
    ],
    conclusionDisease: 'P05',
    conclusionTriage: 'T1',
    durationThresholdDays: 1,
    symptomQuestion: 'Apakah nyeri perut berpindah ke bagian kanan bawah dan bertambah berat saat ditekan atau bergerak?',
    selfCareEducation:
      'Jangan menekan atau memijat perut kanan bawah, hindari mengonsumsi makanan/minuman berlebih bila mual berat, dan segera menuju IGD terdekat untuk evaluasi medis darurat.',
  },
];

function toReleaseVersion(draftVersion: string): string {
  return draftVersion.replace(/-draf$/i, '').trim() || draftVersion;
}

async function ensureClinicalDraftsTable(db: PgDatabase): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS draf_konten_klinis_pakar (
      kode TEXT PRIMARY KEY,
      urutan INTEGER NOT NULL,
      nama TEXT NOT NULL,
      versi_draf TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Draf' CHECK (status IN ('Draf', 'Tervalidasi')),
      jumlah_aturan INTEGER NOT NULL DEFAULT 1,
      aturan_kondisi JSONB NOT NULL DEFAULT '[]'::jsonb,
      kesimpulan_dugaan TEXT NOT NULL,
      kesimpulan_triase TEXT NOT NULL CHECK (kesimpulan_triase IN ('T1', 'T2', 'T3')),
      ambang_durasi INTEGER NOT NULL DEFAULT 0,
      pertanyaan_gejala TEXT NOT NULL,
      teks_edukasi TEXT NOT NULL,
      diperbarui_oleh INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const existing = await db.query<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM draf_konten_klinis_pakar');
  if (Number(existing.rows[0]?.cnt ?? 0) > 0) return;

  for (const item of INITIAL_CLINICAL_DRAFTS) {
    await db.query(
      `INSERT INTO draf_konten_klinis_pakar (
        kode, urutan, nama, versi_draf, status, jumlah_aturan, aturan_kondisi,
        kesimpulan_dugaan, kesimpulan_triase, ambang_durasi, pertanyaan_gejala, teks_edukasi
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12)
      ON CONFLICT (kode) DO NOTHING`,
      [
        item.kode,
        item.urutan,
        item.nama,
        item.versiDraf,
        item.status,
        item.jumlahAturan,
        JSON.stringify(item.conditions),
        item.conclusionDisease,
        item.conclusionTriage,
        item.durationThresholdDays,
        item.symptomQuestion,
        item.selfCareEducation,
      ]
    );
  }
}

function mapDraftRow(r: DraftRow): PakarClinicalDraft {
  return {
    code: r.kode,
    name: r.nama,
    draftVersion: r.versi_draf,
    releaseVersion: toReleaseVersion(r.versi_draf),
    status: r.status,
    activeRulesCount: Number(r.jumlah_aturan),
    conditions: Array.isArray(r.aturan_kondisi) ? r.aturan_kondisi : [],
    conclusionDisease: r.kesimpulan_dugaan,
    conclusionTriage: r.kesimpulan_triase,
    durationThresholdDays: Number(r.ambang_durasi),
    symptomQuestion: r.pertanyaan_gejala,
    selfCareEducation: r.teks_edukasi,
    updatedAt: toIso(r.updated_at),
  };
}

async function requireVerifiedPakar(db: PgDatabase, headers: Record<string, string | undefined>) {
  const pakar = await requireUser(db, headers, { roles: ['dokter'] });
  if (pakar.statusVerifikasi !== 'VERIFIED') {
    throw new HttpError(403, 'Hanya dokter Pakar dengan STR Terverifikasi yang dapat mengelola draf konten klinis.');
  }
  return pakar;
}

interface DraftPayload {
  conditions: ClinicalRuleCondition[];
  conclusionDisease: string;
  conclusionTriage: string;
  durationThresholdDays: number;
  symptomQuestion: string;
  selfCareEducation: string;
}

function validatePayload(body: DraftPayload, strictForSubmit: boolean): {
  conditions: ClinicalRuleCondition[];
  conclusionDisease: string;
  conclusionTriage: TriageCode;
  durationThresholdDays: number;
  symptomQuestion: string;
  selfCareEducation: string;
} {
  const conditions = Array.isArray(body.conditions)
    ? body.conditions.map((c, idx) => ({
        id: (c.id || `c${idx + 1}`).trim(),
        parameter: (c.parameter || '').trim(),
        tipe: c.tipe === 'durasi' ? ('durasi' as const) : ('gejala' as const),
        operator: (c.operator || 'EQ').trim(),
        nilai: String(c.nilai ?? '').trim(),
      }))
    : [];

  if (strictForSubmit) {
    if (conditions.length === 0) {
      throw badRequest('Minimal harus terdapat 1 kondisi IF pada Pembuat Aturan Klinis.');
    }
    for (let i = 0; i < conditions.length; i += 1) {
      const c = conditions[i];
      const label = i === 0 ? 'IF' : `AND #${i}`;
      if (!c.parameter || !c.operator || !c.nilai) {
        throw badRequest(`Kondisi ${label} belum lengkap. Pastikan parameter, operator, dan nilai terisi.`);
      }
      if (c.tipe === 'durasi') {
        const num = Number(c.nilai);
        if (!Number.isFinite(num) || num < 0 || !Number.isInteger(num)) {
          throw badRequest(`Nilai durasi pada kondisi ${label} harus berupa angka bulat >= 0.`);
        }
      }
    }
  }

  const conclusionDisease = body.conclusionDisease.trim().toUpperCase();
  if (!VALID_DISEASES.has(conclusionDisease)) {
    throw badRequest('Kesimpulan THEN (dugaan kondisi) wajib dipilih dari 5 kondisi pencernaan.');
  }

  const conclusionTriage = body.conclusionTriage.trim().toUpperCase() as TriageCode;
  if (!VALID_TRIAGES.has(conclusionTriage)) {
    throw badRequest('Kesimpulan THEN (tingkat triase) wajib dipilih (T1, T2, atau T3).');
  }

  const duration = Number(body.durationThresholdDays);
  if (!Number.isFinite(duration) || !Number.isInteger(duration) || duration < 0 || duration > 365) {
    throw badRequest('Ambang batas durasi harus berupa angka bulat antara 0 hingga 365 hari.');
  }

  const symptomQuestion = body.symptomQuestion.trim();
  const selfCareEducation = body.selfCareEducation.trim();

  if (strictForSubmit) {
    if (!symptomQuestion) throw badRequest('Pertanyaan gejala wajib diisi sebelum dikirim untuk publikasi.');
    if (!selfCareEducation) throw badRequest('Teks edukasi perawatan mandiri wajib diisi sebelum dikirim untuk publikasi.');
  }

  return {
    conditions,
    conclusionDisease,
    conclusionTriage,
    durationThresholdDays: duration,
    symptomQuestion,
    selfCareEducation,
  };
}

function summarizeConditions(conditions: ClinicalRuleCondition[], durationDays: number, triage: TriageCode, count: number): string {
  const firstParam = conditions[0]?.parameter || 'Gejala utama';
  return `${count} aturan aktif • ${firstParam}; ambang durasi > ${durationDays} hari memicu eskalasi ${triage}.`;
}

const draftBodySchema = t.Object({
  conditions: t.Array(
    t.Object({
      id: t.String(),
      parameter: t.String(),
      tipe: t.Union([t.Literal('gejala'), t.Literal('durasi')]),
      operator: t.String(),
      nilai: t.String(),
    })
  ),
  conclusionDisease: t.String(),
  conclusionTriage: t.String(),
  durationThresholdDays: t.Number(),
  symptomQuestion: t.String(),
  selfCareEducation: t.String(),
});

export const pakarClinicalContentRoutes = ({ db }: AppContext) => {
  const handleSaveDraft = async ({
    headers,
    params,
    body,
  }: {
    headers: Record<string, string | undefined>;
    params: { code: string };
    body: DraftPayload;
  }) => {
    const pakar = await requireVerifiedPakar(db, headers);
    await ensureClinicalDraftsTable(db);

    const code = params.code.trim().toUpperCase();
    const existing = await db.query<DraftRow>('SELECT * FROM draf_konten_klinis_pakar WHERE kode = $1', [code]);
    if (!existing.rows[0]) throw notFound('Kondisi klinis tidak ditemukan.');

    const clean = validatePayload(body, false);

    await db.query(
      `UPDATE draf_konten_klinis_pakar
       SET status = 'Draf',
           aturan_kondisi = $2::jsonb,
           kesimpulan_dugaan = $3,
           kesimpulan_triase = $4,
           ambang_durasi = $5,
           pertanyaan_gejala = $6,
           teks_edukasi = $7,
           diperbarui_oleh = $8,
           updated_at = NOW()
       WHERE kode = $1`,
      [
        code,
        JSON.stringify(clean.conditions),
        clean.conclusionDisease,
        clean.conclusionTriage,
        clean.durationThresholdDays,
        clean.symptomQuestion,
        clean.selfCareEducation,
        pakar.id,
      ]
    );

    const updated = await db.query<DraftRow>('SELECT * FROM draf_konten_klinis_pakar WHERE kode = $1', [code]);
    return {
      ok: true as const,
      item: mapDraftRow(updated.rows[0]),
      message: 'Draf konten klinis berhasil disimpan',
    };
  };

  return new Elysia({ prefix: '/api/pakar/clinical-content' })
    .get('/', async ({ headers }): Promise<{ items: PakarClinicalDraft[] }> => {
      await requireVerifiedPakar(db, headers);
      await ensureClinicalDraftsTable(db);
      const { rows } = await db.query<DraftRow>('SELECT * FROM draf_konten_klinis_pakar ORDER BY urutan ASC');
      return { items: rows.map(mapDraftRow) };
    })
    .put('/:code/draft', handleSaveDraft, { body: draftBodySchema })
    .post('/:code/draft', handleSaveDraft, { body: draftBodySchema })
    .post(
      '/:code/submit',
      async ({ headers, params, body }) => {
        const pakar = await requireVerifiedPakar(db, headers);
        await ensureClinicalDraftsTable(db);
        await ensureReleaseTable(db);

        const code = params.code.trim().toUpperCase();
        const existingRes = await db.query<DraftRow>('SELECT * FROM draf_konten_klinis_pakar WHERE kode = $1', [code]);
        const existing = existingRes.rows[0];
        if (!existing) throw notFound('Kondisi klinis tidak ditemukan.');

        const clean = validatePayload(body, true);
        const releaseVersion = toReleaseVersion(existing.versi_draf);
        const ruleCount = Math.max(Number(existing.jumlah_aturan), clean.conditions.length);
        const releaseSummary = summarizeConditions(
          clean.conditions,
          clean.durationThresholdDays,
          clean.conclusionTriage,
          ruleCount
        );

        await db.transaction(async (tx) => {
          await tx.query(
            `UPDATE draf_konten_klinis_pakar
             SET status = 'Tervalidasi',
                 jumlah_aturan = $2,
                 aturan_kondisi = $3::jsonb,
                 kesimpulan_dugaan = $4,
                 kesimpulan_triase = $5,
                 ambang_durasi = $6,
                 pertanyaan_gejala = $7,
                 teks_edukasi = $8,
                 diperbarui_oleh = $9,
                 updated_at = NOW()
             WHERE kode = $1`,
            [
              code,
              ruleCount,
              JSON.stringify(clean.conditions),
              clean.conclusionDisease,
              clean.conclusionTriage,
              clean.durationThresholdDays,
              clean.symptomQuestion,
              clean.selfCareEducation,
              pakar.id,
            ]
          );

          // Sinkronkan langsung ke Basis Pengetahuan Admin agar muncul sebagai Tervalidasi & siap dipublikasikan.
          await tx.query(
            `UPDATE rilis_kondisi_kb
             SET versi = $2,
                 status = 'Tervalidasi',
                 jumlah_aturan = $3,
                 ringkasan = $4,
                 uji_regresi_lulus = NULL,
                 updated_at = NOW()
             WHERE kode = $1`,
            [code, releaseVersion, ruleCount, releaseSummary]
          );

          await writeAuditLog(tx, {
            userId: pakar.id,
            peran: pakar.peran,
            aksi: 'Mengirim Draf untuk Publikasi',
            entitas: `${existing.nama} ${releaseVersion}`,
            entitasId: code,
            detail: `Pelaku: ${pakar.nama} — Mengirim draf ${existing.nama} ${releaseVersion} (ambang durasi ${clean.durationThresholdDays} hari, triase ${clean.conclusionTriage}) ke Admin untuk uji regresi dan publikasi`,
            ip: clientIp(headers),
          });
        });

        const updated = await db.query<DraftRow>('SELECT * FROM draf_konten_klinis_pakar WHERE kode = $1', [code]);
        return {
          ok: true as const,
          item: mapDraftRow(updated.rows[0]),
          releaseVersion,
          message: 'Konten klinis berhasil dikirim ke Admin untuk uji regresi dan publikasi',
        };
      },
      { body: draftBodySchema }
    );
};
