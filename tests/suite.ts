/**
 * Rangkaian pengujian Healio (satu sumber kebenaran), dijalankan oleh:
 *  - Bun:  `bun test tests/healio.test.ts`
 *  - Node: `npm run test:node` (tests/run-tests.ts)
 * Database memakai PGlite in-memory sehingga tidak butuh server PostgreSQL.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ForwardChainingEngine, WorkingMemory, createRuleInstance } from '../shared/forwardChainingEngine';
import { CLINICAL_VIGNETTES, ENGINE_TEST_CASES, runRegressionSuite } from '../shared/clinicalVignettes';
import { formatExpression } from '../shared/expression';
import { symptomQuestionsFor, isVulnerableByAge } from '../shared/complaints';
import type { KnowledgeBase, RuleDefinition, ScreeningResult, UserProfile } from '../shared/types';
import type {
  AdminUserItem,
  AuthResponse,
  DoctorInboxItem,
  DoctorShareView,
  KbVersionDetail,
  OtpChallenge,
  SessionDetail,
  SessionSummary,
  ShareInfo,
} from '../shared/api';
import { initPostgresDatabase, type PgDatabase } from '../server/db/client';
import { buildKnowledgeBaseFromPg, seedDatabaseIfEmpty } from '../server/db/seed';
import { KbService } from '../server/services/kbService';
import { createApp, type HealioApp } from '../server/app';
import {
  CF_THRESHOLD,
  cfToPercent,
  combineAnd,
  combineOr,
  combineSequential,
  ruleCf,
} from '../shared/certaintyFactor';
import { HybridScreeningEvaluator, type HybridSymptomAnswer } from '../shared/hybridScreeningEvaluator';
import { checkRequestRateLimit, SlidingWindowRateLimiter } from '../server/lib/rateLimit';
import { assertProductionSecurityConfig, resolveCorsOrigin } from '../server/lib/security';
import { otpDevMode } from '../server/services/authService';

// Kode OTP uji tidak perlu dicetak ke konsol saat pengujian.
process.env.HEALIO_OTP_LOG ??= '0';
process.env.SCRENA_OTP_LOG ??= '0';
process.env.SCRENA_DISABLE_RATE_LIMIT ??= '1';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const KB_JSON: KnowledgeBase = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../kb/knowledge_base.json'), 'utf8')
);

export interface TestCase {
  name: string;
  fn: () => Promise<void> | void;
}
export interface Suite {
  name: string;
  tests: TestCase[];
}

// ---------------------------------------------------------------- fixture
interface Fixture {
  db: PgDatabase;
  kb: KbService;
  app: HealioApp;
}
let fixturePromise: Promise<Fixture> | null = null;

function fixture(): Promise<Fixture> {
  fixturePromise ??= (async () => {
    const db = await initPostgresDatabase({ useMemoryPglite: true });
    await seedDatabaseIfEmpty(db);
    const kb = new KbService(db);
    await kb.reload();
    return { db, kb, app: createApp({ db, kb }) };
  })();
  return fixturePromise;
}

export async function teardown(): Promise<void> {
  if (fixturePromise) {
    const f = await fixturePromise;
    await f.db.close();
    fixturePromise = null;
  }
}

interface ApiResult<T> {
  status: number;
  body: T;
}

async function api<T = any>(
  method: string,
  url: string,
  opts: { token?: string; body?: unknown } = {}
): Promise<ApiResult<T>> {
  const { app } = await fixture();
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  const res = await app.handle(
    new Request(`http://localhost${url}`, {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    })
  );
  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {
    /* bukan JSON */
  }
  return { status: res.status, body };
}

async function login(email: string, password = 'Healio123!'): Promise<string> {
  const r = await api<AuthResponse>('POST', '/api/auth/login', { body: { email, password } });
  assert.equal(r.status, 200, `login ${email} gagal: ${JSON.stringify(r.body)}`);
  return r.body.token;
}

/** Formulir pendaftaran pasien Android yang valid; kolom bisa ditimpa. */
function patientForm(over: Record<string, unknown> = {}) {
  return {
    nama: 'Pasien Uji',
    email: 'pasien.uji@contoh.id',
    tanggalLahir: '1998-07-21',
    jenisKelamin: 'P',
    password: 'rahasia123',
    konfirmasiPassword: (over.password as string | undefined) ?? 'rahasia123',
    setujuKebijakanPrivasi: true,
    disclaimerDisetujui: true,
    ...over,
  };
}

/** Pendaftaran pasien lengkap: kirim formulir → verifikasi OTP (kode uji dari mode pengembangan). */
async function registerPatient(over: Record<string, unknown> = {}): Promise<AuthResponse> {
  const start = await api<OtpChallenge>('POST', '/api/auth/register/start', { body: patientForm(over) });
  assert.equal(start.status, 200, JSON.stringify(start.body));
  assert.ok(start.body.kodeUji, 'mode pengembangan menyertakan kode uji');
  const verify = await api<AuthResponse>('POST', '/api/auth/register/verify', {
    body: { ref: start.body.ref, kode: start.body.kodeUji },
  });
  assert.equal(verify.status, 200, JSON.stringify(verify.body));
  return verify.body;
}

const engine = new ForwardChainingEngine(KB_JSON);
const ruleCodes = (r: ScreeningResult) => r.firedRules.map((f) => f.code);

// ---------------------------------------------------------------- suites
const engineSuite: Suite = {
  name: 'Mesin inferensi forward chaining (13 test case PRD)',
  tests: ENGINE_TEST_CASES.map((tc) => ({
    name: `${tc.id} — ${tc.title}`,
    fn: () => {
      const res = engine.infer(tc.input);
      assert.equal(res.triageCode, tc.expectedTriage, `triase ${tc.id}`);
      assert.equal(res.hasRedFlag, tc.expectedRedFlag, `red flag ${tc.id}`);
      assert.ok(ruleCodes(res).includes(tc.expectedRule), `${tc.id} harus memicu ${tc.expectedRule}; terpicu ${ruleCodes(res)}`);
      if (tc.expectedDisease === null) assert.equal(res.suspectedDiseases.length, 0);
      else if (tc.expectedDisease) assert.ok(res.suspectedDiseases.some((d) => d.code === tc.expectedDisease));
      if (tc.expectedMatchPercentage !== undefined) {
        assert.equal(res.primarySuspected?.matchPercentage, tc.expectedMatchPercentage);
      }
    },
  })),
};

const engineBehaviourSuite: Suite = {
  name: 'Perilaku mesin inferensi',
  tests: [
    {
      name: 'Red flag menghentikan inferensi lebih awal (early stop) dan mengabaikan diagnosis',
      fn: () => {
        const r = engine.infer({ answers: { G17: true, G05: true, G06: true, G07: true }, durationDays: 2 });
        assert.deepEqual(ruleCodes(r), ['R01']);
        assert.equal(r.triageCode, 'T1');
        assert.equal(r.suspectedDiseases.length, 0);
        assert.deepEqual(r.triggeredRedFlagSymptoms.map((s) => s.code), ['G17']);
      },
    },
    {
      name: 'CNF: premis satu kelompok = OR, beda kelompok = AND',
      fn: () => {
        const def: RuleDefinition = {
          code: 'RX1',
          type: 'DIAGNOSIS',
          priority: 3,
          expression: '',
          conclusion: 'P01',
          conclusionLabel: '',
          explanation: '',
          premises: [
            { clauseGroup: 1, factCode: 'G01', operator: 'EQ', value: 'true' },
            { clauseGroup: 2, factCode: 'G03', operator: 'EQ', value: 'true' },
            { clauseGroup: 2, factCode: 'G04', operator: 'EQ', value: 'true' },
          ],
        };
        const rule = createRuleInstance(def);
        assert.equal(rule.matches(new WorkingMemory({ answers: { G01: true, G04: true } })), true);
        assert.equal(rule.matches(new WorkingMemory({ answers: { G01: true } })), false);
        assert.equal(rule.matches(new WorkingMemory({ answers: { G03: true, G04: true } })), false);
      },
    },
    {
      name: 'Durasi dinormalisasi ke rentang 0–365 hari',
      fn: () => {
        assert.equal(new WorkingMemory({ durationDays: -4 }).durationDays, 0);
        assert.equal(new WorkingMemory({ durationDays: 9999 }).durationDays, 365);
        assert.equal(new WorkingMemory({ durationDays: Number.NaN }).durationDays, 0);
      },
    },
    {
      name: 'Konflik urgensi: triase paling mendesak menang (T2 > T3) dan jejak berurutan',
      fn: () => {
        const r = engine.infer({ answers: { G01: true, G02: true, G09: true, G11: true }, durationDays: 2 });
        assert.equal(r.triageCode, 'T2');
        assert.deepEqual(r.allTriageFacts, ['T2', 'T3']);
        assert.deepEqual(r.firedRules.map((f) => f.step), r.firedRules.map((_, i) => i + 1));
      },
    },
    {
      name: 'Apendisitis selalu diurutkan sebagai dugaan utama',
      fn: () => {
        const r = engine.infer({ answers: { G05: true, G06: true, G07: true, G15: true, G16: true }, durationDays: 1 });
        assert.equal(r.primarySuspected?.code, 'P05');
        assert.equal(r.triageCode, 'T1');
      },
    },
    {
      name: 'Uji regresi 36 vinyet klinis: sensitivitas red flag 100% & akurasi triase ≥ 90%',
      fn: () => {
        const rep = runRegressionSuite(KB_JSON);
        assert.equal(rep.totalVignettes, CLINICAL_VIGNETTES.length);
        assert.equal(rep.allTcPassed, true, JSON.stringify(rep.tcDetails.filter((t) => !t.passed)));
        assert.equal(rep.redFlagSensitivity, 100);
        assert.ok(rep.triageAccuracy >= 90, `akurasi ${rep.triageAccuracy}`);
        assert.equal(rep.passed, true);
      },
    },
    {
      name: 'Ekspresi aturan tersusun dari premis (R14)',
      fn: () => {
        const r14 = KB_JSON.rules.find((r) => r.code === 'R14')!;
        assert.equal(formatExpression(r14.premises), '(P01 ∨ P02) ∧ (F01 ≥ 14 ∨ F02 ∨ F03)');
        const r15 = KB_JSON.rules.find((r) => r.code === 'R15')!;
        assert.equal(formatExpression(r15.premises), '(P01 ∨ P02) ∧ F01 < 14 ∧ ¬F02 ∧ ¬F03');
      },
    },
    {
      name: 'Pertanyaan per keluhan utama tidak memuat red flag; usia rentan terdeteksi',
      fn: () => {
        const qs = symptomQuestionsFor(KB_JSON, 'DIARRHEA').map((s) => s.code);
        assert.ok(qs.includes('G09') && qs.includes('G10'));
        assert.ok(!qs.some((c) => ['G17', 'G18', 'G19', 'G20'].includes(c)));
        const now = new Date('2026-12-18');
        assert.equal(isVulnerableByAge(1964, now), true);
        assert.equal(isVulnerableByAge(2006, now), false);
        assert.equal(isVulnerableByAge(2023, now), true);
      },
    },
  ],
};

const dbSuite: Suite = {
  name: 'Lapisan data PostgreSQL (PGlite in-memory)',
  tests: [
    {
      name: 'Seed membuat 5 akun persona, 20 aturan v1 PUBLISHED, dan 2 sesi contoh',
      fn: async () => {
        const { db } = await fixture();
        const users = await db.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM users');
        const rules = await db.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM aturan WHERE versi_kb = 1');
        const sessions = await db.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM sesi_skrining');
        assert.equal(users.rows[0].n, 5);
        assert.equal(rules.rows[0].n, 20);
        assert.equal(sessions.rows[0].n, 2);
      },
    },
    {
      name: 'Seed idempoten (pemanggilan ulang tidak menduplikasi data)',
      fn: async () => {
        const { db } = await fixture();
        await seedDatabaseIfEmpty(db);
        const users = await db.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM users');
        assert.equal(users.rows[0].n, 5);
      },
    },
    {
      name: 'KB yang dibangun dari PostgreSQL setara dengan knowledge_base.json pada semua vinyet',
      fn: async () => {
        const { db } = await fixture();
        const pgKb = await buildKnowledgeBaseFromPg(db, 1);
        assert.equal(pgKb.rules.length, KB_JSON.rules.length);
        const pgEngine = new ForwardChainingEngine(pgKb);
        for (const v of CLINICAL_VIGNETTES) {
          const a = engine.infer(v.input);
          const b = pgEngine.infer(v.input);
          assert.equal(b.triageCode, a.triageCode, v.id);
          assert.deepEqual(b.suspectedDiseases.map((d) => d.code), a.suspectedDiseases.map((d) => d.code), v.id);
          assert.deepEqual(ruleCodes(b), ruleCodes(a), v.id);
        }
      },
    },
    {
      name: 'Isi klinis berversi v1 (gejala, penyakit, triase, fakta konteks, disclaimer) sama dengan JSON',
      fn: async () => {
        const { db } = await fixture();
        const pgKb = await buildKnowledgeBaseFromPg(db, 1);
        const byCode = <T extends { code: string }>(xs: T[]) => [...xs].sort((a, b) => a.code.localeCompare(b.code));
        assert.deepEqual(byCode(pgKb.symptoms), byCode(KB_JSON.symptoms));
        assert.deepEqual(byCode(pgKb.diseases), byCode(KB_JSON.diseases));
        assert.deepEqual(byCode(pgKb.triageLevels), byCode(KB_JSON.triageLevels));
        assert.deepEqual(pgKb.contextFacts, KB_JSON.contextFacts);
        assert.equal(pgKb.disclaimer, KB_JSON.disclaimer);
      },
    },
    {
      name: 'Migrasi database lama: versi tanpa isi berversi diisi ulang dari registri saat skema dijalankan',
      fn: async () => {
        const { db } = await fixture();
        await db.query('DELETE FROM gejala_versi WHERE versi_kb = 1');
        await db.query('DELETE FROM penyakit_versi WHERE versi_kb = 1');
        await db.query('DELETE FROM triase_versi WHERE versi_kb = 1');
        await db.exec(fs.readFileSync(path.resolve(__dirname, '../server/db/schema.pg.sql'), 'utf8'));
        const kb = await buildKnowledgeBaseFromPg(db, 1);
        assert.equal(kb.symptoms.length, 20);
        assert.equal(kb.diseases.length, 5);
        assert.equal(kb.triageLevels.length, 3);
      },
    },
  ],
};

let pasienToken = '';
let savedSessionId = 0;
let shareToken = '';
let shareId = 0;

const apiSuite: Suite = {
  name: 'REST API Elysia',
  tests: [
    {
      name: 'GET /api/health & /kb/version.json',
      fn: async () => {
        const h = await api('GET', '/api/health');
        assert.equal(h.status, 200);
        assert.equal(h.body.db, 'pglite');
        const v = await api('GET', '/kb/version.json');
        assert.equal(v.body.version, 1);
        assert.equal(v.body.rulesCount, 20);
        const kb = await api<KnowledgeBase>('GET', '/api/kb');
        assert.equal(kb.body.symptoms.length, 20);
        assert.equal(kb.body.contextFacts?.length, 3);
      },
    },
    {
      name: 'Inferensi tamu: red flag → T1, kode gejala asing diabaikan',
      fn: async () => {
        const r = await api<ScreeningResult>('POST', '/api/screening/infer', {
          body: { answers: { G19: true, XX99: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false },
        });
        assert.equal(r.status, 200);
        assert.equal(r.body.triageCode, 'T1');
        assert.equal(r.body.hasRedFlag, true);
      },
    },
    {
      name: 'Validasi body: field wajib hilang → 422; durasi di luar rentang → 400',
      fn: async () => {
        const a = await api('POST', '/api/screening/infer', { body: { answers: {} } });
        assert.equal(a.status, 422);
        const b = await api('POST', '/api/screening/infer', {
          body: { answers: {}, durationDays: 999, isVulnerable: false, hasAlarmSigns: false },
        });
        assert.equal(b.status, 400);
      },
    },
    {
      name: 'Registrasi pasien (Android) dengan OTP, login, dan /auth/me',
      fn: async () => {
        // K3: Pendaftaran publik /api/auth/register dinonaktifkan (pasien wajib OTP Android, pakar dibuat Admin).
        const old = await api('POST', '/api/auth/register', {
          body: { nama: 'Rani', email: 'rani.uji@contoh.id', password: 'rahasia123', peran: 'pasien', disclaimerDisetujui: true },
        });
        assert.equal(old.status, 403);

        const reg = await registerPatient({ nama: 'Rani Uji', email: 'Rani.Uji@Contoh.id', password: 'rahasia123', tanggalLahir: '1999-04-12' });
        assert.equal(reg.user.email, 'rani.uji@contoh.id');
        assert.equal(reg.user.tanggalLahir, '1999-04-12');
        assert.equal(reg.user.tahunLahir, 1999);
        assert.ok(reg.refreshToken?.startsWith('hrt_'), 'pendaftaran Android menerbitkan refresh token');
        const dup = await api<{ detail: { fields: Record<string, string> } }>('POST', '/api/auth/register/start', {
          body: patientForm({ email: 'rani.uji@contoh.id' }),
        });
        assert.equal(dup.status, 400);
        assert.match(dup.body.detail.fields.email, /sudah digunakan/);
        pasienToken = await login('rani.uji@contoh.id', 'rahasia123');
        const me = await api('GET', '/api/auth/me', { token: pasienToken });
        assert.equal(me.body.nama, 'Rani Uji');
        assert.ok(me.body.disclaimerWaktu, 'waktu persetujuan saat registrasi harus tercatat');
      },
    },
    {
      name: 'Persetujuan disclaimer dari aplikasi dicatat di server (waktu + log audit)',
      fn: async () => {
        const { db } = await fixture();
        await db.query(`UPDATE users SET disclaimer_disetujui = FALSE, disclaimer_waktu = NULL WHERE email = 'rani.uji@contoh.id'`);
        const before = await api<UserProfile>('GET', '/api/auth/me', { token: pasienToken });
        assert.equal(before.body.disclaimerDisetujui, false);
        assert.equal((await api('POST', '/api/users/me/consent', { token: pasienToken, body: { disclaimerDisetujui: false } })).status, 400);
        assert.equal((await api('POST', '/api/users/me/consent', { body: { disclaimerDisetujui: true } })).status, 401);
        const ok = await api<UserProfile>('POST', '/api/users/me/consent', {
          token: pasienToken,
          body: { disclaimerDisetujui: true, sumber: 'android' },
        });
        assert.equal(ok.status, 200, JSON.stringify(ok.body));
        assert.equal(ok.body.disclaimerDisetujui, true);
        assert.ok(ok.body.disclaimerWaktu);
        // Mengirim ulang tidak menimpa waktu atau menulis log ganda.
        await api('POST', '/api/users/me/consent', { token: pasienToken, body: { disclaimerDisetujui: true } });
        const log = await db.query<{ n: number }>(
          `SELECT COUNT(*)::int AS n FROM log_audit WHERE aksi = 'PERSETUJUAN_DISCLAIMER' AND user_id = $1`,
          [ok.body.id]
        );
        assert.equal(log.rows[0].n, 1);
      },
    },
    {
      name: 'Aturan registrasi: kesalahan per kolom (sandi, konfirmasi, tanggal lahir, persetujuan); dokter tanpa STR ditolak',
      fn: async () => {
        const bad = await api<{ error: string; detail: { fields: Record<string, string> } }>('POST', '/api/auth/register/start', {
          body: patientForm({
            nama: 'X',
            email: 'bukan-email',
            noHp: '0813000004',
            tanggalLahir: '2001-02-30',
            jenisKelamin: 'X',
            password: 'pendek',
            setujuKebijakanPrivasi: false,
          }),
        });
        assert.equal(bad.status, 400);
        assert.deepEqual(Object.keys(bad.body.detail.fields).sort(), [
          'email',
          'jenisKelamin',
          'nama',
          'noHp',
          'password',
          'persetujuan',
          'tanggalLahir',
        ]);
        assert.match(bad.body.detail.fields.noHp, /sudah digunakan/, 'nomor HP Dina (format lokal) terdeteksi dipakai');
        const mismatch = await api<{ detail: { fields: Record<string, string> } }>('POST', '/api/auth/register/start', {
          body: patientForm({ email: 'y@contoh.id', konfirmasiPassword: 'rahasia124' }),
        });
        assert.deepEqual(Object.keys(mismatch.body.detail.fields), ['konfirmasiPassword']);
        const base = { nama: 'X Uji', email: 'x@contoh.id', peran: 'dokter', disclaimerDisetujui: true };
        assert.equal((await api('POST', '/api/auth/register', { body: { ...base, password: 'rahasia123' } })).status, 403);
      },
    },
    {
      name: 'OTP pendaftaran: kode salah dihitung, kirim ulang berjeda, kode lama tidak berlaku, sekali pakai',
      fn: async () => {
        const start = await api<OtpChallenge>('POST', '/api/auth/register/start', {
          body: patientForm({ email: 'otp.uji@contoh.id', noHp: '+62 821-5550-0101' }),
        });
        assert.equal(start.status, 200, JSON.stringify(start.body));
        assert.equal(start.body.dikirimKe, 'o******@contoh.id');
        assert.match(start.body.kodeUji ?? '', /^\d{6}$/);
        const wrongCode = start.body.kodeUji === '000000' ? '111111' : '000000';
        const wrong = await api('POST', '/api/auth/register/verify', { body: { ref: start.body.ref, kode: wrongCode } });
        assert.equal(wrong.status, 400);
        assert.match(wrong.body.error, /Sisa 4 percobaan/);
        // Kirim ulang sebelum jeda 60 detik ditolak.
        const early = await api('POST', '/api/auth/otp/resend', { body: { ref: start.body.ref } });
        assert.equal(early.status, 429);
        const { db } = await fixture();
        await db.query(`UPDATE kode_otp SET dikirim_pada = NOW() - INTERVAL '2 minutes' WHERE ref = $1`, [start.body.ref]);
        const resent = await api<OtpChallenge>('POST', '/api/auth/otp/resend', { body: { ref: start.body.ref } });
        assert.equal(resent.status, 200);
        if (resent.body.kodeUji !== start.body.kodeUji) {
          const stale = await api('POST', '/api/auth/register/verify', { body: { ref: start.body.ref, kode: start.body.kodeUji } });
          assert.equal(stale.status, 400, 'kode sebelum kirim ulang tidak berlaku');
        }
        const ok = await api<AuthResponse>('POST', '/api/auth/register/verify', { body: { ref: start.body.ref, kode: resent.body.kodeUji } });
        assert.equal(ok.status, 200, JSON.stringify(ok.body));
        assert.equal(ok.body.user.noHp, '082155500101', 'nomor HP disimpan dalam format lokal');
        const again = await api('POST', '/api/auth/register/verify', { body: { ref: start.body.ref, kode: resent.body.kodeUji } });
        assert.equal(again.status, 410, 'OTP sekali pakai');
        const row = await db.query<{ kebijakan_privasi_waktu: Date | null; jenis_kelamin: string }>(
          'SELECT kebijakan_privasi_waktu, jenis_kelamin FROM users WHERE email = $1',
          ['otp.uji@contoh.id']
        );
        assert.ok(row.rows[0].kebijakan_privasi_waktu, 'waktu persetujuan kebijakan privasi dicatat (UU PDP)');
        assert.equal(row.rows[0].jenis_kelamin, 'P');
        // Kedaluwarsa: kode tidak bisa dipakai setelah 10 menit.
        const late = await api<OtpChallenge>('POST', '/api/auth/register/start', { body: patientForm({ email: 'telat@contoh.id' }) });
        await db.query(`UPDATE kode_otp SET kedaluwarsa = NOW() - INTERVAL '1 second' WHERE ref = $1`, [late.body.ref]);
        const expired = await api('POST', '/api/auth/register/verify', { body: { ref: late.body.ref, kode: late.body.kodeUji } });
        assert.equal(expired.status, 410);
      },
    },
    {
      name: 'Masuk Android: email atau nomor HP, token akses + refresh berotasi, akun staf 403, akun nonaktif pesan generik',
      fn: async () => {
        const byPhone = await api<AuthResponse>('POST', '/api/auth/login', {
          body: { identitas: '+62 813-000-004', password: 'Healio123!', aplikasi: 'android' },
        });
        assert.equal(byPhone.status, 200, JSON.stringify(byPhone.body));
        assert.equal(byPhone.body.user.email, 'dina@healio.id');
        assert.equal(byPhone.body.accessExpiresIn, 1800);
        const refresh1 = byPhone.body.refreshToken!;

        const rotated = await api<AuthResponse>('POST', '/api/auth/refresh', { body: { refreshToken: refresh1 } });
        assert.equal(rotated.status, 200);
        assert.notEqual(rotated.body.refreshToken, refresh1, 'refresh token dirotasi');
        assert.equal((await api('GET', '/api/screenings', { token: rotated.body.token })).status, 200);
        // Token lama dipakai ulang → semua sesi dicabut, termasuk token baru.
        assert.equal((await api('POST', '/api/auth/refresh', { body: { refreshToken: refresh1 } })).status, 401);
        assert.equal((await api('POST', '/api/auth/refresh', { body: { refreshToken: rotated.body.refreshToken } })).status, 401);
        assert.equal((await api('GET', '/api/screenings', { token: rotated.body.token })).status, 401, 'token akses ikut dicabut');

        const staff = await api('POST', '/api/auth/login', {
          body: { identitas: 'sari@healio.id', password: 'Healio123!', aplikasi: 'android' },
        });
        assert.equal(staff.status, 403);
        assert.match(staff.body.error, /portal web/);
        assert.equal(staff.body.token, undefined);

        // Keluar mencabut refresh token.
        const fresh = await api<AuthResponse>('POST', '/api/auth/login', {
          body: { identitas: 'dina@healio.id', password: 'Healio123!', aplikasi: 'android' },
        });
        assert.equal((await api('POST', '/api/auth/logout', { body: { refreshToken: fresh.body.refreshToken } })).status, 200);
        assert.equal((await api('POST', '/api/auth/refresh', { body: { refreshToken: fresh.body.refreshToken } })).status, 401);

        const { db } = await fixture();
        await db.query(`UPDATE users SET aktif = FALSE WHERE email = 'otp.uji@contoh.id'`);
        const inactive = await api('POST', '/api/auth/login', {
          body: { identitas: 'otp.uji@contoh.id', password: 'rahasia123', aplikasi: 'android' },
        });
        assert.equal(inactive.status, 401);
        assert.equal(inactive.body.error, 'Email/nomor HP atau kata sandi salah.');
        await db.query(`UPDATE users SET aktif = TRUE WHERE email = 'otp.uji@contoh.id'`);
      },
    },
    {
      name: 'Batas percobaan masuk: 5 kali gagal → terkunci 15 menit (sandi benar pun ditolak), tercatat di audit',
      fn: async () => {
        for (let i = 0; i < 4; i++) {
          const r = await api('POST', '/api/auth/login', { body: { identitas: 'otp.uji@contoh.id', password: 'salah12345', aplikasi: 'android' } });
          assert.equal(r.status, 401);
        }
        const fifth = await api('POST', '/api/auth/login', { body: { identitas: 'otp.uji@contoh.id', password: 'salah12345', aplikasi: 'android' } });
        assert.equal(fifth.status, 429);
        assert.equal(fifth.body.detail.retryAfterSeconds, 900);
        const correct = await api('POST', '/api/auth/login', { body: { identitas: 'otp.uji@contoh.id', password: 'rahasia123', aplikasi: 'android' } });
        assert.equal(correct.status, 429, 'selama terkunci, sandi benar pun ditolak');
        // Identitas yang tidak terdaftar juga dibatasi (tidak membocorkan keberadaan akun).
        for (let i = 0; i < 5; i++) {
          await api('POST', '/api/auth/login', { body: { identitas: 'tidak.ada@contoh.id', password: 'salah12345' } });
        }
        assert.equal((await api('POST', '/api/auth/login', { body: { identitas: 'tidak.ada@contoh.id', password: 'x' } })).status, 429);
        const { db } = await fixture();
        const log = await db.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM log_audit WHERE aksi = 'LOGIN_TERKUNCI'`);
        assert.ok(log.rows[0].n >= 2);
        await db.query(`DELETE FROM percobaan_login WHERE kunci = 'email:otp.uji@contoh.id'`);
      },
    },
    {
      name: 'Lupa kata sandi: OTP, sandi baru, semua sesi lama dicabut; akun tak terdaftar mendapat respons serupa',
      fn: async () => {
        const session = await api<AuthResponse>('POST', '/api/auth/login', {
          body: { identitas: 'otp.uji@contoh.id', password: 'rahasia123', aplikasi: 'android' },
        });
        assert.equal(session.status, 200, JSON.stringify(session.body));

        const unknown = await api<OtpChallenge>('POST', '/api/auth/password/forgot', { body: { identitas: 'tidak.ada@contoh.id' } });
        assert.equal(unknown.status, 200);
        assert.ok(unknown.body.ref);
        const unknownReset = await api('POST', '/api/auth/password/reset', {
          body: { ref: unknown.body.ref, kode: unknown.body.kodeUji, passwordBaru: 'baru12345', konfirmasiPassword: 'baru12345' },
        });
        assert.equal(unknownReset.status, 400, 'kode untuk akun tak terdaftar tidak pernah berlaku');

        const forgot = await api<OtpChallenge>('POST', '/api/auth/password/forgot', { body: { identitas: '082155500101' } });
        assert.equal(forgot.status, 200);
        assert.equal(forgot.body.dikirimKe, 'o******@contoh.id', 'dikirim ke email akun, walau diminta lewat nomor HP');
        const weak = await api('POST', '/api/auth/password/reset', {
          body: { ref: forgot.body.ref, kode: forgot.body.kodeUji, passwordBaru: 'pendek', konfirmasiPassword: 'pendek' },
        });
        assert.equal(weak.status, 400);
        const reset = await api('POST', '/api/auth/password/reset', {
          body: { ref: forgot.body.ref, kode: forgot.body.kodeUji, passwordBaru: 'baru12345', konfirmasiPassword: 'baru12345' },
        });
        assert.equal(reset.status, 200, JSON.stringify(reset.body));
        assert.equal((await api('GET', '/api/auth/me', { token: session.body.token })).status, 401, 'token akses lama dicabut');
        assert.equal((await api('POST', '/api/auth/refresh', { body: { refreshToken: session.body.refreshToken } })).status, 401);
        assert.equal(
          (await api('POST', '/api/auth/login', { body: { identitas: 'otp.uji@contoh.id', password: 'rahasia123', aplikasi: 'android' } })).status,
          401
        );
        const relogin = await api<AuthResponse>('POST', '/api/auth/login', {
          body: { identitas: 'otp.uji@contoh.id', password: 'baru12345', aplikasi: 'android' },
        });
        assert.equal(relogin.status, 200);
        assert.equal((await api('GET', '/api/auth/me', { token: relogin.body.token })).status, 200);
      },
    },
    {
      name: 'Login salah → 401 dan tercatat di log audit',
      fn: async () => {
        const r = await api('POST', '/api/auth/login', { body: { email: 'budi@healio.id', password: 'salah12345' } });
        assert.equal(r.status, 401);
        const { db } = await fixture();
        const log = await db.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM log_audit WHERE aksi = 'LOGIN_GAGAL'`);
        assert.ok(log.rows[0].n >= 1);
      },
    },
    {
      name: 'Simpan skrining (persetujuan wajib) → riwayat & detail dengan jejak aturan',
      fn: async () => {
        const payload = {
          complaintCategory: 'DIARRHEA',
          answers: { G17: false, G18: false, G19: false, G20: false, G09: true, G10: true, G06: true, G11: false },
          durationDays: 2,
          isVulnerable: false,
          hasAlarmSigns: false,
          durationSeconds: 71,
        };
        const noConsent = await api('POST', '/api/screenings', { token: pasienToken, body: { ...payload, consent: false } });
        assert.equal(noConsent.status, 400);
        const saved = await api<{ id: number; result: ScreeningResult }>('POST', '/api/screenings', {
          token: pasienToken,
          body: { ...payload, consent: true },
        });
        assert.equal(saved.status, 200, JSON.stringify(saved.body));
        assert.equal(saved.body.result.triageCode, 'T3');
        savedSessionId = saved.body.id;

        const list = await api<SessionSummary[]>('GET', '/api/screenings', { token: pasienToken });
        assert.equal(list.body.length, 1);
        assert.equal(list.body[0].keluhanUtama, 'BAB Cair / Diare');
        assert.ok(list.body[0].nextCheckAt, 'jadwal cek ulang T3 (24 jam) harus ada');

        const detail = await api<SessionDetail>('GET', `/api/screenings/${savedSessionId}`, { token: pasienToken });
        assert.equal(detail.status, 200);
        assert.deepEqual(detail.body.result.firedRules.map((f) => f.code), ['R07', 'R08', 'R17']);
        assert.deepEqual(detail.body.result.firedRules[0].matchedFacts, ['G09', 'G10']);
        assert.deepEqual(detail.body.result.firedRules[2].matchedFacts, ['P03', 'F01', '¬G11', '¬F02', '¬F03']);
        assert.equal(detail.body.result.primarySuspected?.matchPercentage, 75);
        assert.equal(detail.body.answers.length, 8);
      },
    },
    {
      name: 'Kontrol akses: tanpa token 401, pasien lain 404, pasien ke admin 403',
      fn: async () => {
        assert.equal((await api('GET', '/api/screenings')).status, 401);
        const budi = await login('budi@healio.id');
        assert.equal((await api('GET', `/api/screenings/${savedSessionId}`, { token: budi })).status, 404);
        assert.equal((await api('GET', '/api/admin/stats', { token: pasienToken })).status, 403);
        assert.equal((await api('GET', '/api/kb-admin/versions', { token: pasienToken })).status, 403);
      },
    },
    {
      name: 'Berbagi hasil ke dokter terverifikasi (durasi 1/3/7 hari, minimisasi data)',
      fn: async () => {
        const doctors = await api<Array<{ id: number; nama: string }>>('GET', '/api/doctors', { token: pasienToken });
        const sari = doctors.body.find((d) => d.nama.includes('Sari'))!;
        assert.ok(sari, 'dr. Sari harus muncul (terverifikasi)');
        assert.ok(!doctors.body.some((d) => d.nama.includes('Hendra')), 'dokter PENDING tidak boleh muncul');

        const bad = await api('POST', '/api/shares', {
          token: pasienToken,
          body: { sessionId: savedSessionId, doctorId: sari.id, options: { jawaban: true, jejakAturan: true, konteks: true }, durasiHari: 5, consent: true },
        });
        assert.equal(bad.status, 400);

        const share = await api<ShareInfo>('POST', '/api/shares', {
          token: pasienToken,
          body: { sessionId: savedSessionId, doctorId: sari.id, options: { jawaban: false, jejakAturan: true, konteks: true }, durasiHari: 3, consent: true },
        });
        assert.equal(share.status, 200, JSON.stringify(share.body));
        assert.equal(share.body.status, 'AKTIF');
        assert.match(share.body.token, /^SCR-/);
        shareToken = share.body.token;
        shareId = share.body.id;
      },
    },
    {
      name: 'Dokter: kotak masuk, membuka hasil (jawaban disembunyikan), menulis catatan',
      fn: async () => {
        const sari = await login('sari@healio.id');
        const inbox = await api<DoctorInboxItem[]>('GET', '/api/doctor/inbox', { token: sari });
        assert.equal(inbox.status, 200);
        assert.ok(inbox.body.some((i) => i.token === shareToken));

        const view = await api<DoctorShareView>('GET', `/api/doctor/shares/${shareToken}`, { token: sari });
        assert.equal(view.status, 200, JSON.stringify(view.body));
        assert.equal(view.body.answers, null, 'pasien tidak mengizinkan jawaban dibagikan');
        assert.ok(view.body.result.firedRules.length > 0);
        assert.equal(view.body.share.openCount, 1);

        const note = await api<ShareInfo>('POST', `/api/doctor/shares/${shareToken}/note`, {
          token: sari,
          body: { catatan: 'Perbanyak minum oralit, kontrol bila demam.' },
        });
        assert.equal(note.status, 200);
        const mine = await api<Array<ShareInfo>>('GET', '/api/shares', { token: pasienToken });
        assert.equal(mine.body[0].doctorNote, 'Perbanyak minum oralit, kontrol bila demam.');
      },
    },
    {
      name: 'Dokter belum terverifikasi ditolak; setelah verifikasi admin tetap tak bisa membuka hasil milik dokter lain',
      fn: async () => {
        const hendra = await login('hendra@healio.id');
        assert.equal((await api('GET', '/api/doctor/inbox', { token: hendra })).status, 403);
        const admin = await login('admin@healio.id');
        const pending = await api<Array<{ userId: number; status: string; nama: string }>>('GET', '/api/admin/doctors', { token: admin });
        const h = pending.body.find((d) => d.nama.includes('Hendra'))!;
        assert.equal(h.status, 'PENDING');
        assert.equal(
          (await api('POST', `/api/admin/doctors/${h.userId}/verify`, { token: admin, body: { status: 'REJECTED' } })).status,
          400,
          'penolakan wajib beralasan'
        );
        const ok = await api('POST', `/api/admin/doctors/${h.userId}/verify`, { token: admin, body: { status: 'VERIFIED' } });
        assert.equal(ok.status, 200);
        assert.equal((await api('GET', '/api/doctor/inbox', { token: hendra })).status, 200);
        assert.equal((await api('GET', `/api/doctor/shares/${shareToken}`, { token: hendra })).status, 403);
      },
    },
    {
      name: 'Pasien mencabut akses → dokter mendapat 410',
      fn: async () => {
        const rev = await api<ShareInfo>('POST', `/api/shares/${shareId}/revoke`, { token: pasienToken });
        assert.equal(rev.body.status, 'DICABUT');
        const sari = await login('sari@healio.id');
        assert.equal((await api('GET', `/api/doctor/shares/${shareToken}`, { token: sari })).status, 410);
      },
    },
    {
      name: 'Admin: statistik dan log audit',
      fn: async () => {
        const admin = await login('admin@healio.id');
        const stats = await api('GET', '/api/admin/stats', { token: admin });
        assert.equal(stats.status, 200);
        assert.equal(stats.body.totalScreenings, 3);
        assert.equal(stats.body.users.pasien, 4, 'Dina, Budi, Rani, dan pasien hasil uji OTP');
        const audit = await api<Array<{ aksi: string }>>('GET', '/api/admin/audit?aksi=BERBAGI', { token: admin });
        const actions = audit.body.map((a) => a.aksi);
        for (const a of ['BERBAGI_BUAT', 'BERBAGI_DIBUKA', 'BERBAGI_CATATAN', 'BERBAGI_CABUT']) assert.ok(actions.includes(a), a);
      },
    },
    {
      name: 'Admin mengelola akun: daftar, nonaktifkan (dengan alasan) memutus akses, aktifkan kembali',
      fn: async () => {
        const admin = await login('admin@healio.id');
        const budiToken = await login('budi@healio.id');
        assert.equal((await api('GET', '/api/admin/users', { token: budiToken })).status, 403);

        const list = await api<AdminUserItem[]>('GET', '/api/admin/users?peran=pasien&q=budi', { token: admin });
        assert.equal(list.status, 200);
        const budi = list.body.find((u) => u.email === 'budi@healio.id')!;
        assert.ok(budi && budi.aktif && budi.jumlahSkrining >= 1);

        const me = await api<{ id: number }>('GET', '/api/auth/me', { token: admin });
        assert.equal((await api('POST', `/api/admin/users/${me.body.id}/status`, { token: admin, body: { aktif: false, alasan: 'x' } })).status, 400);
        assert.equal((await api('POST', `/api/admin/users/${budi.id}/status`, { token: admin, body: { aktif: false } })).status, 400, 'alasan wajib');
        const off = await api('POST', `/api/admin/users/${budi.id}/status`, { token: admin, body: { aktif: false, alasan: 'Uji penonaktifan' } });
        assert.equal(off.status, 200);
        assert.equal((await api('GET', '/api/auth/me', { token: budiToken })).status, 401, 'token lama langsung tidak berlaku');
        const denied = await api('POST', '/api/auth/login', { body: { email: 'budi@healio.id', password: 'Healio123!' } });
        assert.equal(denied.status, 403);
        assert.match(denied.body.error, /dinonaktifkan/);

        const on = await api('POST', `/api/admin/users/${budi.id}/status`, { token: admin, body: { aktif: true } });
        assert.equal(on.status, 200);
        assert.equal((await api('POST', '/api/auth/login', { body: { email: 'budi@healio.id', password: 'Healio123!' } })).status, 200);
        const audit = await api<Array<{ aksi: string }>>('GET', '/api/admin/audit?aksi=AKUN_', { token: admin });
        assert.deepEqual(new Set(audit.body.map((x) => x.aksi)), new Set(['AKUN_NONAKTIFKAN', 'AKUN_AKTIFKAN']));
      },
    },
    {
      name: 'Tata kelola KB: aturan merusak red flag diblokir uji regresi; validasi dokter & publikasi admin',
      fn: async () => {
        const admin = await login('admin@healio.id');
        const sari = await login('sari@healio.id');

        const hendra = await login('hendra@healio.id'); // terverifikasi admin pada tes sebelumnya

        assert.equal(
          (await api('POST', '/api/kb-admin/versions', { token: admin, body: { catatan: 'x' } })).status,
          403,
          'admin tidak membuat draf isi klinis'
        );
        const draft = await api('POST', '/api/kb-admin/versions', { token: sari, body: { catatan: 'Uji perubahan R01' } });
        assert.equal(draft.status, 200, JSON.stringify(draft.body));
        assert.equal(draft.body.versi, 2);
        assert.equal(draft.body.jumlahAturan, 20);
        assert.equal((await api('POST', '/api/kb-admin/versions', { token: sari })).status, 409, 'hanya satu draf aktif');

        const r01 = KB_JSON.rules.find((r) => r.code === 'R01')!;
        assert.equal(
          (await api('PUT', '/api/kb-admin/versions/2/rules/R01', { token: admin, body: r01 })).status,
          403,
          'admin tidak mengubah aturan klinis'
        );

        // Perubahan berbahaya: R01 kehilangan premis G18 (BAB hitam).
        const broken = await api<KbVersionDetail>('PUT', '/api/kb-admin/versions/2/rules/R01', {
          token: sari,
          body: { ...r01, premises: [r01.premises[0]] },
        });
        assert.equal(broken.status, 200, JSON.stringify(broken.body));
        assert.equal(broken.body.rules.find((r) => r.code === 'R01')?.expression, 'G17');

        const failed = await api('POST', '/api/kb-admin/versions/2/regression', { token: sari });
        assert.equal(failed.body.passed, false);
        assert.ok(failed.body.redFlagSensitivity < 100);
        assert.equal((await api('POST', '/api/kb-admin/versions/2/validate', { token: sari })).status, 409);
        assert.equal((await api('POST', '/api/kb-admin/versions/2/publish', { token: admin })).status, 409);

        // Validasi struktural: red flag harus T1.
        const invalid = await api('PUT', '/api/kb-admin/versions/2/rules/R01', {
          token: sari,
          body: { ...r01, conclusion: 'T2' },
        });
        assert.equal(invalid.status, 400);

        // Perbaikan + tambah aturan baru yang aman.
        await api('PUT', '/api/kb-admin/versions/2/rules/R01', { token: sari, body: r01 });
        const added = await api<KbVersionDetail>('POST', '/api/kb-admin/versions/2/rules', {
          token: sari,
          body: {
            type: 'TRIAGE',
            priority: 4,
            conclusion: 'T2',
            conclusionLabel: 'Perlu Konsultasi Dokter (Konstipasi dengan nyeri ulu hati)',
            explanation: 'Konstipasi yang disertai nyeri ulu hati sebaiknya diperiksa dokter.',
            premises: [
              { clauseGroup: 1, factCode: 'P04', operator: 'EQ', value: 'true' },
              { clauseGroup: 2, factCode: 'G05', operator: 'EQ', value: 'true' },
            ],
          },
        });
        assert.equal(added.status, 200, JSON.stringify(added.body));
        assert.ok(added.body.rules.some((r) => r.code === 'R21'));

        assert.equal((await api('POST', '/api/kb-admin/versions/2/validate', { token: admin })).status, 403, 'admin bukan validator klinis');
        const passed = await api('POST', '/api/kb-admin/versions/2/regression', { token: admin });
        assert.equal(passed.body.passed, true, JSON.stringify(passed.body.tcDetails?.filter((t: any) => !t.passed)));
        // Empat mata: dr. Sari mengubah draf, jadi validasi harus oleh pakar lain.
        const self = await api('POST', '/api/kb-admin/versions/2/validate', { token: sari });
        assert.equal(self.status, 409);
        assert.match(self.body.error, /empat mata/);
        const detail = await api<KbVersionDetail>('GET', '/api/kb-admin/versions/2', { token: hendra });
        assert.deepEqual(detail.body.kontributor.map((k) => k.nama), ['dr. Sari Rahmawati']);
        const validated = await api('POST', '/api/kb-admin/versions/2/validate', { token: hendra });
        assert.equal(validated.status, 200, JSON.stringify(validated.body));
        assert.equal(validated.body.status, 'VALIDATED');
        const published = await api('POST', '/api/kb-admin/versions/2/publish', { token: admin });
        assert.equal(published.status, 200, JSON.stringify(published.body));
        assert.equal(published.body.status, 'PUBLISHED');

        const v = await api('GET', '/kb/version.json');
        assert.equal(v.body.version, 2);
        assert.equal(v.body.rulesCount, 21);
        const versions = await api<Array<{ versi: number; status: string }>>('GET', '/api/kb-admin/versions', { token: admin });
        assert.equal(versions.body.find((x) => x.versi === 1)?.status, 'ARCHIVED');

        // Mesin aktif kini memakai v2 (R21 aktif) dan red flag tetap berfungsi.
        const r = await api<ScreeningResult>('POST', '/api/screening/infer', {
          body: { answers: { G12: true, G13: true, G05: true }, durationDays: 5, isVulnerable: false, hasAlarmSigns: false },
        });
        assert.equal(r.body.kbVersion, 2);
        assert.equal(r.body.triageCode, 'T2');
        assert.ok(ruleCodes(r.body).includes('R21'));
        const rf = await api<ScreeningResult>('POST', '/api/screening/infer', {
          body: { answers: { G18: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false },
        });
        assert.equal(rf.body.triageCode, 'T1');
      },
    },
    {
      name: 'Pakar mengubah gejala, edukasi, triase & ambang durasi; Android menerima versi baru setelah publikasi',
      fn: async () => {
        const admin = await login('admin@healio.id');
        const sari = await login('sari@healio.id');
        const hendra = await login('hendra@healio.id');
        const draft = await api('POST', '/api/kb-admin/versions', { token: hendra, body: { catatan: 'Revisi edukasi' } });
        assert.equal(draft.status, 200, JSON.stringify(draft.body));
        const v = draft.body.versi as number;
        const base = `/api/kb-admin/versions/${v}`;
        const before = await api<KbVersionDetail>('GET', base, { token: hendra });
        assert.equal(before.body.symptoms.length, 20);
        assert.equal(before.body.kontributor.length, 0, 'membuat draf belum dihitung sebagai mengubah');

        const g05 = before.body.symptoms.find((x) => x.code === 'G05')!;
        const p01 = before.body.diseases.find((x) => x.code === 'P01')!;
        const t2 = before.body.triageLevels.find((x) => x.code === 'T2')!;
        const t1 = before.body.triageLevels.find((x) => x.code === 'T1')!;
        const f01 = before.body.contextFacts.find((x) => x.code === 'F01')!;
        const symptomBody = (x: typeof g05) => ({
          question: x.question,
          label: x.label,
          explanation: x.explanation,
          isRedFlag: x.isRedFlag,
          painRegion: x.painRegion,
          complaintCategories: x.complaintCategories,
        });
        const diseaseBody = (x: typeof p01) => ({
          name: x.name,
          shortDescription: x.shortDescription,
          triageRange: x.triageRange,
          relatedSymptoms: x.relatedSymptoms,
          educationDo: x.educationDo,
          educationAvoid: x.educationAvoid,
          educationSeeDoctor: x.educationSeeDoctor,
        });
        const triageBody = (x: typeof t2) => ({
          name: x.name,
          timeframe: x.timeframe,
          recommendation: x.recommendation,
          reminderHours: x.reminderHours,
          dontList: x.dontList ?? [],
        });

        // Admin tidak boleh mengubah isi klinis apa pun.
        assert.equal((await api('PUT', `${base}/symptoms/G05`, { token: admin, body: symptomBody(g05) })).status, 403);
        assert.equal((await api('PUT', `${base}/diseases/P01`, { token: admin, body: diseaseBody(p01) })).status, 403);

        // Perubahan sah oleh dr. Sari.
        const ok1 = await api<KbVersionDetail>('PUT', `${base}/symptoms/G05`, {
          token: sari,
          body: { ...symptomBody(g05), label: 'Nyeri atau perih di ulu hati' },
        });
        assert.equal(ok1.status, 200, JSON.stringify(ok1.body));
        const ok2 = await api('PUT', `${base}/diseases/P01`, {
          token: sari,
          body: { ...diseaseBody(p01), educationDo: [...p01.educationDo, 'Tinggikan kepala tempat tidur 15–20 cm.'] },
        });
        assert.equal(ok2.status, 200, JSON.stringify(ok2.body));
        const ok3 = await api('PUT', `${base}/triage/T2`, { token: sari, body: { ...triageBody(t2), reminderHours: 24 } });
        assert.equal(ok3.status, 200, JSON.stringify(ok3.body));
        const chips = [
          { label: '< 3 hari', value: 1 },
          { label: '3–13 hari', value: 7 },
          { label: '14–20 hari', value: 15 },
          { label: '≥ 21 hari', value: 21 },
        ];
        const ok4 = await api('PUT', `${base}/context-facts/F01`, { token: sari, body: { label: f01.label, quickChips: chips } });
        assert.equal(ok4.status, 200, JSON.stringify(ok4.body));
        const added = await api<KbVersionDetail>('PUT', `${base}/symptoms/G21`, {
          token: sari,
          body: {
            question: 'Apakah perut Anda terasa kembung setelah minum susu?',
            label: 'Kembung setelah minum susu',
            explanation: 'Perut terasa penuh atau bergas dalam beberapa jam setelah minum susu atau makan produk susu.',
            isRedFlag: false,
            painRegion: null,
            complaintCategories: ['DIARRHEA'],
          },
        });
        assert.equal(added.status, 200, JSON.stringify(added.body));
        assert.equal(added.body.symptoms.length, 21);

        // Validasi isi: ditolak dengan pesan yang jelas.
        const bad = async (path: string, body: unknown) => (await api('PUT', `${base}${path}`, { token: sari, body })).status;
        assert.equal(await bad('/triage/T1', { ...triageBody(t1), reminderHours: 6 }), 400, 'T1 tanpa pengingat');
        assert.equal(await bad('/diseases/P01', { ...diseaseBody(p01), educationSeeDoctor: [] }), 400, 'wajib ada kapan ke dokter');
        assert.equal(await bad('/diseases/P01', { ...diseaseBody(p01), relatedSymptoms: ['G18'] }), 400, 'red flag bukan gejala penyakit');
        assert.equal(await bad('/symptoms/G05', { ...symptomBody(g05), complaintCategories: ['LAINNYA'] }), 400);
        assert.equal(await bad('/symptoms/X1', symptomBody(g05)), 400, 'format kode');
        assert.equal(
          await bad('/context-facts/F01', { label: f01.label, quickChips: [chips[1], chips[0]] }),
          400,
          'pilihan durasi harus urut naik'
        );
        assert.equal(await bad('/diseases/P09', diseaseBody(p01)), 404);

        // Gejala red flag baru otomatis hanya berkategori RED_FLAG.
        const rf = await api<KbVersionDetail>('PUT', `${base}/symptoms/G22`, {
          token: sari,
          body: {
            question: 'Apakah Anda muntah berwarna hijau pekat terus-menerus?',
            label: 'Muntah hijau terus-menerus',
            explanation: 'Muntah cairan hijau berulang dapat menandakan sumbatan usus.',
            isRedFlag: true,
            painRegion: null,
            complaintCategories: ['DIARRHEA'],
          },
        });
        assert.deepEqual(rf.body.symptoms.find((x) => x.code === 'G22')?.complaintCategories, ['RED_FLAG']);

        // Versi aktif belum berubah sebelum publikasi.
        const live = await api<KnowledgeBase>('GET', '/api/kb');
        assert.notEqual(live.body.version, v);
        assert.equal(live.body.symptoms.find((x) => x.code === 'G05')?.label, g05.label);

        // Uji regresi → validasi empat mata → publikasi.
        const reg = await api('POST', `${base}/regression`, { token: hendra });
        assert.equal(reg.body.passed, true, JSON.stringify(reg.body.tcDetails?.filter((t: any) => !t.passed)));
        assert.equal((await api('POST', `${base}/validate`, { token: sari })).status, 409, 'pengubah tidak memvalidasi');
        const val = await api('POST', `${base}/validate`, { token: hendra });
        assert.equal(val.status, 200, JSON.stringify(val.body));
        assert.equal((await api('POST', `${base}/publish`, { token: hendra })).status, 403, 'pakar tidak mempublikasikan');
        const pub = await api('POST', `${base}/publish`, { token: admin });
        assert.equal(pub.status, 200, JSON.stringify(pub.body));

        // Endpoint yang dibaca Android menyajikan isi versi baru.
        const ver = await api('GET', '/kb/version.json');
        assert.equal(ver.body.version, v);
        const kb = await api<KnowledgeBase>('GET', '/kb/knowledge_base.json');
        assert.equal(kb.body.version, v);
        assert.equal(kb.body.symptoms.find((x) => x.code === 'G05')?.label, 'Nyeri atau perih di ulu hati');
        assert.ok(kb.body.symptoms.some((x) => x.code === 'G21'));
        assert.ok(kb.body.diseases.find((x) => x.code === 'P01')?.educationDo.includes('Tinggikan kepala tempat tidur 15–20 cm.'));
        assert.equal(kb.body.triageLevels.find((x) => x.code === 'T2')?.reminderHours, 24);
        assert.deepEqual(kb.body.contextFacts?.find((x) => x.code === 'F01')?.quickChips, chips);

        // Registri kode ikut diselaraskan (dipakai riwayat skrining).
        const { db } = await fixture();
        const g = await db.query<{ label: string }>("SELECT label FROM gejala WHERE kode = 'G05'");
        assert.equal(g.rows[0].label, 'Nyeri atau perih di ulu hati');
        assert.equal((await db.query("SELECT 1 FROM gejala WHERE kode = 'G21'")).rows.length, 1);

        // Semua langkah tercatat di log audit.
        const audit = await api<Array<{ aksi: string }>>('GET', '/api/admin/audit?aksi=KB_', { token: admin });
        const actions = audit.body.map((a) => a.aksi);
        for (const a of ['KB_BUAT_DRAF', 'KB_UBAH_GEJALA', 'KB_TAMBAH_GEJALA', 'KB_UBAH_PENYAKIT', 'KB_UBAH_TRIASE', 'KB_UBAH_FAKTA_KONTEKS', 'KB_UJI_REGRESI', 'KB_VALIDASI_DOKTER', 'KB_PUBLIKASI']) {
          assert.ok(actions.includes(a), a);
        }
      },
    },
    {
      name: 'Riwayat lama tetap menampilkan hasil versi KB saat skrining (v1)',
      fn: async () => {
        const detail = await api<SessionDetail>('GET', `/api/screenings/${savedSessionId}`, { token: pasienToken });
        assert.equal(detail.body.summary.kbVersion, 1);
        assert.equal(detail.body.result.triageCode, 'T3');
      },
    },
    {
      name: 'Pasien menghapus data skrining miliknya (hak hapus UU PDP)',
      fn: async () => {
        const del = await api('DELETE', `/api/screenings/${savedSessionId}`, { token: pasienToken });
        assert.equal(del.status, 200);
        assert.equal((await api('GET', `/api/screenings/${savedSessionId}`, { token: pasienToken })).status, 404);
        const { db } = await fixture();
        const left = await db.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM berbagi_hasil WHERE sesi_id = $1', [savedSessionId]);
        assert.equal(left.rows[0].n, 0);
      },
    },
    {
      name: 'Sinkronisasi Screna Android <-> Web: /api/home, clientUuid idempotent, K3 buat/reset Pakar, open-code, notifikasi, revoke-all, hapus akun',
      fn: async () => {
        const admin = await login('admin@healio.id');

        // 1. Pasien ditolak masuk di portal web (K3)
        const patientWeb = await api('POST', '/api/auth/login', {
          body: { identitas: 'dina@healio.id', password: 'Healio123!', aplikasi: 'web' },
        });
        assert.equal(patientWeb.status, 403);

        // 2. Pendaftaran pakar publik ditolak 403 (K3)
        const pubPakar = await api('POST', '/api/pakar/auth/register', {
          body: { nama: 'dr. Gelap', email: 'gelap@screna.id', password: 'Password1!', nomorStr: '31.1.1.100.4.25.123456' },
        });
        assert.equal(pubPakar.status, 403);

        // 3. Admin membuat akun Pakar baru -> wajibGantiSandi = true
        const created = await api<{ item: { id: number; email: string }; temporaryPassword: string }>(
          'POST',
          '/api/admin/staff',
          {
            token: admin,
            body: {
              nama: 'dr. Citra Kusuma',
              email: 'citra@screna.id',
              nomorStr: '31.1.1.100.4.25.888111',
              instansi: 'RSUD Screna',
              spesialisasi: 'Penyakit Dalam',
            },
          }
        );
        assert.equal(created.status, 200, JSON.stringify(created.body));
        assert.ok(created.body.temporaryPassword.length >= 8);

        const citraLogin = await api<AuthResponse>('POST', '/api/admin/auth/login', {
          body: { identitas: 'citra@screna.id', password: created.body.temporaryPassword },
        });
        assert.equal(citraLogin.status, 200, JSON.stringify(citraLogin.body));
        assert.equal(citraLogin.body.user.wajibGantiSandi, true);

        // 4. Pakar mengganti sandi sementara -> wajibGantiSandi = false
        const changedPw = await api<{ ok: boolean; token: string; user: UserProfile }>('PATCH', '/api/users/me/password', {
          token: citraLogin.body.token,
          body: {
            passwordLama: created.body.temporaryPassword,
            passwordBaru: 'CitraBaru123!',
            konfirmasiPassword: 'CitraBaru123!',
          },
        });
        assert.equal(changedPw.status, 200, JSON.stringify(changedPw.body));
        assert.equal(changedPw.body.user.wajibGantiSandi, false);
        const citraToken = changedPw.body.token;

        // 5. Pasien menyimpan skrining dengan clientUuid (idempotent) + painLocation + lastMealTime
        const syncPatient = await registerPatient({
          nama: 'Nadia Sync',
          email: 'nadia.sync@contoh.id',
          password: 'Password123',
        });
        const nadiaToken = syncPatient.token;

        // Update riwayat alergi
        const patchProfile = await api<UserProfile>('PATCH', '/api/users/me', {
          token: nadiaToken,
          body: { riwayatAlergi: 'Alergi kacang dan susu sapi' },
        });
        assert.equal(patchProfile.status, 200);
        assert.equal(patchProfile.body.riwayatAlergi, 'Alergi kacang dan susu sapi');

        const screeningBody = {
          clientUuid: 'uuid-sync-android-001',
          complaintCategory: 'CHEST_EPIGASTRIC',
          painLocation: 'EPIGASTRIUM',
          lastMealTime: '2 jam lalu',
          answers: { G01: true, G02: true, G17: false, G18: false, G19: false, G20: false },
          durationDays: 5,
          isVulnerable: false,
          hasAlarmSigns: false,
          consent: true,
        };
        const s1 = await api<{ id: number; deduplicated?: boolean }>('POST', '/api/screenings', {
          token: nadiaToken,
          body: screeningBody,
        });
        assert.equal(s1.status, 200, JSON.stringify(s1.body));
        const s2 = await api<{ id: number; deduplicated?: boolean }>('POST', '/api/screenings', {
          token: nadiaToken,
          body: screeningBody,
        });
        assert.equal(s2.status, 200);
        assert.equal(s2.body.id, s1.body.id, 'clientUuid harus idempotent');
        const listNadia = await api<SessionSummary[]>('GET', '/api/screenings', { token: nadiaToken });
        assert.equal(listNadia.body.length, 1, 'tidak boleh ada duplikasi sesi untuk clientUuid sama');

        // 6. Pasien membagikan hasil ke dr. Citra -> Pakar membuka via kode SCR-... -> simpan catatan -> notifikasi masuk ke Android!
        const sh = await api<ShareInfo>('POST', '/api/shares', {
          token: nadiaToken,
          body: {
            sessionId: s1.body.id,
            doctorId: created.body.item.id,
            options: { jawaban: true, jejakAturan: true, konteks: true },
            durasiHari: 3,
            consent: true,
          },
        });
        assert.equal(sh.status, 200, JSON.stringify(sh.body));
        assert.match(sh.body.token, /^SCR-/);

        const openedByCode = await api<{ ok: boolean; detail: { id: number; kode: string; lokasiNyeri: string | null } }>(
          'POST',
          '/api/pakar/summaries/open-code',
          { token: citraToken, body: { kode: sh.body.token } }
        );
        assert.equal(openedByCode.status, 200, JSON.stringify(openedByCode.body));
        assert.equal(openedByCode.body.detail.kode, sh.body.token);
        assert.equal(openedByCode.body.detail.lokasiNyeri, 'EPIGASTRIUM');

        const noteRes = await api('POST', `/api/pakar/summaries/${openedByCode.body.detail.id}/note`, {
          token: citraToken,
          body: { catatan: 'Hindari berbaring 3 jam setelah makan dan pantau gejala.' },
        });
        assert.equal(noteRes.status, 200, JSON.stringify(noteRes.body));

        // 7. Cek GET /api/home & GET /api/notifications di Android pasien (field persis seperti HomeResponseDto)
        const home = await api<{
          profil: { nama: string };
          sesiTerakhir: { id: number; activeShares: number } | null;
          notifikasi: { unreadCount: number; items: Array<{ id: number; tipe: string; dibaca: boolean }> };
          versiKb: number;
        }>('GET', '/api/home', { token: nadiaToken });
        assert.equal(home.status, 200, JSON.stringify(home.body));
        assert.equal(home.body.profil.nama, 'Nadia Sync');
        assert.equal(home.body.sesiTerakhir?.id, s1.body.id);
        assert.equal(home.body.sesiTerakhir?.activeShares, 1);
        assert.ok(home.body.notifikasi.unreadCount >= 1);
        const notifId = home.body.notifikasi.items[0].id;
        assert.equal(home.body.notifikasi.items[0].tipe, 'DOCTOR_NOTE');

        const markRead = await api('PATCH', `/api/notifications/${notifId}/read`, { token: nadiaToken });
        assert.equal(markRead.status, 200);
        const notifAfter = await api<Array<{ id: number; dibaca: boolean }>>('GET', '/api/notifications', {
          token: nadiaToken,
        });
        assert.equal(notifAfter.status, 200);
        assert.equal(notifAfter.body.filter((n) => !n.dibaca).length, 0);

        // 8. Revoke all shares & hapus akun pasien
        const revAll = await api<{ ok: boolean; revokedCount: number }>('POST', '/api/shares/revoke-all', {
          token: nadiaToken,
        });
        assert.equal(revAll.status, 200);
        assert.equal(revAll.body.revokedCount, 1);

        const delAcc = await api('DELETE', '/api/users/me', {
          token: nadiaToken,
          body: { password: 'Password123' },
        });
        assert.equal(delAcc.status, 200);
        assert.equal((await api('GET', '/api/auth/me', { token: nadiaToken })).status, 401);

        // 9. Admin reset sandi dr. Citra -> token lama dicabut
        const resetRes = await api<{ temporaryPassword: string }>(
          'POST',
          `/api/admin/staff/${created.body.item.id}/reset-password`,
          { token: admin }
        );
        assert.equal(resetRes.status, 200, JSON.stringify(resetRes.body));
        assert.ok(resetRes.body.temporaryPassword.length >= 8);
        assert.equal((await api('GET', '/api/auth/me', { token: citraToken })).status, 401);
      },
    },
    {
      name: 'Sinkronisasi Wave 2: clinicalMetadata, statistik antrean Pakar, KB v2 educationGuides CRUD, disease lanjutan & cfPakar',
      fn: async () => {
        const admin = await login('admin@healio.id');
        const sari = await login('sari@healio.id');
        const hendra = await login('hendra@healio.id');
        const budi = await login('budi@healio.id');

        // 1. Pasien mengirim skrining dengan clinicalMetadata lengkap (K4/K10/K13)
        const metaPayload = {
          subjectType: 'FAMILY' as const,
          subjectLabel: 'Anak bungsu',
          subjectAge: 8,
          subjectGender: 'L' as const,
          triggers: ['E01', 'E02'],
          cfFinal: 0.85,
          suspectedCf: [{ code: 'P01', name: 'GERD', cf: 0.85 }],
          skippedAfterRedFlag: false,
        };
        const saved = await api<{ id: number }>('POST', '/api/screenings', {
          token: budi,
          body: {
            clientUuid: 'uuid-wave2-meta-001',
            complaintCategory: 'CHEST_EPIGASTRIC',
            painLocation: 'EPIGASTRIUM',
            lastMealTime: '1 jam lalu',
            answers: { G01: true, G02: true, G17: false, G18: false, G19: false, G20: false },
            durationDays: 4,
            isVulnerable: false,
            hasAlarmSigns: false,
            clinicalMetadata: metaPayload,
            consent: true,
          },
        });
        assert.equal(saved.status, 200, JSON.stringify(saved.body));

        const doctors = await api<Array<{ id: number; nama: string }>>('GET', '/api/doctors', { token: budi });
        const drSari = doctors.body.find((d) => d.nama.includes('Sari'))!;
        assert.ok(drSari);

        const share = await api<ShareInfo>('POST', '/api/shares', {
          token: budi,
          body: {
            sessionId: saved.body.id,
            doctorId: drSari.id,
            options: { jawaban: true, jejakAturan: true, konteks: true },
            durasiHari: 3,
            consent: true,
          },
        });
        assert.equal(share.status, 200, JSON.stringify(share.body));

        // 2. Antrean Pakar menampilkan stats live & detail memuat metadataKlinis + cfDugaanAkhir
        const queue = await api<{
          items: Array<{ id: number; kode: string }>;
          stats: { totalAktif: number; baruCount: number; t1BaruCount: number; ditinjauCount: number };
        }>('GET', '/api/pakar/summaries', { token: sari });
        assert.equal(queue.status, 200, JSON.stringify(queue.body));
        assert.ok(queue.body.stats.totalAktif >= 1);
        assert.ok(queue.body.stats.baruCount >= 1);
        const match = queue.body.items.find((x) => x.kode === share.body.token)!;
        assert.ok(match, 'ringkasan Wave 2 harus muncul di antrean Pakar');

        const detail = await api<{
          cfDugaanAkhir: number | null;
          metadataKlinis: {
            subjectType?: string;
            subjectLabel?: string;
            subjectAge?: number;
            triggers?: string[];
            cfFinal?: number;
          } | null;
        }>('GET', `/api/pakar/summaries/${match.id}`, { token: sari });
        assert.equal(detail.status, 200, JSON.stringify(detail.body));
        assert.equal(detail.body.cfDugaanAkhir, 0.85);
        assert.equal(detail.body.metadataKlinis?.subjectType, 'FAMILY');
        assert.equal(detail.body.metadataKlinis?.subjectLabel, 'Anak bungsu');
        assert.equal(detail.body.metadataKlinis?.subjectAge, 8);
        assert.deepEqual(detail.body.metadataKlinis?.triggers, ['E01', 'E02']);

        // 3. Pakar membuat draf KB baru: ubah cfPakar aturan DIAGNOSIS, edukasi lanjutan penyakit, dan CRUD educationGuides
        const draft = await api<{ versi: number }>('POST', '/api/kb-admin/versions', {
          token: sari,
          body: { catatan: 'Wave 2 edukasi praktis dan bobot CF pakar' },
        });
        assert.equal(draft.status, 200, JSON.stringify(draft.body));
        const v = draft.body.versi;
        const base = `/api/kb-admin/versions/${v}`;
        const kbDraft = await api<KbVersionDetail>('GET', base, { token: sari });
        assert.equal(kbDraft.status, 200);

        const diagRule = kbDraft.body.rules.find((r) => r.type === 'DIAGNOSIS')!;
        assert.ok(diagRule);
        const upRule = await api<KbVersionDetail>('PUT', `${base}/rules/${diagRule.code}`, {
          token: sari,
          body: {
            type: diagRule.type,
            priority: diagRule.priority,
            conclusion: diagRule.conclusion,
            conclusionLabel: diagRule.conclusionLabel,
            explanation: diagRule.explanation,
            cfPakar: 0.85,
            premises: diagRule.premises,
          },
        });
        assert.equal(upRule.status, 200, JSON.stringify(upRule.body));
        assert.equal(upRule.body.rules.find((r) => r.code === diagRule.code)?.cfPakar, 0.85);

        const p01 = kbDraft.body.diseases.find((d) => d.code === 'P01')!;
        const upDisease = await api<KbVersionDetail>('PUT', `${base}/diseases/P01`, {
          token: sari,
          body: {
            name: p01.name,
            shortDescription: p01.shortDescription,
            triageRange: p01.triageRange,
            relatedSymptoms: p01.relatedSymptoms,
            educationDo: p01.educationDo,
            educationAvoid: p01.educationAvoid,
            educationSeeDoctor: p01.educationSeeDoctor,
            overview: 'GERD terjadi saat asam lambung naik ke kerongkongan secara berulang.',
            causesAndTriggers: ['Makan porsi besar menjelang tidur', 'Kopi dan makanan pedas'],
            emergencySigns: ['Muntah darah atau BAB hitam pekat'],
          },
        });
        assert.equal(upDisease.status, 200, JSON.stringify(upDisease.body));

        const guideBody = {
          category: 'PRACTICAL',
          badgeLabel: 'Pencegahan GERD',
          title: 'Panduan Tidur Nyaman untuk GERD',
          shortDescription: 'Langkah praktis non-obat sebelum tidur untuk mengurangi refluks.',
          readMinutes: 3,
          sections: [
            {
              heading: 'Atur Jeda Makan',
              summary: 'Beri jeda 3 jam antara makan malam dan waktu tidur.',
              points: [
                'Hindari berbaring segera setelah makan malam.',
                'Tinggikan bagian kepala tempat tidur sekitar 15-20 cm.',
              ],
            },
          ],
          mythsVsFacts: [
            {
              myth: 'Langsung tidur setelah makan membantu pencernaan.',
              fact: 'Posisi telentang mempermudah asam lambung naik ke kerongkongan.',
            },
          ],
          references: ['ACG GERD Guideline'],
        };

        // Admin dilarang mengubah panduan edukasi
        assert.equal(
          (await api('PUT', `${base}/education-guides/EDU01`, { token: admin, body: guideBody })).status,
          403
        );

        const g1 = await api<KbVersionDetail>('PUT', `${base}/education-guides/EDU01`, {
          token: sari,
          body: guideBody,
        });
        assert.equal(g1.status, 200, JSON.stringify(g1.body));
        assert.ok(g1.body.educationGuides?.some((g) => g.code === 'EDU01'));

        const g2 = await api<KbVersionDetail>('PUT', `${base}/education-guides/EDU02`, {
          token: sari,
          body: { ...guideBody, title: 'Panduan Sementara Dihapus' },
        });
        assert.equal(g2.status, 200);
        const delG2 = await api<KbVersionDetail>('DELETE', `${base}/education-guides/EDU02`, { token: sari });
        assert.equal(delG2.status, 200);
        assert.ok(!delG2.body.educationGuides?.some((g) => g.code === 'EDU02'));

        // Uji regresi -> validasi empat mata oleh dr. Hendra -> publikasi Admin
        const reg = await api('POST', `${base}/regression`, { token: hendra });
        assert.equal(reg.body.passed, true, JSON.stringify(reg.body.tcDetails?.filter((t: any) => !t.passed)));
        assert.equal((await api('POST', `${base}/validate`, { token: hendra })).status, 200);
        assert.equal((await api('POST', `${base}/publish`, { token: admin })).status, 200);

        // 4. Endpoint Android (/kb/knowledge_base.json) menerima educationGuides, overview P01, dan cfPakar
        const liveKb = await api<KnowledgeBase>('GET', '/kb/knowledge_base.json');
        assert.equal(liveKb.status, 200);
        assert.equal(liveKb.body.version, v);
        assert.equal(liveKb.body.rules.find((r) => r.code === diagRule.code)?.cfPakar, 0.85);
        assert.equal(
          liveKb.body.diseases.find((d) => d.code === 'P01')?.overview,
          'GERD terjadi saat asam lambung naik ke kerongkongan secara berulang.'
        );
        assert.ok(liveKb.body.educationGuides?.some((g) => g.code === 'EDU01'));
        assert.ok(!liveKb.body.educationGuides?.some((g) => g.code === 'EDU02'));

        // 5. Keselamatan red flag K10/K13 (G21 kardiak, G22 obstetri, G23 anafilaksis) selalu T1 di server
        for (const [rfCode, expectedRule] of [
          ['G21', 'R02b'],
          ['G22', 'R02c'],
          ['G23', 'R02d'],
        ] as const) {
          const rfRes = await api<{ id: number; result: ScreeningResult }>('POST', '/api/screenings', {
            token: budi,
            body: {
              clientUuid: `uuid-rf-${rfCode}`,
              complaintCategory: 'CHEST_EPIGASTRIC',
              answers: { [rfCode]: true },
              durationDays: 1,
              isVulnerable: false,
              hasAlarmSigns: false,
              clinicalMetadata: { skippedAfterRedFlag: true },
              consent: true,
            },
          });
          assert.equal(rfRes.status, 200, JSON.stringify(rfRes.body));
          assert.equal(rfRes.body.result.triageCode, 'T1', `${rfCode} wajib menghasilkan T1`);
          assert.equal(rfRes.body.result.hasRedFlag, true);
          assert.ok(rfRes.body.result.firedRules.some((r) => r.code === expectedRule || r.type === 'RED_FLAG'));
          assert.ok(rfRes.body.result.triggeredRedFlagSymptoms.some((s) => s.code === rfCode));
        }
      },
    },
    {
      name: 'Studio Pertanyaan Pakar -> Cek Admin -> HP Android: preset mobile K5/K13, tambah G24 + gerbang, tolak/revisi Admin, publikasi live',
      fn: async () => {
        const admin = await login('admin@healio.id');
        const sari = await login('sari@healio.id');
        const hendra = await login('hendra@healio.id');

        const draft = await api<{ versi: number }>('POST', '/api/kb-admin/versions', {
          token: sari,
          body: { catatan: 'Studio Pertanyaan K5/K13 + tambah G24' },
        });
        assert.equal(draft.status, 200, JSON.stringify(draft.body));
        const v = draft.body.versi;
        const base = `/api/kb-admin/versions/${v}`;

        // 1. Sinkronkan preset Mobile K5/K13 (G01-G23, R02b-R02d, 4 jalur adaptif, bobot CF)
        const synced = await api<KbVersionDetail>('POST', `${base}/sync-mobile-preset`, { token: sari });
        assert.equal(synced.status, 200, JSON.stringify(synced.body));
        assert.ok(synced.body.symptoms.some((s) => s.code === 'G21'));
        assert.ok(synced.body.symptoms.some((s) => s.code === 'G22' && s.femaleReproductiveOnly === true));
        assert.ok(synced.body.symptoms.some((s) => s.code === 'G23'));
        assert.equal(synced.body.symptoms.find((s) => s.code === 'G01')?.answerType, 'FREQUENCY');
        assert.equal(synced.body.symptoms.find((s) => s.code === 'G13')?.answerType, 'BRISTOL');
        assert.equal(synced.body.pathways?.length, 4);
        assert.equal(synced.body.rules.find((r) => r.code === 'R03')?.cfPakar, 0.85);
        assert.ok(synced.body.kontributor.some((k) => k.nama.includes('Sari') && Boolean(k.spesialisasi)));

        // 2. Pengaman metode: Red Flag tidak boleh FREQUENCY; Red Flag tidak boleh masuk jalur; gerbang tidak boleh ke langkah sesudahnya
        const badRfType = await api('PUT', `${base}/symptoms/G25`, {
          token: sari,
          body: {
            question: 'Tanda bahaya uji?',
            label: 'Tanda bahaya uji',
            explanation: 'Penjelasan tanda bahaya uji.',
            isRedFlag: true,
            painRegion: null,
            complaintCategories: ['RED_FLAG'],
            answerType: 'FREQUENCY',
          },
        });
        assert.equal(badRfType.status, 400);

        const badPwRedFlag = await api('PUT', `${base}/pathways/CHEST_EPIGASTRIC`, {
          token: sari,
          body: {
            steps: [{ symptomCode: 'G17', showIf: null, isCrossSafety: false }],
          },
        });
        assert.equal(badPwRedFlag.status, 400);

        const badPwGate = await api('PUT', `${base}/pathways/CHEST_EPIGASTRIC`, {
          token: sari,
          body: {
            steps: [
              { symptomCode: 'G01', showIf: { symptomCode: 'G05', minCf: 0.2 }, isCrossSafety: false },
              { symptomCode: 'G05', showIf: null, isCrossSafety: false },
            ],
          },
        });
        assert.equal(badPwGate.status, 400);

        // 3. Pakar menambahkan pertanyaan baru G24 (INTENSITY_3 + opsi CF_user + pertanyaan khusus jalur)
        const addG24 = await api<KbVersionDetail>('PUT', `${base}/symptoms/G24`, {
          token: sari,
          body: {
            question: 'Apakah keluhan perut memburuk segera setelah minum kopi atau makanan berlemak?',
            label: 'Keluhan memberat setelah kopi/lemak',
            explanation: 'Membantu menilai sensitivitas pemicu asam lambung dan dispepsia.',
            isRedFlag: false,
            painRegion: 'epigastric',
            complaintCategories: ['CHEST_EPIGASTRIC'],
            answerType: 'INTENSITY_3',
            options: [
              { id: 'g24_0', label: 'Tidak', cfUser: 0.0 },
              { id: 'g24_1', label: 'Kadang / ringan', cfUser: 0.6 },
              { id: 'g24_2', label: 'Selalu / berat', cfUser: 1.0 },
            ],
            questionsByPathway: {
              CHEST_EPIGASTRIC: 'Apakah rasa panas dada atau perih ulu hati langsung kambuh setelah kopi/gorengan?',
            },
          },
        });
        assert.equal(addG24.status, 200, JSON.stringify(addG24.body));

        const chestPw = addG24.body.pathways!.find((p) => p.code === 'CHEST_EPIGASTRIC')!;
        const upPw = await api<KbVersionDetail>('PUT', `${base}/pathways/CHEST_EPIGASTRIC`, {
          token: sari,
          body: {
            ...chestPw,
            steps: [
              ...(chestPw.steps ?? []),
              { symptomCode: 'G24', showIf: { symptomCode: 'G05', minCf: 0.2 }, isCrossSafety: false },
            ],
          },
        });
        assert.equal(upPw.status, 200, JSON.stringify(upPw.body));

        // 4. Uji regresi -> validasi empat mata oleh dr. Hendra -> Admin uji fitur Minta Revisi -> kembali ke DRAFT
        const reg1 = await api('POST', `${base}/regression`, { token: sari });
        assert.equal(reg1.body.passed, true, JSON.stringify(reg1.body.tcDetails?.filter((t: any) => !t.passed)));
        assert.equal((await api('POST', `${base}/validate`, { token: sari })).status, 409);
        assert.equal((await api('POST', `${base}/validate`, { token: hendra })).status, 200);

        const rejected = await api<{ status: string; catatanRevisiAdmin: string }>('POST', `${base}/reject`, {
          token: admin,
          body: { alasan: 'Mohon singkat kalimat pertanyaan G24 agar lebih ringkas di layar HP.' },
        });
        assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
        assert.equal(rejected.body.status, 'DRAFT');
        assert.match(rejected.body.catatanRevisiAdmin, /G24/);

        // 5. Pakar perbaiki G24 -> uji regresi -> validasi empat mata ulang -> Admin publikasikan -> Android langsung terima!
        const fixG24 = await api('PUT', `${base}/symptoms/G24`, {
          token: sari,
          body: {
            question: 'Apakah keluhan cepat kambuh setelah minum kopi atau makan berlemak?',
            label: 'Kambuh setelah kopi/lemak',
            explanation: 'Membantu menilai pemicu asam lambung.',
            isRedFlag: false,
            painRegion: 'epigastric',
            complaintCategories: ['CHEST_EPIGASTRIC'],
            answerType: 'INTENSITY_3',
            options: [
              { id: 'g24_0', label: 'Tidak', cfUser: 0.0 },
              { id: 'g24_1', label: 'Ringan', cfUser: 0.6 },
              { id: 'g24_2', label: 'Berat', cfUser: 1.0 },
            ],
            questionsByPathway: {
              CHEST_EPIGASTRIC: 'Apakah ulu hati langsung perih setelah kopi atau gorengan?',
            },
          },
        });
        assert.equal(fixG24.status, 200);

        const reg2 = await api('POST', `${base}/regression`, { token: hendra });
        assert.equal(reg2.body.passed, true);
        assert.equal((await api('POST', `${base}/validate`, { token: hendra })).status, 200);
        assert.equal((await api('POST', `${base}/publish`, { token: admin })).status, 200);

        const liveKb = await api<KnowledgeBase>('GET', '/kb/knowledge_base.json');
        assert.equal(liveKb.status, 200);
        assert.equal(liveKb.body.version, v);
        const liveG24 = liveKb.body.symptoms.find((s) => s.code === 'G24');
        assert.ok(liveG24, 'G24 wajib tersedia di /kb/knowledge_base.json untuk Android');
        assert.equal(liveG24?.answerType, 'INTENSITY_3');
        assert.equal(liveG24?.options?.length, 3);
        assert.equal(
          liveG24?.questionsByPathway?.CHEST_EPIGASTRIC,
          'Apakah ulu hati langsung perih setelah kopi atau gorengan?'
        );
        const liveChest = liveKb.body.pathways?.find((p) => p.code === 'CHEST_EPIGASTRIC');
        assert.ok(liveChest?.steps?.some((st) => st.symptomCode === 'G24' && st.showIf?.symptomCode === 'G05'));
      },
    },
    {
      name: 'Playground Pakar: gerbang lokasi nyeri (painLocations + whenNegative) dan riskItemCodes tersimpan ke live KB',
      fn: async () => {
        const admin = await login('admin@healio.id');
        const sari = await login('sari@healio.id');
        const hendra = await login('hendra@healio.id');

        const draft = await api<{ versi: number }>('POST', '/api/kb-admin/versions', {
          token: sari,
          body: { catatan: 'Uji gerbang lokasi nyeri Nyeri Perut' },
        });
        assert.equal(draft.status, 200, JSON.stringify(draft.body));
        const v = draft.body.versi;
        const base = `/api/kb-admin/versions/${v}`;
        await api('POST', `${base}/sync-mobile-preset`, { token: sari });

        const upAbdomen = await api<KbVersionDetail>('PUT', `${base}/pathways/ABDOMINAL_PAIN`, {
          token: sari,
          body: {
            label: 'Nyeri Perut',
            redFlagPriorityOrder: ['G20', 'G22', 'G17', 'G18', 'G19', 'G21', 'G23'],
            durationChips: [
              { label: '< 24 jam', value: 0 },
              { label: '1-2 hari', value: 2 },
              { label: '>= 3 hari', value: 3 },
            ],
            riskItemCodes: ['F03_ABDOMEN', 'F04_NSAID'],
            steps: [
              { symptomCode: 'G16', showIf: null, isCrossSafety: false },
              {
                symptomCode: 'G15',
                showIf: { symptomCode: 'G16', minCf: 0.2, painLocations: ['RLQ', 'UMBILICAL'] },
                isCrossSafety: false,
              },
              { symptomCode: 'G11', showIf: null, isCrossSafety: false },
              {
                symptomCode: 'G05',
                showIf: { symptomCode: 'G16', minCf: 0.2, whenNegative: true, painLocations: ['EPIGASTRIC'] },
                isCrossSafety: false,
              },
            ],
          },
        });
        assert.equal(upAbdomen.status, 200, JSON.stringify(upAbdomen.body));
        const savedG05 = upAbdomen.body.pathways
          ?.find((p) => p.code === 'ABDOMINAL_PAIN')
          ?.steps?.find((st) => st.symptomCode === 'G05');
        assert.equal(savedG05?.showIf?.whenNegative, true);
        assert.deepEqual(savedG05?.showIf?.painLocations, ['EPIGASTRIC']);

        // Validasi penolakan lokasi nyeri tidak valid
        const badLoc = await api('PUT', `${base}/pathways/ABDOMINAL_PAIN`, {
          token: sari,
          body: {
            steps: [{ symptomCode: 'G16', showIf: { painLocations: ['UNKNOWN_ZONE'] }, isCrossSafety: false }],
          },
        });
        assert.equal(badLoc.status, 400);

        const reg = await api('POST', `${base}/regression`, { token: hendra });
        assert.equal(reg.body.passed, true);
        assert.equal((await api('POST', `${base}/validate`, { token: hendra })).status, 200);
        assert.equal((await api('POST', `${base}/publish`, { token: admin })).status, 200);

        const liveKb = await api<KnowledgeBase>('GET', '/kb/knowledge_base.json');
        const liveAbd = liveKb.body.pathways?.find((p) => p.code === 'ABDOMINAL_PAIN');
        assert.deepEqual(liveAbd?.riskItemCodes, ['F03_ABDOMEN', 'F04_NSAID']);
        assert.deepEqual(
          liveAbd?.steps?.find((st) => st.symptomCode === 'G05')?.showIf?.painLocations,
          ['EPIGASTRIC']
        );
        assert.equal(
          liveAbd?.steps?.find((st) => st.symptomCode === 'G05')?.showIf?.whenNegative,
          true
        );
      },
    },
    {
      name: 'Dashboard Klinis Dokter: GET /api/pakar/overview, kontrol peran, bebas kode teknis, dan filter triase antrean',
      fn: async () => {
        const admin = await login('admin@healio.id');
        const budi = await login('budi@healio.id');
        const sari = await login('sari@healio.id');

        // 1. Pasien dan admin tidak boleh mengakses Dashboard Klinis Dokter
        assert.equal((await api('GET', '/api/pakar/overview', { token: budi })).status, 403);
        assert.equal((await api('GET', '/api/pakar/overview', { token: admin })).status, 403);
        assert.equal((await api('GET', '/api/pakar/overview')).status, 401);

        // 2. Dokter terverifikasi mendapat ringkasan lengkap
        const ov = await api<{
          antrean: {
            totalAktif: number;
            belumDitinjau: number;
            tingkatPenyelesaianPersen: number;
            prioritasTeratas: Array<{
              keluhanUtama: string;
              dugaanUtama: string;
              labelPenanganan: string;
            }>;
          };
          populasi: {
            totalSkrining: number;
            trenHarian: Array<{ tanggal: string; total: number }>;
            distribusiPenanganan: {
              darurat: { jumlah: number; persen: number };
              konsultasi: { jumlah: number; persen: number };
              mandiri: { jumlah: number; persen: number };
            };
            distribusiKeluhan: Array<{ label: string; jumlah: number; persen: number }>;
            distribusiDugaan: Array<{ nama: string; jumlah: number; persen: number }>;
            lokasiNyeriTersering: Array<{ label: string; jumlah: number; persen: number }>;
            aturanTersering: Array<{ label: string; jenisLabel: string; jumlah: number; persen: number }>;
          };
          tataKelola: {
            versiAktif: number;
            jumlahPertanyaan: number;
            jumlahTandaBahaya: number;
            jumlahAturan: number;
            jumlahJalurAktif: number;
            riwayatVersi: Array<{ versi: number; status: string }>;
          };
          kontribusiSaya: {
            jumlahVersiDisusun: number;
            jumlahValidasiSelesai: number;
            totalAktivitas: number;
          };
          aktivitasTerbaru: Array<{ id: number; aksi: string }>;
        }>('GET', '/api/pakar/overview', { token: sari });
        assert.equal(ov.status, 200, JSON.stringify(ov.body));
        assert.equal(ov.body.populasi.trenHarian.length, 7);
        assert.ok(Array.isArray(ov.body.populasi.aturanTersering));
        assert.ok(ov.body.tataKelola.versiAktif >= 1);
        assert.ok(ov.body.tataKelola.jumlahPertanyaan >= 1);
        assert.ok(ov.body.tataKelola.jumlahAturan >= 1);
        assert.ok(ov.body.tataKelola.jumlahJalurAktif >= 4);
        assert.ok(ov.body.tataKelola.riwayatVersi.length >= 1);
        assert.equal(typeof ov.body.kontribusiSaya.jumlahVersiDisusun, 'number');
        assert.equal(typeof ov.body.kontribusiSaya.totalAktivitas, 'number');

        // 2b. Profil dokter: boleh ubah spesialisasi & instansi, STR & status verifikasi tetap utuh
        const meBefore = await api<UserProfile>('GET', '/api/auth/me', { token: sari });
        assert.equal(meBefore.status, 200);
        const origSpec = meBefore.body.spesialisasi ?? 'Dokter Umum';
        const origInst = meBefore.body.instansi ?? 'Puskesmas / Klinik';
        const patched = await api<UserProfile>('PATCH', '/api/users/me', {
          token: sari,
          body: {
            spesialisasi: 'Spesialis Penyakit Dalam',
            instansi: 'RS Pendidikan Screna',
          },
        });
        assert.equal(patched.status, 200, JSON.stringify(patched.body));
        assert.equal(patched.body.spesialisasi, 'Spesialis Penyakit Dalam');
        assert.equal(patched.body.instansi, 'RS Pendidikan Screna');
        assert.equal(patched.body.nomorStr, meBefore.body.nomorStr);
        assert.equal(patched.body.statusVerifikasi, 'VERIFIED');
        // Kembalikan nilai awal agar tidak memengaruhi ekspektasi tes lain
        await api('PATCH', '/api/users/me', {
          token: sari,
          body: { spesialisasi: origSpec, instansi: origInst },
        });

        // 3. Pastikan label yang dikirim untuk UI bebas kode dokumen (P01)/(G17)/(T1)
        const leakedCodeRe = /\((P|G|R|F|E)\d+[a-z]?\)|\bT[123]\b/i;
        for (const item of ov.body.antrean.prioritasTeratas) {
          assert.equal(leakedCodeRe.test(item.dugaanUtama), false, `Kode bocor di dugaanUtama: ${item.dugaanUtama}`);
          assert.equal(leakedCodeRe.test(item.labelPenanganan), false, `Kode bocor di labelPenanganan: ${item.labelPenanganan}`);
          assert.equal(leakedCodeRe.test(item.keluhanUtama), false, `Kode bocor di keluhanUtama: ${item.keluhanUtama}`);
        }
        for (const row of ov.body.populasi.distribusiDugaan) {
          assert.equal(leakedCodeRe.test(row.nama), false, `Kode bocor di distribusiDugaan: ${row.nama}`);
        }

        // 4. Filter triage di /api/pakar/summaries & pastikan dugaanUtama bersih dari kode
        const listAll = await api<{
          items: Array<{ kodeTriase: string; dugaanUtama: string }>;
          stats: {
            totalAktif: number;
            baruCount: number;
            t1BaruCount: number;
            t2BaruCount?: number;
            t3BaruCount?: number;
            ditinjauCount: number;
          };
        }>('GET', '/api/pakar/summaries', { token: sari });
        assert.equal(listAll.status, 200);
        assert.equal(typeof listAll.body.stats.t2BaruCount, 'number');
        assert.equal(typeof listAll.body.stats.t3BaruCount, 'number');
        for (const item of listAll.body.items) {
          assert.equal(leakedCodeRe.test(item.dugaanUtama), false, `Kode bocor di summaries: ${item.dugaanUtama}`);
        }

        const listT1 = await api<{ items: Array<{ kodeTriase: string }> }>(
          'GET',
          '/api/pakar/summaries?triage=T1',
          { token: sari }
        );
        assert.equal(listT1.status, 200);
        for (const item of listT1.body.items) {
          assert.equal(item.kodeTriase, 'T1');
        }
      },
    },
    {
      name: 'Paritas Edukasi Web <-> Android: sync-mobile-preset mengisi 5 penyakit mendalam & 15 panduan, edit multi-bagian tersinkron ke live KB',
      fn: async () => {
        const admin = await login('admin@healio.id');
        const sari = await login('sari@healio.id');
        const hendra = await login('hendra@healio.id');

        const draft = await api<{ versi: number }>('POST', '/api/kb-admin/versions', {
          token: sari,
          body: { catatan: 'Uji paritas 5 penyakit dan 15 panduan edukasi Android' },
        });
        assert.equal(draft.status, 200, JSON.stringify(draft.body));
        const v = draft.body.versi;
        const base = `/api/kb-admin/versions/${v}`;

        const synced = await api<KbVersionDetail>('POST', `${base}/sync-mobile-preset`, { token: sari });
        assert.equal(synced.status, 200, JSON.stringify(synced.body));
        const syncedCount = synced.body.educationGuides.length;
        assert.ok(syncedCount >= 15, `minimal harus ada 15 panduan edukasi dari Android, dapat ${syncedCount}`);
        assert.ok(synced.body.educationGuides.some((g) => g.code === 'GUIDE_RED_FLAGS'));
        assert.ok(synced.body.educationGuides.some((g) => g.code === 'GUIDE_HAND_HYGIENE'));

        for (const code of ['P01', 'P02', 'P03', 'P04', 'P05']) {
          const d = synced.body.diseases.find((x) => x.code === code);
          assert.ok(d?.overview && d.overview.length > 50, `${code} wajib punya overview`);
          assert.ok(d?.typicalSymptoms && d.typicalSymptoms.length >= 3, `${code} wajib punya gejala khas`);
          assert.ok(d?.mythsVsFacts && d.mythsVsFacts.length >= 1, `${code} wajib punya mitos vs fakta`);
        }

        // Edit panduan multi-bagian GUIDE_RED_FLAGS
        const guideOrig = synced.body.educationGuides.find((g) => g.code === 'GUIDE_RED_FLAGS')!;
        const updatedGuideTitle = 'Mengenal 7 Tanda Bahaya Pencernaan (Terverifikasi Dokter)';
        const upGuide = await api<KbVersionDetail>('PUT', `${base}/education-guides/GUIDE_RED_FLAGS`, {
          token: sari,
          body: {
            category: guideOrig.category,
            badgeLabel: guideOrig.badgeLabel,
            title: updatedGuideTitle,
            shortDescription: guideOrig.shortDescription,
            overview: guideOrig.overview ?? guideOrig.shortDescription,
            readMinutes: guideOrig.readMinutes,
            sections: guideOrig.sections,
            mythsVsFacts: guideOrig.mythsVsFacts,
            references: guideOrig.references,
          },
        });
        assert.equal(upGuide.status, 200, JSON.stringify(upGuide.body));
        assert.equal(upGuide.body.educationGuides.length, syncedCount);
        assert.equal(
          upGuide.body.educationGuides.find((g) => g.code === 'GUIDE_RED_FLAGS')?.sections.length,
          guideOrig.sections.length
        );

        const reg = await api('POST', `${base}/regression`, { token: hendra });
        assert.equal(reg.body.passed, true);
        assert.equal((await api('POST', `${base}/validate`, { token: hendra })).status, 200);
        assert.equal((await api('POST', `${base}/publish`, { token: admin })).status, 200);

        const liveKb = await api<KnowledgeBase>('GET', '/kb/knowledge_base.json');
        assert.equal(liveKb.body.educationGuides?.length, syncedCount);
        assert.equal(
          liveKb.body.educationGuides?.find((g) => g.code === 'GUIDE_RED_FLAGS')?.title,
          updatedGuideTitle
        );
      },
    },
    {
      name: 'Admin Command Center: overview analitik lengkap, filter staf + kontribusi dokter, dan kelola akun pasien (privasi UU PDP)',
      fn: async () => {
        const admin = await login('admin@healio.id');
        const sari = await login('sari@healio.id');

        // Dokter tidak boleh mengakses endpoint Admin
        assert.equal((await api('GET', '/api/admin/overview', { token: sari })).status, 403);
        assert.equal((await api('GET', '/api/admin/patients', { token: sari })).status, 403);

        // Overview lengkap & backward compatible
        const ov = await api('GET', '/api/admin/overview', { token: admin });
        assert.equal(ov.status, 200, JSON.stringify(ov.body));
        assert.ok(ov.body.users && ov.body.screenings && ov.body.triage && ov.body.kb);
        assert.ok(ov.body.penggunaDetail);
        assert.equal(Array.isArray(ov.body.penggunaDetail.demografiUsia), true);
        assert.ok(ov.body.skriningDetail);
        assert.equal(ov.body.skriningDetail.trenHarian14Hari.length, 14);
        assert.equal(Array.isArray(ov.body.skriningDetail.distribusiKeluhan), true);
        assert.equal(Array.isArray(ov.body.skriningDetail.distribusiVersiAplikasi), true);
        assert.ok(ov.body.tataKelola);
        assert.ok(ov.body.tataKelola.jumlahPanduanEdukasi >= 15);
        assert.equal(Array.isArray(ov.body.performaPakar), true);
        assert.ok(ov.body.performaPakar.length >= 1);
        assert.ok(ov.body.kesehatanPlatform);
        assert.equal(Array.isArray(ov.body.rekomendasiPembaruan), true);
        assert.ok(ov.body.rekomendasiPembaruan.length >= 1);
        assert.ok(ov.body.kontribusiAdmin);
        assert.equal(Array.isArray(ov.body.aktivitasTerbaru), true);

        // Staff filter status + kontribusi
        const staffAktif = await api('GET', '/api/admin/staff?peran=dokter&status=aktif', { token: admin });
        assert.equal(staffAktif.status, 200);
        assert.ok(staffAktif.body.items.length >= 1);
        assert.equal(typeof staffAktif.body.items[0].versiDisusun, 'number');
        assert.equal(typeof staffAktif.body.items[0].validasiSelesai, 'number');
        assert.equal(typeof staffAktif.body.items[0].wajibGantiSandi, 'boolean');

        // Daftar pasien hanya metadata non-medis
        const patients = await api('GET', '/api/admin/patients?sort=skrining_desc', { token: admin });
        assert.equal(patients.status, 200, JSON.stringify(patients.body));
        assert.ok(patients.body.items.length >= 1);
        assert.ok(patients.body.ringkasan.totalPasien >= 1);
        const firstP = patients.body.items[0];
        assert.equal(firstP.answers, undefined);
        assert.equal(firstP.triageCode, undefined);
        assert.equal(firstP.suspectedDiseases, undefined);
        assert.equal(firstP.dugaanUtama, undefined);

        // Penonaktifan pasien wajib alasan, mencabut sesi aktif, lalu dapat diaktifkan kembali
        const budiToken = await login('budi@healio.id');
        const budi = patients.body.items.find((x: any) => x.email === 'budi@healio.id');
        assert.ok(budi, 'akun budi harus ada di daftar pasien');
        assert.equal(
          (await api('POST', `/api/admin/patients/${budi.id}/status`, { token: admin, body: { aktif: false } })).status,
          400
        );
        const off = await api('POST', `/api/admin/patients/${budi.id}/status`, {
          token: admin,
          body: { aktif: false, alasan: 'Uji penonaktifan akun pasien' },
        });
        assert.equal(off.status, 200);
        assert.equal((await api('GET', '/api/auth/me', { token: budiToken })).status, 401);
        const on = await api('POST', `/api/admin/patients/${budi.id}/status`, {
          token: admin,
          body: { aktif: true },
        });
        assert.equal(on.status, 200);
        assert.equal((await api('POST', '/api/auth/login', { body: { email: 'budi@healio.id', password: 'Healio123!' } })).status, 200);

        // Admin dapat memperbarui data profil dokter (PATCH /api/admin/staff/:userId), non-admin ditolak
        const sariId = staffAktif.body.items.find((x: any) => x.email === 'sari@healio.id').id;
        assert.equal(
          (await api('PATCH', `/api/admin/staff/${sariId}`, { token: sari, body: { instansi: 'RS Ilegal' } })).status,
          403
        );
        const editedDoc = await api('PATCH', `/api/admin/staff/${sariId}`, {
          token: admin,
          body: { spesialisasi: 'Dokter Umum & Edukator', instansi: 'Puskesmas Sukamaju Pusat' },
        });
        assert.equal(editedDoc.status, 200, JSON.stringify(editedDoc.body));
        assert.equal(editedDoc.body.item.spesialisasi, 'Dokter Umum & Edukator');
        assert.equal(editedDoc.body.item.instansi, 'Puskesmas Sukamaju Pusat');

        // Audit logs versi UI wajib manusiawi dan bebas kode mentah
        const auditUi = await api('GET', '/api/admin/audit-logs?pageSize=50', { token: admin });
        assert.equal(auditUi.status, 200);
        for (const row of auditUi.body.items) {
          assert.ok(!/^KB_[A-Z_]+$/.test(row.aksi), `aksi audit masih berupa kode mentah: ${row.aksi}`);
          assert.ok(!/K5\/K13|G01-G23|PRD Healio/.test(row.detail ?? ''), `detail audit masih memuat kode dokumen: ${row.detail}`);
        }
      },
    },
    {
      name: 'Syarat klinis baru dari Dokter -> validasi rekan dokter -> persetujuan Admin -> aktif di aplikasi',
      fn: async () => {
        const admin = await login('admin@healio.id');
        const sari = await login('sari@healio.id');
        const hendra = await login('hendra@healio.id');

        const draft = await api<{ versi: number }>('POST', '/api/kb-admin/versions', {
          token: sari,
          body: { catatan: 'Uji tambah syarat klinis baru dari dokter' },
        });
        assert.equal(draft.status, 200, JSON.stringify(draft.body));
        const v = draft.body.versi;
        const base = `/api/kb-admin/versions/${v}`;

        // Admin tidak boleh menambah syarat klinis langsung (403)
        const adminForbidden = await api('POST', `${base}/context-facts`, {
          token: admin,
          body: { label: 'Riwayat operasi perut baru-baru ini' },
        });
        assert.equal(adminForbidden.status, 403);

        // Dokter menambahkan syarat konteks baru
        const created = await api<KbVersionDetail>('POST', `${base}/context-facts`, {
          token: sari,
          body: {
            label: 'Riwayat operasi perut dalam 1 bulan terakhir',
            description: 'Meningkatkan kewaspadaan evaluasi nyeri perut pascaoperasi.',
          },
        });
        assert.equal(created.status, 200, JSON.stringify(created.body));
        const newFact = created.body.contextFacts.find(
          (f) => f.label === 'Riwayat operasi perut dalam 1 bulan terakhir'
        );
        assert.ok(newFact, 'Syarat klinis baru harus tersimpan di contextFacts');
        assert.match(newFact.code, /^F\d{2,}$/);

        // Duplikat nama syarat ditolak (409)
        const dup = await api('POST', `${base}/context-facts`, {
          token: sari,
          body: { label: 'riwayat operasi perut dalam 1 bulan terakhir' },
        });
        assert.equal(dup.status, 409);

        // Syarat baru dapat dipakai di aturan baru
        const ruleRes = await api<KbVersionDetail>('POST', `${base}/rules`, {
          token: sari,
          body: {
            type: 'TRIAGE',
            priority: 4,
            conclusion: 'T2',
            conclusionLabel: 'Konsultasi Dokter (pascaoperasi)',
            explanation: 'Keluhan perut dengan riwayat operasi baru-baru ini perlu diperiksa dokter.',
            premises: [{ clauseGroup: 1, factCode: newFact.code, operator: 'EQ', value: 'true' }],
          },
        });
        assert.equal(ruleRes.status, 200, JSON.stringify(ruleRes.body));
        assert.equal(ruleRes.body.meta.status, 'DRAFT');

        // Admin belum dapat menerbitkan sebelum uji keamanan dan validasi rekan dokter (409)
        const earlyPub = await api('POST', `${base}/publish`, { token: admin });
        assert.equal(earlyPub.status, 409);

        // Uji keamanan lulus -> rekan dokter (Hendra) memvalidasi -> Admin menerbitkan
        const reg = await api<{ passed: boolean }>('POST', `${base}/regression`, { token: hendra });
        assert.equal(reg.status, 200);
        assert.equal(reg.body.passed, true);

        const validated = await api('POST', `${base}/validate`, { token: hendra });
        assert.equal(validated.status, 200, JSON.stringify(validated.body));

        const published = await api('POST', `${base}/publish`, { token: admin });
        assert.equal(published.status, 200, JSON.stringify(published.body));

        const live = await api<KnowledgeBase>('GET', '/api/kb');
        assert.equal(live.status, 200);
        assert.ok(live.body.contextFacts?.some((f) => f.code === newFact.code));
        assert.ok(live.body.rules.some((r) => r.premises.some((p) => p.factCode === newFact.code)));
      },
    },
    {
      name: 'Endpoint API tak dikenal → 404 JSON; rute SPA → HTML',
      fn: async () => {
        const r = await api('GET', '/api/tidak-ada');
        assert.equal(r.status, 404);
        assert.equal(r.body.error, 'Endpoint tidak ditemukan.');
        const page = await api<string>('GET', '/riwayat');
        assert.equal(page.status, 200);
        assert.match(String(page.body), /<html/i);
      },
    },
  ],
};

const ans = (cfUser: number, label = ''): HybridSymptomAnswer => ({
  cfUser,
  asBoolean: cfUser >= CF_THRESHOLD,
  rawLabel: label,
});

const hybridParitySuite: Suite = {
  name: 'Paritas Mesin Hybrid & Certainty Factor (Kotlin <-> TypeScript)',
  tests: [
    {
      name: 'Rumus Certainty Factor: AND=min, OR=max, ambang 0.2, CF combine berurutan',
      fn: () => {
        assert.equal(combineAnd([0.8, 0.4, 0.9]), 0.4);
        assert.equal(combineAnd([]), 0);
        assert.equal(combineOr([0.3, 0.7, 0.5]), 0.7);
        assert.equal(combineOr([]), 0);
        assert.equal(ruleCf(0.19, 0.9), 0);
        assert.ok(Math.abs(ruleCf(0.2, 0.8) - 0.16) < 1e-9);
        assert.ok(Math.abs(combineSequential(0.85, 0.75) - 0.9625) < 1e-9);
        assert.equal(cfToPercent(0.9625), 96);
      },
    },
    {
      name: 'Sensitivitas red flag G17-G23 = 100% dan selalu menghasilkan T1 tanpa CF',
      fn: () => {
        const evaluator = new HybridScreeningEvaluator(KB_JSON);
        for (const rfCode of ['G17', 'G18', 'G19', 'G20', 'G21', 'G22', 'G23']) {
          const res = evaluator.evaluate({
            answers: { [rfCode]: ans(1.0) },
            durationDays: 1,
            isVulnerable: false,
            hasAlarmSigns: false,
          });
          assert.equal(res.baseResult.triageCode, 'T1', `${rfCode} wajib menghasilkan T1`);
          assert.equal(res.baseResult.hasRedFlag, true);
          assert.ok(res.baseResult.triggeredRedFlagSymptoms.some((s) => s.code === rfCode));
        }
      },
    },
    {
      name: 'K6 tanpa berhenti dini: red flag G19 tetap menghitung dugaan P03 (96%)',
      fn: () => {
        const evaluator = new HybridScreeningEvaluator(KB_JSON);
        const res = evaluator.evaluate({
          answers: {
            G19: ans(1.0),
            G09: ans(1.0),
            G10: ans(1.0),
            G06: ans(1.0),
          },
          durationDays: 1,
          isVulnerable: false,
          hasAlarmSigns: false,
        });
        assert.equal(res.baseResult.triageCode, 'T1');
        assert.equal(res.baseResult.hasRedFlag, true);
        const p03 = res.suspectedWithCf.find((s) => s.code === 'P03');
        assert.ok(p03, 'P03 wajib tetap terhitung walau ada red flag');
        assert.equal(p03.cfPercent, 96);
      },
    },
    {
      name: 'Faktor obat F04 menaikkan dugaan maag/GERD ke T2 (TC18)',
      fn: () => {
        const evaluator = new HybridScreeningEvaluator(KB_JSON);
        const res = evaluator.evaluate({
          answers: {
            G05: ans(1.0),
            G06: ans(1.0),
          },
          durationDays: 2,
          isVulnerable: false,
          hasAlarmSigns: false,
          hasDrugRiskFactor: true,
        });
        assert.equal(res.baseResult.triageCode, 'T2');
        assert.ok(res.ruleTraces.some((t) => t.code === 'R14' && t.matchedFacts.includes('F04')));
      },
    },
    {
      name: 'Skor CF sedang (TC19 & TC23 = 51%) dan konflik P05 diurutkan pertama (TC13)',
      fn: () => {
        const evaluator = new HybridScreeningEvaluator(KB_JSON);
        const r19 = evaluator.evaluate({
          answers: {
            G01: ans(0.6),
            G02: ans(0.8),
          },
          durationDays: 2,
          isVulnerable: false,
          hasAlarmSigns: false,
        });
        const p01 = r19.suspectedWithCf.find((s) => s.code === 'P01');
        assert.ok(p01);
        assert.equal(p01.cfPercent, 51);

        const r13 = evaluator.evaluate({
          answers: {
            G16: ans(1.0),
            G11: ans(1.0),
            G09: ans(1.0),
            G10: ans(1.0),
          },
          durationDays: 1,
          isVulnerable: false,
          hasAlarmSigns: false,
        });
        assert.equal(r13.baseResult.triageCode, 'T1');
        assert.equal(r13.suspectedWithCf[0]?.code, 'P05');
        assert.ok(r13.suspectedWithCf.some((s) => s.code === 'P03'));
      },
    },
    {
      name: 'Default R20 berbasis usia: usia 25 -> T3, usia 65 -> T2 (TC12/TC21)',
      fn: () => {
        const evaluator = new HybridScreeningEvaluator(KB_JSON);
        const young = evaluator.evaluate({
          answers: { G06: ans(0.4) },
          durationDays: 1,
          isVulnerable: false,
          hasAlarmSigns: false,
          subjectAge: 25,
        });
        assert.equal(young.baseResult.unidentified, true);
        assert.equal(young.baseResult.triageCode, 'T3');

        const elderly = evaluator.evaluate({
          answers: { G06: ans(0.4) },
          durationDays: 1,
          isVulnerable: false,
          hasAlarmSigns: false,
          subjectAge: 65,
        });
        assert.equal(elderly.baseResult.unidentified, true);
        assert.equal(elderly.baseResult.triageCode, 'T2');
        assert.equal(elderly.baseResult.contextSummary.isVulnerable, true);
      },
    },
    {
      name: 'Faktor pemicu E01-E11 (TC26-TC29): menaikkan skor/triase, tidak membentuk dugaan sendirian',
      fn: () => {
        const evaluator = new HybridScreeningEvaluator(KB_JSON);

        // TC26: G09=1.0 + E01 -> P03 kombinasi R08 (0.70) + R08b (0.60) = 0.88; jika R07+R08b = 0.94
        const tc26 = evaluator.evaluate({
          answers: { G09: ans(1.0), G10: ans(1.0) },
          durationDays: 1,
          isVulnerable: false,
          hasAlarmSigns: false,
          triggers: ['E01'],
        });
        const p03 = tc26.suspectedWithCf.find((s) => s.code === 'P03');
        assert.ok(p03);
        assert.equal(p03.cfPercent, 94);

        // TC27/TC28: E02 / E05 menaikkan diare ke T2
        for (const trig of ['E02', 'E05']) {
          const esc = evaluator.evaluate({
            answers: { G09: ans(1.0) },
            durationDays: 1,
            isVulnerable: false,
            hasAlarmSigns: false,
            triggers: [trig],
          });
          assert.equal(esc.baseResult.triageCode, 'T2', `${trig} wajib menaikkan P03 ke T2`);
        }

        // TC29: E10 tanpa E11 -> T2, tanpa membentuk dugaan penyakit sendirian
        const tc29 = evaluator.evaluate({
          answers: {},
          durationDays: 1,
          isVulnerable: false,
          hasAlarmSigns: false,
          triggers: ['E10'],
        });
        assert.equal(tc29.suspectedWithCf.length, 0);
        assert.equal(tc29.baseResult.triageCode, 'T2');
        assert.ok(tc29.ruleTraces.some((t) => t.code === 'R21'));

        // Pemicu E01 saja tanpa gejala tidak membentuk dugaan penyakit
        const alone = evaluator.evaluate({
          answers: {},
          durationDays: 1,
          isVulnerable: false,
          hasAlarmSigns: false,
          triggers: ['E01'],
        });
        assert.equal(alone.suspectedWithCf.length, 0);
      },
    },
    {
      name: 'Endpoint POST /api/screening/infer-hybrid dan penilaian ulang hybrid di POST /api/screenings',
      fn: async () => {
        const res = await api<{
          baseResult: ScreeningResult;
          cfFinal: number | null;
          suspectedWithCf: Array<{ code: string; cfPercent: number }>;
        }>('POST', '/api/screening/infer-hybrid', {
          body: {
            answers: { G01: true, G02: true, G17: false },
            durationDays: 2,
            isVulnerable: false,
            hasAlarmSigns: false,
            clinicalMetadata: {
              rawAnswers: {
                G01: { label: 'Sering', cfUser: 0.6 },
                G02: { label: 'Ya, sangat jelas', cfUser: 0.8 },
              },
            },
          },
        });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.equal(res.body.suspectedWithCf[0]?.code, 'P01');
        assert.equal(res.body.suspectedWithCf[0]?.cfPercent, 51);
        assert.ok(typeof res.body.cfFinal === 'number' && Math.abs(res.body.cfFinal - 0.51) < 0.01);

        // Pasien mengirim cfFinal palsu 0.01 -> server menilai ulang secara otoritatif
        const budi = await login('budi@healio.id');
        const saved = await api<{ id: number; result: ScreeningResult }>('POST', '/api/screenings', {
          token: budi,
          body: {
            clientUuid: 'uuid-hybrid-auth-rescore-001',
            complaintCategory: 'CHEST_EPIGASTRIC',
            answers: { G01: true, G02: true, G17: false, G18: false, G19: false, G20: false },
            durationDays: 2,
            isVulnerable: false,
            hasAlarmSigns: false,
            consent: true,
            clinicalMetadata: {
              cfFinal: 0.01,
              rawAnswers: {
                G01: { label: 'Sering', cfUser: 0.6 },
                G02: { label: 'Ya, sangat jelas', cfUser: 0.8 },
              },
            },
          },
        });
        assert.equal(saved.status, 200, JSON.stringify(saved.body));
        assert.equal(saved.body.result.primarySuspected?.code, 'P01');
        assert.equal(saved.body.result.primarySuspected?.matchPercentage, 51);

        const { db } = await fixture();
        const row = await db.query<{ cf_dugaan_akhir: number | null }>(
          'SELECT cf_dugaan_akhir FROM sesi_skrining WHERE id = $1',
          [saved.body.id]
        );
        assert.ok(Math.abs(Number(row.rows[0]?.cf_dugaan_akhir) - 0.51) < 0.01);
      },
    },
  ],
};

const productionSecuritySuite: Suite = {
  name: 'Keamanan Produksi (JWT, Seeder Env, Security Headers, Rate Limiter, OTP Guard)',
  tests: [
    {
      name: 'assertProductionSecurityConfig menolak secret kosong/pendek/bawaan di produksi',
      fn: () => {
        const prevEnv = process.env.NODE_ENV;
        const prevSecret = process.env.SCRENA_JWT_SECRET;
        const prevHealioSecret = process.env.HEALIO_JWT_SECRET;
        try {
          process.env.NODE_ENV = 'production';
          delete process.env.SCRENA_JWT_SECRET;
          delete process.env.HEALIO_JWT_SECRET;
          assert.throws(() => assertProductionSecurityConfig(), /wajib diisi/i);

          process.env.SCRENA_JWT_SECRET = 'pendek123';
          assert.throws(() => assertProductionSecurityConfig(), /terlalu pendek/i);

          process.env.SCRENA_JWT_SECRET = 'screna-paim-pab-pitipiwpiw-uupdp-secret-2026';
          assert.throws(() => assertProductionSecurityConfig(), /bawaan|contoh/i);

          process.env.SCRENA_JWT_SECRET = 'KunciProduksiAcakSangatKuat_2026_Screna_9f8a7b6c5d4e';
          const ok = assertProductionSecurityConfig();
          assert.ok(Array.isArray(ok.warnings));
        } finally {
          if (prevEnv === undefined) delete process.env.NODE_ENV;
          else process.env.NODE_ENV = prevEnv;
          if (prevSecret === undefined) delete process.env.SCRENA_JWT_SECRET;
          else process.env.SCRENA_JWT_SECRET = prevSecret;
          if (prevHealioSecret === undefined) delete process.env.HEALIO_JWT_SECRET;
          else process.env.HEALIO_JWT_SECRET = prevHealioSecret;
        }
      },
    },
    {
      name: 'otpDevMode selalu false di produksi meskipun SCRENA_OTP_DEV=1',
      fn: () => {
        const prevEnv = process.env.NODE_ENV;
        const prevOtp = process.env.SCRENA_OTP_DEV;
        try {
          process.env.NODE_ENV = 'production';
          process.env.SCRENA_OTP_DEV = '1';
          assert.equal(otpDevMode(), false);
        } finally {
          if (prevEnv === undefined) delete process.env.NODE_ENV;
          else process.env.NODE_ENV = prevEnv;
          if (prevOtp === undefined) delete process.env.SCRENA_OTP_DEV;
          else process.env.SCRENA_OTP_DEV = prevOtp;
        }
      },
    },
    {
      name: 'CORS allowlist menolak origin asing di produksi dan menerima origin terdaftar',
      fn: () => {
        const prevEnv = process.env.NODE_ENV;
        const prevOrigins = process.env.SCRENA_CORS_ORIGINS;
        try {
          process.env.NODE_ENV = 'production';
          process.env.SCRENA_CORS_ORIGINS = 'https://portal.screna.id,https://admin.screna.id/';
          assert.equal(resolveCorsOrigin('https://portal.screna.id'), 'https://portal.screna.id');
          assert.equal(resolveCorsOrigin('https://admin.screna.id'), 'https://admin.screna.id');
          assert.equal(resolveCorsOrigin('https://jahat.example.com'), null);
          assert.equal(resolveCorsOrigin('http://localhost:5173'), null);
        } finally {
          if (prevEnv === undefined) delete process.env.NODE_ENV;
          else process.env.NODE_ENV = prevEnv;
          if (prevOrigins === undefined) delete process.env.SCRENA_CORS_ORIGINS;
          else process.env.SCRENA_CORS_ORIGINS = prevOrigins;
        }
      },
    },
    {
      name: 'seedDatabaseIfEmpty di produksi tidak membuat akun demo, hanya admin dari env dan KB v1',
      fn: async () => {
        const prevEnv = process.env.NODE_ENV;
        const prevAllow = process.env.SCRENA_ALLOW_DEMO_SEED;
        const prevEmail = process.env.SCRENA_ADMIN_EMAIL;
        const prevPass = process.env.SCRENA_ADMIN_PASSWORD;
        const prevName = process.env.SCRENA_ADMIN_NAME;
        const prodDb = await initPostgresDatabase({ useMemoryPglite: true });
        try {
          process.env.NODE_ENV = 'production';
          delete process.env.SCRENA_ALLOW_DEMO_SEED;
          process.env.SCRENA_ADMIN_EMAIL = 'admin-prod@screna.id';
          process.env.SCRENA_ADMIN_PASSWORD = 'AdminProdPassword123';
          process.env.SCRENA_ADMIN_NAME = 'Admin Produksi';

          await seedDatabaseIfEmpty(prodDb);

          const users = await prodDb.query<{ email: string; peran: string }>(
            'SELECT email, peran FROM users ORDER BY id ASC'
          );
          assert.equal(users.rows.length, 1);
          assert.equal(users.rows[0].email, 'admin-prod@screna.id');
          assert.equal(users.rows[0].peran, 'admin');

          const kbRows = await prodDb.query<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM versi_kb');
          assert.equal(Number(kbRows.rows[0].cnt), 1);
        } finally {
          await prodDb.close();
          if (prevEnv === undefined) delete process.env.NODE_ENV;
          else process.env.NODE_ENV = prevEnv;
          if (prevAllow === undefined) delete process.env.SCRENA_ALLOW_DEMO_SEED;
          else process.env.SCRENA_ALLOW_DEMO_SEED = prevAllow;
          if (prevEmail === undefined) delete process.env.SCRENA_ADMIN_EMAIL;
          else process.env.SCRENA_ADMIN_EMAIL = prevEmail;
          if (prevPass === undefined) delete process.env.SCRENA_ADMIN_PASSWORD;
          else process.env.SCRENA_ADMIN_PASSWORD = prevPass;
          if (prevName === undefined) delete process.env.SCRENA_ADMIN_NAME;
          else process.env.SCRENA_ADMIN_NAME = prevName;
        }
      },
    },
    {
      name: 'Security headers terpasang pada respons API dan rate limiter mengembalikan batas retry-after',
      fn: async () => {
        const { app } = await fixture();
        const res = await app.handle(new Request('http://localhost/api/health'));
        assert.equal(res.status, 200);
        assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
        assert.equal(res.headers.get('x-frame-options'), 'DENY');
        assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
        assert.ok(res.headers.get('content-security-policy')?.includes("default-src 'self'"));

        const limiter = new SlidingWindowRateLimiter();
        assert.equal(limiter.check('ip:1', 2, 60_000, 1000).allowed, true);
        assert.equal(limiter.check('ip:1', 2, 60_000, 2000).allowed, true);
        const blocked = limiter.check('ip:1', 2, 60_000, 3000);
        assert.equal(blocked.allowed, false);
        assert.ok(blocked.retryAfterSeconds >= 1);
      },
    },
    {
      name: 'PATCH /api/users/me/password untuk pasien menerbitkan refreshToken baru dan mencabut sesi lama',
      fn: async () => {
        const regStart = await api<OtpChallenge>('POST', '/api/auth/register/start', {
          body: {
            nama: 'Pasien Sync Uji',
            email: 'sync-pw-test@screna.id',
            noHp: '08198887771',
            tanggalLahir: '1998-04-12',
            jenisKelamin: 'P',
            password: 'Password123',
            konfirmasiPassword: 'Password123',
            setujuKebijakanPrivasi: true,
            disclaimerDisetujui: true,
          },
        });
        assert.equal(regStart.status, 200);
        assert.ok(regStart.body.kodeUji);

        const regVerify = await api<AuthResponse>('POST', '/api/auth/register/verify', {
          body: { ref: regStart.body.ref, kode: regStart.body.kodeUji },
        });
        assert.equal(regVerify.status, 200);
        const oldRefresh = regVerify.body.refreshToken;
        assert.ok(oldRefresh);

        const changed = await api<{
          ok: boolean;
          token?: string;
          refreshToken?: string;
          accessExpiresIn?: number;
        }>('PATCH', '/api/users/me/password', {
          token: regVerify.body.token,
          body: {
            passwordLama: 'Password123',
            passwordBaru: 'PasswordBaru456',
            konfirmasiPassword: 'PasswordBaru456',
          },
        });
        assert.equal(changed.status, 200);
        assert.equal(changed.body.ok, true);
        assert.ok(changed.body.token);
        assert.ok(changed.body.refreshToken);
        assert.ok(changed.body.refreshToken !== oldRefresh);
        assert.ok((changed.body.accessExpiresIn ?? 0) > 0);

        const oldRefreshTry = await api('POST', '/api/auth/refresh', {
          body: { refreshToken: oldRefresh },
        });
        assert.equal(oldRefreshTry.status, 401);

        const newRefreshTry = await api<AuthResponse>('POST', '/api/auth/refresh', {
          body: { refreshToken: changed.body.refreshToken },
        });
        assert.equal(newRefreshTry.status, 200);
        assert.ok(newRefreshTry.body.token);
      },
    },
    {
      name: 'Endpoint KB mengembalikan ETag dan merespons 304 Not Modified saat If-None-Match cocok',
      fn: async () => {
        const { app } = await fixture();
        for (const ep of ['/kb/version.json', '/kb/knowledge_base.json', '/api/kb']) {
          const first = await app.handle(new Request(`http://localhost${ep}`));
          assert.equal(first.status, 200);
          const etag = first.headers.get('etag');
          assert.ok(etag, `ETag wajib ada pada ${ep}`);
          assert.ok(first.headers.get('cache-control')?.includes('must-revalidate'));

          const second = await app.handle(
            new Request(`http://localhost${ep}`, { headers: { 'if-none-match': etag } })
          );
          assert.equal(second.status, 304, `If-None-Match cocok harus 304 pada ${ep}`);
        }
      },
    },
    {
      name: 'GET /api/screenings/:id menyertakan tanda bahaya suplemen G21 dan /api/home menyertakan versiKbUpdatedAt',
      fn: async () => {
        const loginRes = await api<AuthResponse>('POST', '/api/auth/login', {
          body: { identitas: 'dina@healio.id', password: 'Healio123!', aplikasi: 'android' },
        });
        assert.equal(loginRes.status, 200);
        const token = loginRes.body.token;

        const homeRes = await api<{ versiKb: number; versiKbUpdatedAt?: string }>('GET', '/api/home', { token });
        assert.equal(homeRes.status, 200);
        assert.ok(homeRes.body.versiKb >= 1);
        assert.ok(typeof homeRes.body.versiKbUpdatedAt === 'string' && homeRes.body.versiKbUpdatedAt.length > 0);

        const saved = await api<{ id: number }>('POST', '/api/screenings', {
          token,
          body: {
            complaintCategory: 'CHEST_EPIGASTRIC',
            answers: { G21: true },
            durationDays: 1,
            isVulnerable: false,
            hasAlarmSigns: false,
            durationSeconds: 30,
            consent: true,
            clinicalMetadata: {
              subjectType: 'SELF',
              hasDrugRiskFactor: true,
            },
          },
        });
        assert.equal(saved.status, 200);

        const detail = await api<SessionDetail>('GET', `/api/screenings/${saved.body.id}`, { token });
        assert.equal(detail.status, 200);
        assert.equal(detail.body.result.triageCode, 'T1');
        assert.ok(
          detail.body.result.triggeredRedFlagSymptoms.some((s) => s.code === 'G21'),
          'G21 harus muncul di triggeredRedFlagSymptoms saat detail dimuat ulang'
        );
      },
    },
    {
      name: 'PATCH /api/users/me menolak nomor HP duplikat milik akun lain dengan 409',
      fn: async () => {
        const loginRes = await api<AuthResponse>('POST', '/api/auth/login', {
          body: { identitas: 'dina@healio.id', password: 'Healio123!', aplikasi: 'android' },
        });
        assert.equal(loginRes.status, 200);
        const dup = await api('PATCH', '/api/users/me', {
          token: loginRes.body.token,
          body: { noHp: '0813000005' },
        });
        assert.equal(dup.status, 409);
      },
    },
    {
      name: 'Rate limiter menerapkan bucket OTP ketat pada seluruh endpoint OTP aktif',
      fn: async () => {
        const prevDisable = process.env.SCRENA_DISABLE_RATE_LIMIT;
        const prevLimit = process.env.SCRENA_OTP_RATE_LIMIT;
        try {
          delete process.env.SCRENA_DISABLE_RATE_LIMIT;
          process.env.SCRENA_OTP_RATE_LIMIT = '2';
          const paths = [
            '/api/auth/register/start',
            '/api/auth/otp/resend',
            '/api/auth/password/forgot',
            '/api/pakar/auth/forgot-password',
          ];
          for (const p of paths) {
            const limiter = new SlidingWindowRateLimiter();
            assert.equal(checkRequestRateLimit(p, 'POST', '10.0.0.9', limiter)?.allowed, true);
            assert.equal(checkRequestRateLimit(p, 'POST', '10.0.0.9', limiter)?.allowed, true);
            const blocked = checkRequestRateLimit(p, 'POST', '10.0.0.9', limiter);
            assert.equal(blocked?.allowed, false, `Endpoint OTP ${p} wajib dibatasi`);
            assert.equal(blocked?.limit, 2);
          }
        } finally {
          if (prevDisable === undefined) delete process.env.SCRENA_DISABLE_RATE_LIMIT;
          else process.env.SCRENA_DISABLE_RATE_LIMIT = prevDisable;
          if (prevLimit === undefined) delete process.env.SCRENA_OTP_RATE_LIMIT;
          else process.env.SCRENA_OTP_RATE_LIMIT = prevLimit;
        }
      },
    },
  ],
};

export const suites: Suite[] = [
  engineSuite,
  engineBehaviourSuite,
  dbSuite,
  apiSuite,
  hybridParitySuite,
  productionSecuritySuite,
];
