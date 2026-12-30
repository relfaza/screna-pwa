import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PgDatabase } from './client';
import { ForwardChainingEngine, SUPPLEMENTAL_RED_FLAGS } from '../../shared/forwardChainingEngine';
import {
  buildHybridInputFromPayload,
  hasHybridPayloadSignals,
  HybridScreeningEvaluator,
} from '../../shared/hybridScreeningEvaluator';
import type {
  ContextFact,
  DiseaseInfo,
  EducationGuideDef,
  KbStatus,
  KnowledgeBase,
  MythFactDef,
  PathwayDefinition,
  RuleDefinition,
  RulePremise,
  RuleType,
  ScreeningResult,
  SymptomInfo,
  TriageCode,
  TriageInfo,
} from '../../shared/types';
import type { ScreeningClinicalMetadata } from '../../shared/api';
import { generateShareToken, hashPassword, verifyPassword, writeAuditLog } from '../lib/auth';
import { isProductionEnv } from '../lib/security';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SEED_KB_PATH = path.resolve(__dirname, '../../kb/knowledge_base.json');
export const SHARED_KB_DIR = path.resolve(__dirname, '../../kb');

export function loadSeedKnowledgeBase(): KnowledgeBase {
  return JSON.parse(fs.readFileSync(SEED_KB_PATH, 'utf8')) as KnowledgeBase;
}

export async function saveScreeningSessionToPg(
  db: PgDatabase,
  engine: ForwardChainingEngine,
  payload: {
    userId: number;
    chiefComplaint: string;
    durationDays: number;
    isVulnerable: boolean;
    hasAlarmSigns: boolean;
    durationSeconds?: number;
    answers: Record<string, boolean>;
  }
): Promise<number> {
  return (await saveScreeningSessionWithResult(db, engine, payload)).sessionId;
}

export async function saveScreeningSessionWithResult(
  db: PgDatabase,
  engine: ForwardChainingEngine,
  payload: {
    userId: number;
    chiefComplaint: string;
    durationDays: number;
    isVulnerable: boolean;
    hasAlarmSigns: boolean;
    durationSeconds?: number;
    answers: Record<string, boolean>;
    clientUuid?: string | null;
    painLocation?: string | null;
    lastMealTime?: string | null;
    secondaryComplaint?: string | null;
    clinicalMetadata?: ScreeningClinicalMetadata | null;
    hasDrugRiskFactor?: boolean;
    kb?: KnowledgeBase;
  }
): Promise<{ sessionId: number; result: ScreeningResult }> {
  const useHybrid =
    Boolean(payload.kb) && hasHybridPayloadSignals(payload.clinicalMetadata, payload.hasDrugRiskFactor);

  const hybridEval = useHybrid
    ? new HybridScreeningEvaluator(payload.kb!).evaluate(
        buildHybridInputFromPayload({
          answers: payload.answers,
          durationDays: payload.durationDays,
          isVulnerable: payload.isVulnerable,
          hasAlarmSigns: payload.hasAlarmSigns,
          hasDrugRiskFactor: payload.hasDrugRiskFactor,
          clinicalMetadata: payload.clinicalMetadata,
        })
      )
    : null;

  const result =
    hybridEval?.baseResult ??
    engine.infer({
      answers: payload.answers,
      durationDays: payload.durationDays,
      isVulnerable: payload.isVulnerable,
      hasAlarmSigns: payload.hasAlarmSigns,
    });

  const redFlagText = result.hasRedFlag
    ? result.triggeredRedFlagSymptoms.map((s) => s.label).join('; ') ||
      result.redFlagReasons.map((r) => r.label).join('; ')
    : null;

  const cfFinal =
    hybridEval !== null
      ? hybridEval.cfFinal
      : typeof payload.clinicalMetadata?.cfFinal === 'number' &&
          Number.isFinite(payload.clinicalMetadata.cfFinal)
        ? Math.max(0, Math.min(1, payload.clinicalMetadata.cfFinal))
        : null;

  const storedMetadata: ScreeningClinicalMetadata | null = payload.clinicalMetadata
    ? {
        ...payload.clinicalMetadata,
        ...(hybridEval
          ? {
              cfFinal: hybridEval.cfFinal,
              hasDrugRiskFactor: hybridEval.hasDrugRiskFactor,
              suspectedCf: hybridEval.suspectedWithCf.map((s) => ({
                code: s.code,
                name: s.name,
                cf: s.cfScore,
              })),
            }
          : {}),
      }
    : null;

  const sessionIns = await db.query<{ id: number }>(
    `INSERT INTO sesi_skrining (
      user_id, keluhan_utama, durasi_hari, kelompok_rentan, tanda_waspada,
      is_red_flag, alasan_red_flag, dugaan_utama, daftar_dugaan,
      kode_triase, versi_kb, durasi_detik, persetujuan_data,
      client_uuid, lokasi_nyeri, jam_makan_terakhir, keluhan_tambahan,
      cf_dugaan_akhir, metadata_klinis
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, TRUE, $13, $14, $15, $16, $17, $18::jsonb)
    RETURNING id`,
    [
      payload.userId,
      payload.chiefComplaint || (result.hasRedFlag ? 'Tanda Bahaya Darurat' : 'Keluhan Pencernaan'),
      result.contextSummary.durationDays,
      result.contextSummary.isVulnerable,
      result.contextSummary.hasAlarmSigns,
      result.hasRedFlag,
      redFlagText,
      result.primarySuspected?.code ?? null,
      JSON.stringify(result.suspectedDiseases),
      result.triageCode,
      result.kbVersion,
      Number(payload.durationSeconds) || 60,
      payload.clientUuid?.trim() || null,
      payload.painLocation?.trim() || null,
      payload.lastMealTime?.trim() || null,
      payload.secondaryComplaint?.trim() || null,
      cfFinal,
      storedMetadata ? JSON.stringify(storedMetadata) : null,
    ]
  );

  const sessionId = sessionIns.rows[0].id;

  let order = 0;
  for (const [symCode, val] of Object.entries(payload.answers)) {
    if (typeof val === 'boolean') {
      const sup = SUPPLEMENTAL_RED_FLAGS[symCode];
      if (sup) {
        // Pastikan suplemen red flag K10/K13 (G21-G23) terdaftar di registri gejala agar FK jawaban_skrining aman.
        await db.query(
          `INSERT INTO gejala (kode, pertanyaan, label, penjelasan, is_red_flag, lokasi_nyeri, kategori_keluhan)
           VALUES ($1, $2, $3, $4, TRUE, $5, $6::jsonb)
           ON CONFLICT (kode) DO NOTHING`,
          [sup.code, sup.question, sup.label, sup.explanation, sup.painRegion, JSON.stringify(sup.complaintCategories)]
        );
      }
      order += 1;
      await db.query(
        `INSERT INTO jawaban_skrining (sesi_id, kode_gejala, jawaban, urutan)
         VALUES ($1, $2, $3, $4)`,
        [sessionId, symCode, val, order]
      );
    }
  }

  for (const fr of result.firedRules) {
    await db.query(
      `INSERT INTO jejak_inferensi (
        sesi_id, urutan, kode_aturan, jenis, prioritas, ekspresi, konklusi, label_konklusi, penjelasan, fakta_cocok
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
      [
        sessionId,
        fr.step,
        fr.code,
        fr.type,
        fr.priority,
        fr.expression,
        fr.conclusion,
        fr.conclusionLabel,
        fr.explanation,
        JSON.stringify(fr.matchedFacts ?? []),
      ]
    );
  }

  return { sessionId, result };
}

function validateEnvAdminPassword(pw: string): boolean {
  return pw.length >= 12 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
}

export async function seedDatabaseIfEmpty(db: PgDatabase): Promise<void> {
  const existingKb = await db.query<{ cnt: string | number }>(
    'SELECT COUNT(*) AS cnt FROM versi_kb'
  );
  const existingUsers = await db.query<{ cnt: string | number }>(
    'SELECT COUNT(*) AS cnt FROM users'
  );
  const hasKb = Number(existingKb.rows[0]?.cnt ?? 0) > 0;
  const hasUsers = Number(existingUsers.rows[0]?.cnt ?? 0) > 0;
  if (hasKb) {
    return;
  }

  const kb = loadSeedKnowledgeBase();
  const isProd = isProductionEnv();
  const allowDemoSeed = (process.env.SCRENA_ALLOW_DEMO_SEED ?? '').trim().toLowerCase() === 'true';
  const seedDemoData = !isProd || allowDemoSeed;

  await db.transaction(async (tx) => {
    const insertUser = async (
      nama: string,
      email: string,
      noHp: string,
      peran: string,
      tahunLahir: number,
      rentan: boolean,
      passwordHash: string
    ): Promise<number> => {
      const r = await tx.query<{ id: number }>(
        `INSERT INTO users (nama, email, no_hp, password_hash, peran, tahun_lahir, kelompok_rentan_manual, pengingat_aktif, disclaimer_disetujui, disclaimer_waktu)
         VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, TRUE, NOW())
         RETURNING id`,
        [nama, email, noHp, passwordHash, peran, tahunLahir, rentan]
      );
      return r.rows[0].id;
    };

    let adminId: number | null = null;
    let drSariId: number | null = null;
    let dinaId: number | null = null;
    let budiId: number | null = null;

    if (seedDemoData) {
      const pwHash = hashPassword('Screna123!');
      adminId = await insertUser('Admin Sistem Screna', 'admin@screna.id', '0811000001', 'admin', 1995, false, pwHash);
      drSariId = await insertUser('dr. Sari Rahmawati', 'sari@screna.id', '0812000002', 'dokter', 1989, false, pwHash);
      const drHendraId = await insertUser('dr. Hendra Pratama, Sp.PD', 'hendra@screna.id', '0812000003', 'dokter', 1984, false, pwHash);
      dinaId = await insertUser('Dina Maharani', 'dina@screna.id', '0813000004', 'pasien', 2006, false, pwHash);
      budiId = await insertUser('Pak Budi Santoso', 'budi@screna.id', '0813000005', 'pasien', 1964, true, pwHash);

      await tx.query(
        `INSERT INTO profil_dokter (user_id, nomor_str, spesialisasi, instansi, status_verifikasi, verified_by, verified_at)
         VALUES ($1, '3121100224198765', 'Dokter Umum', 'Puskesmas Sukamaju', 'VERIFIED', $2, NOW())`,
        [drSariId, adminId]
      );
      await tx.query(
        `INSERT INTO profil_dokter (user_id, nomor_str, spesialisasi, instansi, status_verifikasi)
         VALUES ($1, '3411401225110432', 'Spesialis Penyakit Dalam', 'RSUD Kota Harapan', 'PENDING')`,
        [drHendraId]
      );
    } else if (!hasUsers) {
      const envEmail = (process.env.SCRENA_ADMIN_EMAIL ?? '').trim().toLowerCase();
      const envPassword = process.env.SCRENA_ADMIN_PASSWORD ?? '';
      const envName = (process.env.SCRENA_ADMIN_NAME ?? 'Admin Sistem Screna').trim() || 'Admin Sistem Screna';

      if (envEmail && envPassword) {
        if (!validateEnvAdminPassword(envPassword)) {
          throw new Error(
            'SCRENA_ADMIN_PASSWORD harus minimal 12 karakter dan mengandung huruf serta angka.'
          );
        }
        adminId = await insertUser(
          envName,
          envEmail,
          '',
          'admin',
          1995,
          false,
          hashPassword(envPassword)
        );
        await writeAuditLog(tx, {
          userId: adminId,
          peran: 'admin',
          aksi: 'SEED_ADMIN_PRODUKSI',
          entitas: 'users',
          entitasId: adminId,
          detail: 'Akun admin awal dibuat dari konfigurasi lingkungan produksi',
        });
      } else {
        console.warn(
          '[Screna API] Peringatan: mode produksi tanpa akun admin awal. Set SCRENA_ADMIN_EMAIL dan SCRENA_ADMIN_PASSWORD untuk membuat admin pertama.'
        );
      }
    }

    for (const t of kb.triageLevels) {
      await tx.query(
        `INSERT INTO tingkat_triase (kode, nama, warna_hex, bg_hex, batas_waktu, rekomendasi, pengingat_jam, daftar_jangan)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
        [
          t.code,
          t.name,
          t.colorHex,
          t.bgHex,
          t.timeframe,
          t.recommendation,
          t.reminderHours,
          JSON.stringify(t.dontList ?? []),
        ]
      );
    }

    for (const d of kb.diseases) {
      await tx.query(
        `INSERT INTO penyakit (kode, nama, deskripsi_singkat, rentang_triase, gejala_terkait, edukasi_lakukan, edukasi_hindari, edukasi_ke_dokter)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb)`,
        [
          d.code,
          d.name,
          d.shortDescription,
          d.triageRange,
          JSON.stringify(d.relatedSymptoms ?? []),
          JSON.stringify(d.educationDo ?? []),
          JSON.stringify(d.educationAvoid ?? []),
          JSON.stringify(d.educationSeeDoctor ?? []),
        ]
      );
    }

    for (const s of kb.symptoms) {
      await tx.query(
        `INSERT INTO gejala (kode, pertanyaan, label, penjelasan, is_red_flag, lokasi_nyeri, kategori_keluhan)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
        [
          s.code,
          s.question,
          s.label,
          s.explanation,
          Boolean(s.isRedFlag),
          s.painRegion ?? null,
          JSON.stringify(s.complaintCategories ?? []),
        ]
      );
    }

    await tx.query(
      `INSERT INTO versi_kb (versi, status, catatan, dibuat_oleh, divalidasi_dokter_id, uji_regresi_lulus, sensitivitas_red_flag, akurasi_triase, published_by)
       VALUES (1, 'PUBLISHED', 'Paket awal pertanyaan skrining dan edukasi pencernaan Screna', $1, $2, TRUE, 100.0, 100.0, $1)`,
      [adminId, drSariId]
    );

    await tx.query('UPDATE versi_kb SET fakta_konteks = $2::jsonb, disclaimer = $3 WHERE versi = $1', [
      1,
      JSON.stringify(kb.contextFacts ?? []),
      kb.disclaimer,
    ]);
    await copyRegistryToVersion(tx, 1);

    for (const r of kb.rules) {
      const ruleRes = await tx.query<{ id: number }>(
        `INSERT INTO aturan (versi_kb, kode, jenis, prioritas, ekspresi, konklusi, label_konklusi, penjelasan, status_validasi, diusulkan_oleh, divalidasi_oleh)
         VALUES (1, $1, $2, $3, $4, $5, $6, $7, 'VALIDATED', $8, $8)
         RETURNING id`,
        [
          r.code,
          r.type,
          r.priority,
          r.expression,
          r.conclusion,
          r.conclusionLabel,
          r.explanation,
          drSariId,
        ]
      );
      const ruleId = ruleRes.rows[0].id;
      for (const p of r.premises) {
        await tx.query(
          `INSERT INTO detail_aturan (aturan_id, clause_group, kode_fakta, operator, nilai)
           VALUES ($1, $2, $3, $4, $5)`,
          [ruleId, p.clauseGroup || 1, p.factCode, p.operator || 'EQ', String(p.value)]
        );
      }
    }

    if (seedDemoData && dinaId !== null && budiId !== null && drSariId !== null && adminId !== null) {
      const engine = new ForwardChainingEngine(kb);

      await saveScreeningSessionToPg(tx, engine, {
        userId: dinaId,
        chiefComplaint: 'Dada / Ulu Hati',
        durationDays: 2,
        isVulnerable: false,
        hasAlarmSigns: false,
        durationSeconds: 74,
        answers: {
          G17: false, G18: false, G19: false, G20: false,
          G05: true, G06: true, G07: true, G08: false, G01: false, G02: false,
        },
      });

      const budiSessionId = await saveScreeningSessionToPg(tx, engine, {
        userId: budiId,
        chiefComplaint: 'BAB Cair / Diare',
        durationDays: 1,
        isVulnerable: true,
        hasAlarmSigns: false,
        durationSeconds: 82,
        answers: {
          G17: false, G18: false, G19: false, G20: false,
          G09: true, G10: true, G06: true, G11: false,
        },
      });

      const expiresAt = new Date(Date.now() + 3 * 86400 * 1000).toISOString();
      await tx.query(
        `INSERT INTO berbagi_hasil (sesi_id, pasien_id, dokter_id, token_akses, opsi_data, durasi_hari, kedaluwarsa)
         VALUES ($1, $2, $3, $4, $5::jsonb, 3, $6)`,
        [
          budiSessionId,
          budiId,
          drSariId,
          generateShareToken(),
          JSON.stringify({ jawaban: true, jejakAturan: true, konteks: true }),
          expiresAt,
        ]
      );

      await writeAuditLog(tx, {
        userId: adminId,
        peran: 'admin',
        aksi: 'SEED_POSTGRES_SYSTEM',
        entitas: 'versi_kb',
        entitasId: 1,
        detail: 'Inisialisasi basis pengetahuan awal dan akun contoh di database',
      });
    }
  });
}

interface VersionHead {
  versi: number;
  status: KbStatus;
  updated_at: Date | string;
  fakta_konteks: ContextFact[] | null;
  disclaimer: string | null;
  panduan_edukasi: EducationGuideDef[] | null;
  jalur_skrining: PathwayDefinition[] | null;
}

/** Salin isi registri global (gejala, penyakit, triase) menjadi isi berversi untuk satu versi. */
export async function copyRegistryToVersion(db: PgDatabase, versi: number): Promise<void> {
  await db.query(
    `INSERT INTO triase_versi (versi_kb, kode, nama, warna_hex, bg_hex, batas_waktu, rekomendasi, pengingat_jam, daftar_jangan)
     SELECT $1, kode, nama, warna_hex, bg_hex, batas_waktu, rekomendasi, pengingat_jam, daftar_jangan FROM tingkat_triase`,
    [versi]
  );
  await db.query(
    `INSERT INTO penyakit_versi (versi_kb, kode, nama, deskripsi_singkat, rentang_triase, gejala_terkait,
                                 edukasi_lakukan, edukasi_hindari, edukasi_ke_dokter)
     SELECT $1, kode, nama, deskripsi_singkat, rentang_triase, gejala_terkait,
            edukasi_lakukan, edukasi_hindari, edukasi_ke_dokter FROM penyakit`,
    [versi]
  );
  await db.query(
    `INSERT INTO gejala_versi (versi_kb, kode, pertanyaan, label, penjelasan, is_red_flag, lokasi_nyeri, kategori_keluhan)
     SELECT $1, kode, pertanyaan, label, penjelasan, is_red_flag, lokasi_nyeri, kategori_keluhan FROM gejala`,
    [versi]
  );
}

export async function buildKnowledgeBaseFromPg(
  db: PgDatabase,
  targetVersion?: number
): Promise<KnowledgeBase> {
  const versionRes = targetVersion
    ? await db.query<VersionHead>(
        'SELECT versi, status, updated_at, fakta_konteks, disclaimer, panduan_edukasi, jalur_skrining FROM versi_kb WHERE versi = $1',
        [targetVersion]
      )
    : await db.query<VersionHead>(
        "SELECT versi, status, updated_at, fakta_konteks, disclaimer, panduan_edukasi, jalur_skrining FROM versi_kb WHERE status = 'PUBLISHED' ORDER BY versi DESC LIMIT 1"
      );

  const vRow = versionRes.rows[0];
  if (!vRow) return loadSeedKnowledgeBase();

  const triageRes = await db.query<{
    kode: TriageCode;
    nama: string;
    warna_hex: string;
    bg_hex: string;
    batas_waktu: string;
    rekomendasi: string;
    pengingat_jam: number | null;
    daftar_jangan: string[];
  }>('SELECT * FROM triase_versi WHERE versi_kb = $1 ORDER BY kode ASC', [vRow.versi]);

  const triageLevels: TriageInfo[] = triageRes.rows.map((t) => ({
    code: t.kode,
    name: t.nama,
    colorHex: t.warna_hex,
    bgHex: t.bg_hex,
    timeframe: t.batas_waktu,
    recommendation: t.rekomendasi,
    reminderHours: t.pengingat_jam,
    dontList: Array.isArray(t.daftar_jangan) ? t.daftar_jangan : [],
  }));

  const diseaseRes = await db.query<{
    kode: string;
    nama: string;
    deskripsi_singkat: string;
    rentang_triase: string;
    gejala_terkait: string[];
    edukasi_lakukan: string[];
    edukasi_hindari: string[];
    edukasi_ke_dokter: string[];
    edukasi_lanjutan: {
      overview?: string;
      typicalSymptoms?: string[];
      causesAndTriggers?: string[];
      emergencySigns?: string[];
      mythsVsFacts?: MythFactDef[];
      references?: string[];
    } | null;
  }>('SELECT * FROM penyakit_versi WHERE versi_kb = $1 ORDER BY kode ASC', [vRow.versi]);

  const diseases: DiseaseInfo[] = diseaseRes.rows.map((d) => {
    const base: DiseaseInfo = {
      code: d.kode,
      name: d.nama,
      shortDescription: d.deskripsi_singkat,
      triageRange: d.rentang_triase,
      relatedSymptoms: Array.isArray(d.gejala_terkait) ? d.gejala_terkait : [],
      educationDo: Array.isArray(d.edukasi_lakukan) ? d.edukasi_lakukan : [],
      educationAvoid: Array.isArray(d.edukasi_hindari) ? d.edukasi_hindari : [],
      educationSeeDoctor: Array.isArray(d.edukasi_ke_dokter) ? d.edukasi_ke_dokter : [],
    };
    const ext = d.edukasi_lanjutan;
    if (ext && typeof ext === 'object') {
      if (ext.overview) base.overview = ext.overview;
      if (Array.isArray(ext.typicalSymptoms) && ext.typicalSymptoms.length > 0) base.typicalSymptoms = ext.typicalSymptoms;
      if (Array.isArray(ext.causesAndTriggers) && ext.causesAndTriggers.length > 0) base.causesAndTriggers = ext.causesAndTriggers;
      if (Array.isArray(ext.emergencySigns) && ext.emergencySigns.length > 0) base.emergencySigns = ext.emergencySigns;
      if (Array.isArray(ext.mythsVsFacts) && ext.mythsVsFacts.length > 0) base.mythsVsFacts = ext.mythsVsFacts;
      if (Array.isArray(ext.references) && ext.references.length > 0) base.references = ext.references;
    }
    return base;
  });

  const symRes = await db.query<{
    kode: string;
    pertanyaan: string;
    label: string;
    penjelasan: string;
    is_red_flag: boolean;
    lokasi_nyeri: string | null;
    kategori_keluhan: string[];
    tipe_jawaban: string | null;
    petunjuk_jawaban: string | null;
    opsi_jawaban: import('../../shared/types').SymptomOptionDef[] | null;
    pertanyaan_per_jalur: Record<string, string> | null;
    khusus_perempuan_reproduktif: boolean | null;
  }>('SELECT * FROM gejala_versi WHERE versi_kb = $1 ORDER BY kode ASC', [vRow.versi]);

  const symptoms: SymptomInfo[] = symRes.rows.map((s) => {
    const out: SymptomInfo = {
      code: s.kode,
      question: s.pertanyaan,
      label: s.label,
      explanation: s.penjelasan,
      isRedFlag: Boolean(s.is_red_flag),
      painRegion: s.lokasi_nyeri,
      relatedDiseases: diseases
        .filter((d) => d.relatedSymptoms.includes(s.kode))
        .map((d) => d.code),
      complaintCategories: Array.isArray(s.kategori_keluhan) ? s.kategori_keluhan : [],
    };
    if (s.tipe_jawaban) out.answerType = s.tipe_jawaban;
    if (s.petunjuk_jawaban) out.promptHint = s.petunjuk_jawaban;
    if (Array.isArray(s.opsi_jawaban) && s.opsi_jawaban.length > 0) out.options = s.opsi_jawaban;
    if (s.pertanyaan_per_jalur && typeof s.pertanyaan_per_jalur === 'object' && Object.keys(s.pertanyaan_per_jalur).length > 0) {
      out.questionsByPathway = s.pertanyaan_per_jalur;
    }
    if (s.khusus_perempuan_reproduktif === true) out.femaleReproductiveOnly = true;
    return out;
  });

  const rulesRes = await db.query<{
    id: number;
    kode: string;
    jenis: RuleType;
    prioritas: number;
    ekspresi: string;
    konklusi: string;
    label_konklusi: string;
    penjelasan: string;
    status_validasi: string;
    cf_pakar: number | null;
  }>('SELECT * FROM aturan WHERE versi_kb = $1 ORDER BY prioritas ASC, kode ASC', [vRow.versi]);

  const premisesRes = await db.query<{
    aturan_id: number;
    clause_group: number;
    kode_fakta: string;
    operator: string;
    nilai: string;
  }>(
    `SELECT da.* FROM detail_aturan da
     JOIN aturan a ON a.id = da.aturan_id
     WHERE a.versi_kb = $1
     ORDER BY da.clause_group ASC, da.id ASC`,
    [vRow.versi]
  );

  const premisesByRule = new Map<number, RulePremise[]>();
  for (const p of premisesRes.rows) {
    const arr = premisesByRule.get(p.aturan_id) ?? [];
    arr.push({
      clauseGroup: p.clause_group,
      factCode: p.kode_fakta,
      operator: p.operator,
      value: p.nilai,
    });
    premisesByRule.set(p.aturan_id, arr);
  }

  const rules: RuleDefinition[] = rulesRes.rows.map((r) => {
    const def: RuleDefinition = {
      id: r.id,
      code: r.kode,
      type: r.jenis,
      priority: r.prioritas,
      expression: r.ekspresi,
      conclusion: r.konklusi,
      conclusionLabel: r.label_konklusi,
      explanation: r.penjelasan,
      validationStatus: r.status_validasi,
      premises: premisesByRule.get(r.id) ?? [],
    };
    if (r.cf_pakar !== null && r.cf_pakar !== undefined) {
      def.cfPakar = Number(r.cf_pakar);
    }
    return def;
  });

  const updatedIso =
    vRow.updated_at instanceof Date ? vRow.updated_at.toISOString() : String(vRow.updated_at);

  const seedKb = loadSeedKnowledgeBase();

  const out: KnowledgeBase = {
    version: vRow.versi,
    status: vRow.status,
    updatedAt: updatedIso,
    disclaimer: vRow.disclaimer ?? seedKb.disclaimer,
    contextFacts: Array.isArray(vRow.fakta_konteks) ? vRow.fakta_konteks : seedKb.contextFacts ?? [],
    triageLevels,
    diseases,
    symptoms,
    rules,
  };
  if (Array.isArray(vRow.panduan_edukasi) && vRow.panduan_edukasi.length > 0) {
    out.educationGuides = vRow.panduan_edukasi;
  }
  if (Array.isArray(vRow.jalur_skrining) && vRow.jalur_skrining.length > 0) {
    out.pathways = vRow.jalur_skrining;
  }
  return out;
}

const LEGACY_DEMO_EMAIL_MAP: ReadonlyArray<readonly [string, string]> = [
  ['admin@healio.id', 'admin@screna.id'],
  ['sari@healio.id', 'sari@screna.id'],
  ['hendra@healio.id', 'hendra@screna.id'],
  ['dina@healio.id', 'dina@screna.id'],
  ['budi@healio.id', 'budi@screna.id'],
];

/**
 * Migrasi aman database pengembangan lokal dari akun demo lama (@healio.id / Healio123!)
 * ke akun demo resmi Screna (@screna.id / Screna123!). Tidak pernah berjalan di produksi.
 */
export async function migrateLegacyDemoAccounts(db: PgDatabase): Promise<void> {
  if (isProductionEnv()) return;
  for (const [oldEmail, newEmail] of LEGACY_DEMO_EMAIL_MAP) {
    const oldRow = await db.query<{ id: number; password_hash: string }>(
      'SELECT id, password_hash FROM users WHERE email = $1 LIMIT 1',
      [oldEmail]
    );
    const user = oldRow.rows[0];
    if (!user) continue;
    const targetExists = await db.query('SELECT 1 FROM users WHERE email = $1 LIMIT 1', [newEmail]);
    if (targetExists.rows.length > 0) continue;
    const nextHash = verifyPassword('Healio123!', user.password_hash)
      ? hashPassword('Screna123!')
      : user.password_hash;
    await db.query('UPDATE users SET email = $2, password_hash = $3 WHERE id = $1', [
      user.id,
      newEmail,
      nextHash,
    ]);
  }
  const ratna = await db.query<{ id: number; password_hash: string }>(
    'SELECT id, password_hash FROM users WHERE email = $1 LIMIT 1',
    ['ratna@screna.id']
  );
  if (ratna.rows[0] && verifyPassword('Healio123!', ratna.rows[0].password_hash)) {
    await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [
      ratna.rows[0].id,
      hashPassword('Screna123!'),
    ]);
  }
}
