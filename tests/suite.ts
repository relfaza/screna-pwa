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
import type { KnowledgeBase, RuleDefinition, ScreeningResult } from '../shared/types';
import type {
  AuthResponse,
  DoctorInboxItem,
  DoctorShareView,
  KbVersionDetail,
  SessionDetail,
  SessionSummary,
  ShareInfo,
} from '../shared/api';
import { initPostgresDatabase, type PgDatabase } from '../server/db/client';
import { buildKnowledgeBaseFromPg, seedDatabaseIfEmpty } from '../server/db/seed';
import { KbService } from '../server/services/kbService';
import { createApp, type HealioApp } from '../server/app';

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
      name: 'Registrasi pasien, login, dan /auth/me',
      fn: async () => {
        const reg = await api<AuthResponse>('POST', '/api/auth/register', {
          body: {
            nama: 'Rani Uji',
            email: 'Rani.Uji@Contoh.id',
            password: 'rahasia123',
            peran: 'pasien',
            tahunLahir: 1999,
            disclaimerDisetujui: true,
          },
        });
        assert.equal(reg.status, 200, JSON.stringify(reg.body));
        assert.equal(reg.body.user.email, 'rani.uji@contoh.id');
        const dup = await api('POST', '/api/auth/register', {
          body: { nama: 'Rani', email: 'rani.uji@contoh.id', password: 'rahasia123', peran: 'pasien', disclaimerDisetujui: true },
        });
        assert.equal(dup.status, 409);
        pasienToken = await login('rani.uji@contoh.id', 'rahasia123');
        const me = await api('GET', '/api/auth/me', { token: pasienToken });
        assert.equal(me.body.nama, 'Rani Uji');
      },
    },
    {
      name: 'Aturan registrasi: kata sandi lemah, tanpa persetujuan disclaimer, dokter tanpa STR ditolak',
      fn: async () => {
        const base = { nama: 'X Uji', email: 'x@contoh.id', peran: 'pasien', disclaimerDisetujui: true };
        assert.equal((await api('POST', '/api/auth/register', { body: { ...base, password: 'pendek' } })).status, 400);
        assert.equal(
          (await api('POST', '/api/auth/register', { body: { ...base, password: 'rahasia123', disclaimerDisetujui: false } })).status,
          400
        );
        assert.equal(
          (await api('POST', '/api/auth/register', { body: { ...base, password: 'rahasia123', peran: 'dokter' } })).status,
          400
        );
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
        assert.match(share.body.token, /^HLO-/);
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
        assert.equal(stats.body.users.pasien, 3);
        const audit = await api<Array<{ aksi: string }>>('GET', '/api/admin/audit?aksi=BERBAGI', { token: admin });
        const actions = audit.body.map((a) => a.aksi);
        for (const a of ['BERBAGI_BUAT', 'BERBAGI_DIBUKA', 'BERBAGI_CATATAN', 'BERBAGI_CABUT']) assert.ok(actions.includes(a), a);
      },
    },
    {
      name: 'Tata kelola KB: aturan merusak red flag diblokir uji regresi; validasi dokter & publikasi admin',
      fn: async () => {
        const admin = await login('admin@healio.id');
        const sari = await login('sari@healio.id');

        const draft = await api('POST', '/api/kb-admin/versions', { token: admin, body: { catatan: 'Uji perubahan R01' } });
        assert.equal(draft.status, 200, JSON.stringify(draft.body));
        assert.equal(draft.body.versi, 2);
        assert.equal(draft.body.jumlahAturan, 20);
        assert.equal((await api('POST', '/api/kb-admin/versions', { token: admin })).status, 409, 'hanya satu draf aktif');

        // Perubahan berbahaya: R01 kehilangan premis G18 (BAB hitam).
        const r01 = KB_JSON.rules.find((r) => r.code === 'R01')!;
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
        const validated = await api('POST', '/api/kb-admin/versions/2/validate', { token: sari });
        assert.equal(validated.status, 200);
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

export const suites: Suite[] = [engineSuite, engineBehaviourSuite, dbSuite, apiSuite];
