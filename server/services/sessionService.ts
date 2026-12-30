import type { PgDatabase } from '../db/client';
import type {
  SessionAnswer,
  SessionDetail,
  SessionSummary,
  ShareInfo,
  ShareOptions,
  ShareStatus,
} from '../../shared/api';
import type {
  FiredRuleTrace,
  KnowledgeBase,
  RuleType,
  ScreeningResult,
  SuspectedDiseaseMatch,
  TriageCode,
  TriageInfo,
} from '../../shared/types';
import { RED_FLAG_SYMPTOM_CODES } from '../../shared/complaints';
import { SUPPLEMENTAL_RED_FLAGS } from '../../shared/forwardChainingEngine';
import { notFound, toIso, toIsoOrNull } from '../lib/http';

export interface SessionRow {
  id: number;
  user_id: number;
  keluhan_utama: string;
  durasi_hari: number;
  kelompok_rentan: boolean;
  tanda_waspada: boolean;
  is_red_flag: boolean;
  alasan_red_flag: string | null;
  dugaan_utama: string | null;
  dugaan_nama: string | null;
  daftar_dugaan: SuspectedDiseaseMatch[];
  kode_triase: TriageCode;
  triase_nama: string;
  triase_warna: string;
  versi_kb: number;
  durasi_detik: number;
  created_at: Date | string;
  pengingat_jam: number | null;
  share_aktif: number;
}

export const SESSION_SELECT = `
  SELECT s.*, p.nama AS dugaan_nama, t.nama AS triase_nama, t.warna_hex AS triase_warna,
         t.pengingat_jam,
         (SELECT COUNT(*)::int FROM berbagi_hasil b
           WHERE b.sesi_id = s.id AND b.dicabut_pada IS NULL AND b.kedaluwarsa > NOW()) AS share_aktif
  FROM sesi_skrining s
  JOIN tingkat_triase t ON t.kode = s.kode_triase
  LEFT JOIN penyakit p ON p.kode = s.dugaan_utama`;

export function toSummary(r: SessionRow, pengingatAktif = true): SessionSummary {
  const created = r.created_at instanceof Date ? r.created_at : new Date(String(r.created_at));
  const nextCheckAt =
    pengingatAktif && r.pengingat_jam
      ? new Date(created.getTime() + r.pengingat_jam * 3600 * 1000).toISOString()
      : null;
  return {
    id: r.id,
    createdAt: created.toISOString(),
    keluhanUtama: r.keluhan_utama,
    triageCode: r.kode_triase,
    triageName: r.triase_nama,
    triageColor: r.triase_warna,
    isRedFlag: Boolean(r.is_red_flag),
    dugaanUtama: r.dugaan_utama,
    dugaanUtamaNama: r.dugaan_nama,
    kbVersion: r.versi_kb,
    nextCheckAt,
    activeShares: Number(r.share_aktif ?? 0),
  };
}

export interface ShareRow {
  id: number;
  sesi_id: number;
  pasien_id: number;
  dokter_id: number | null;
  dokter_nama: string | null;
  token_akses: string;
  opsi_data: ShareOptions;
  durasi_hari: number;
  persetujuan_waktu: Date | string;
  kedaluwarsa: Date | string;
  dicabut_pada: Date | string | null;
  terakhir_dibuka_dokter: Date | string | null;
  jumlah_dibuka: number;
  catatan_dokter: string | null;
  catatan_waktu: Date | string | null;
}

export const SHARE_SELECT = `
  SELECT b.*, u.nama AS dokter_nama
  FROM berbagi_hasil b
  LEFT JOIN users u ON u.id = b.dokter_id`;

export function shareStatus(r: Pick<ShareRow, 'dicabut_pada' | 'kedaluwarsa'>, now = new Date()): ShareStatus {
  if (r.dicabut_pada) return 'DICABUT';
  const exp = r.kedaluwarsa instanceof Date ? r.kedaluwarsa : new Date(String(r.kedaluwarsa));
  return exp.getTime() <= now.getTime() ? 'KEDALUWARSA' : 'AKTIF';
}

export function toShareInfo(r: ShareRow): ShareInfo {
  return {
    id: r.id,
    sessionId: r.sesi_id,
    token: r.token_akses,
    status: shareStatus(r),
    doctorId: r.dokter_id,
    doctorName: r.dokter_nama,
    options: {
      jawaban: Boolean(r.opsi_data?.jawaban),
      jejakAturan: Boolean(r.opsi_data?.jejakAturan),
      konteks: Boolean(r.opsi_data?.konteks),
    },
    durasiHari: r.durasi_hari,
    createdAt: toIso(r.persetujuan_waktu),
    expiresAt: toIso(r.kedaluwarsa),
    revokedAt: toIsoOrNull(r.dicabut_pada),
    lastOpenedAt: toIsoOrNull(r.terakhir_dibuka_dokter),
    openCount: Number(r.jumlah_dibuka ?? 0),
    doctorNote: r.catatan_dokter,
    doctorNoteAt: toIsoOrNull(r.catatan_waktu),
  };
}

export async function getSessionRow(db: PgDatabase, id: number): Promise<SessionRow> {
  const { rows } = await db.query<SessionRow>(`${SESSION_SELECT} WHERE s.id = $1`, [id]);
  if (!rows[0]) throw notFound('Sesi skrining tidak ditemukan.');
  return rows[0];
}

export async function loadAnswers(db: PgDatabase, sessionId: number): Promise<SessionAnswer[]> {
  const { rows } = await db.query<{ kode_gejala: string; jawaban: boolean; label: string; is_red_flag: boolean }>(
    `SELECT j.kode_gejala, j.jawaban, g.label, g.is_red_flag
     FROM jawaban_skrining j JOIN gejala g ON g.kode = j.kode_gejala
     WHERE j.sesi_id = $1 ORDER BY j.urutan ASC`,
    [sessionId]
  );
  return rows.map((r) => ({
    code: r.kode_gejala,
    label: r.label,
    answer: Boolean(r.jawaban),
    isRedFlag: Boolean(r.is_red_flag),
  }));
}

/**
 * Merekonstruksi ScreeningResult dari data tersimpan (bukan inferensi ulang),
 * sehingga hasil historis tetap sesuai versi basis pengetahuan saat skrining dilakukan.
 */
export async function rebuildResult(
  db: PgDatabase,
  kb: KnowledgeBase,
  row: SessionRow,
  answers: SessionAnswer[]
): Promise<ScreeningResult> {
  const [trace, triageRow] = await Promise.all([
    db.query<{
      urutan: number;
      kode_aturan: string;
      jenis: RuleType;
      prioritas: number;
      ekspresi: string;
      konklusi: string;
      label_konklusi: string;
      penjelasan: string;
      fakta_cocok: string[];
    }>('SELECT * FROM jejak_inferensi WHERE sesi_id = $1 ORDER BY urutan ASC', [row.id]),
    db.query<{
      kode: TriageCode;
      nama: string;
      warna_hex: string;
      bg_hex: string;
      batas_waktu: string;
      rekomendasi: string;
      pengingat_jam: number | null;
      daftar_jangan: string[];
    }>('SELECT * FROM tingkat_triase WHERE kode = $1', [row.kode_triase]),
  ]);

  const firedRules: FiredRuleTrace[] = trace.rows.map((t) => ({
    step: t.urutan,
    code: t.kode_aturan,
    type: t.jenis,
    priority: t.prioritas,
    expression: t.ekspresi,
    conclusion: t.konklusi,
    conclusionLabel: t.label_konklusi,
    explanation: t.penjelasan,
    matchedFacts: Array.isArray(t.fakta_cocok) ? t.fakta_cocok : [],
  }));

  const t = triageRow.rows[0];
  const triage: TriageInfo = t
    ? {
        code: t.kode,
        name: t.nama,
        colorHex: t.warna_hex,
        bgHex: t.bg_hex,
        timeframe: t.batas_waktu,
        recommendation: t.rekomendasi,
        reminderHours: t.pengingat_jam,
        dontList: Array.isArray(t.daftar_jangan) ? t.daftar_jangan : [],
      }
    : kb.triageLevels.find((x) => x.code === row.kode_triase)!;

  const suspected = Array.isArray(row.daftar_dugaan) ? row.daftar_dugaan : [];
  const answerMap = new Map(answers.map((a) => [a.code, a]));
  const dynamicRedFlags = answers
    .filter((a) => a.answer && (a.isRedFlag || a.code in SUPPLEMENTAL_RED_FLAGS))
    .map((a) => ({ code: a.code, label: a.label }));
  const triggeredRedFlagSymptoms =
    dynamicRedFlags.length > 0
      ? dynamicRedFlags
      : RED_FLAG_SYMPTOM_CODES.filter((c) => answerMap.get(c)?.answer).map((c) => ({
          code: c,
          label: answerMap.get(c)?.label ?? c,
        }));

  return {
    kbVersion: row.versi_kb,
    triageCode: row.kode_triase,
    triage,
    allTriageFacts: Array.from(
      new Set([row.kode_triase, ...firedRules.map((f) => f.conclusion).filter((c): c is TriageCode => /^T[1-3]$/.test(c))])
    ).sort() as TriageCode[],
    hasRedFlag: Boolean(row.is_red_flag),
    redFlagReasons: firedRules
      .filter((f) => f.type === 'RED_FLAG')
      .map((f) => ({
        ruleCode: f.code,
        label: f.conclusionLabel,
        explanation: f.explanation,
        triggeredSymptoms: f.matchedFacts,
      })),
    triggeredRedFlagSymptoms,
    unidentified: suspected.length === 0,
    primarySuspected: suspected[0] ?? null,
    suspectedDiseases: suspected,
    firedRules,
    contextSummary: {
      durationDays: row.durasi_hari,
      isVulnerable: Boolean(row.kelompok_rentan),
      hasAlarmSigns: Boolean(row.tanda_waspada),
    },
    notADiagnosisLabel: 'Ini bukan diagnosis medis',
  };
}

export async function loadSessionDetail(
  db: PgDatabase,
  kb: KnowledgeBase,
  sessionId: number,
  pengingatAktif: boolean
): Promise<SessionDetail> {
  const [row, answers, shares] = await Promise.all([
    getSessionRow(db, sessionId),
    loadAnswers(db, sessionId),
    db.query<ShareRow>(`${SHARE_SELECT} WHERE b.sesi_id = $1 ORDER BY b.id DESC`, [sessionId]),
  ]);
  const result = await rebuildResult(db, kb, row, answers);
  return {
    summary: toSummary(row, pengingatAktif),
    result,
    answers,
    durationSeconds: row.durasi_detik,
    shares: shares.rows.map(toShareInfo),
  };
}
