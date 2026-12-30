import type { PgDatabase } from '../db/client';
import { buildKnowledgeBaseFromPg } from '../db/seed';
import { ForwardChainingEngine } from '../../shared/forwardChainingEngine';
import { runRegressionSuite } from '../../shared/clinicalVignettes';
import { formatExpression, KNOWN_OPERATORS } from '../../shared/expression';
import type {
  ContextFactUpdateRequest,
  DiseaseUpdateRequest,
  EducationGuideUpsertRequest,
  KbContributor,
  KbVersionDetail,
  KbVersionMeta,
  RuleUpsertRequest,
  SymptomUpsertRequest,
  TriageUpdateRequest,
} from '../../shared/api';
import type { EducationGuideDef, KbStatus, KnowledgeBase, RegressionReport, RulePremise, UserProfile } from '../../shared/types';
import { writeAuditLog } from '../lib/auth';
import { badRequest, conflict, HttpError, notFound, toIso } from '../lib/http';

const RULE_TYPES = ['RED_FLAG', 'DIAGNOSIS', 'TRIAGE', 'DEFAULT'] as const;
const EDITABLE: KbStatus[] = ['DRAFT', 'VALIDATED'];
const COMPLAINT_CATEGORIES = ['CHEST_EPIGASTRIC', 'DIARRHEA', 'CONSTIPATION', 'ABDOMINAL_PAIN'] as const;
const PAIN_REGIONS = ['chest', 'epigastric', 'general_abdomen', 'lower_abdomen', 'umbilical_to_rlq', 'rlq'] as const;

/** Teks wajib: dipangkas, tidak kosong, dan dibatasi panjangnya. */
function text(value: unknown, field: string, max: number): string {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!v) throw badRequest(`${field} wajib diisi.`);
  if (v.length > max) throw badRequest(`${field} maksimal ${max} karakter.`);
  return v;
}

/** Daftar butir edukasi: tiap butir teks bersih, tanpa duplikat. */
function textList(value: unknown, field: string, { min = 0, max = 15, maxLen = 400 } = {}): string[] {
  if (!Array.isArray(value)) throw badRequest(`${field} harus berupa daftar.`);
  const items = value.map((v, i) => text(v, `${field} butir #${i + 1}`, maxLen));
  if (items.length < min) throw badRequest(`${field} minimal ${min} butir.`);
  if (items.length > max) throw badRequest(`${field} maksimal ${max} butir.`);
  if (new Set(items).size !== items.length) throw badRequest(`${field} berisi butir ganda.`);
  return items;
}

interface VersionRow {
  versi: number;
  status: KbStatus;
  catatan: string | null;
  uji_regresi_lulus: boolean;
  sensitivitas_red_flag: number | null;
  akurasi_triase: number | null;
  laporan_regresi: RegressionReport | null;
  created_at: Date | string;
  updated_at: Date | string;
  dibuat_nama: string | null;
  validator_nama: string | null;
  publisher_nama: string | null;
  jumlah_aturan: number;
}

const VERSION_SELECT = `
  SELECT v.versi, v.status, v.catatan, v.uji_regresi_lulus, v.sensitivitas_red_flag,
         v.akurasi_triase, v.laporan_regresi, v.created_at, v.updated_at,
         ub.nama AS dibuat_nama, uv.nama AS validator_nama, up.nama AS publisher_nama,
         (SELECT COUNT(*)::int FROM aturan a WHERE a.versi_kb = v.versi) AS jumlah_aturan
  FROM versi_kb v
  LEFT JOIN users ub ON ub.id = v.dibuat_oleh
  LEFT JOIN users uv ON uv.id = v.divalidasi_dokter_id
  LEFT JOIN users up ON up.id = v.published_by`;

function toMeta(r: VersionRow): KbVersionMeta {
  return {
    versi: r.versi,
    status: r.status,
    catatan: r.catatan,
    dibuatOleh: r.dibuat_nama,
    divalidasiDokter: r.validator_nama,
    dipublikasikanOleh: r.publisher_nama,
    ujiRegresiLulus: Boolean(r.uji_regresi_lulus),
    sensitivitasRedFlag: r.sensitivitas_red_flag === null ? null : Number(r.sensitivitas_red_flag),
    akurasiTriase: r.akurasi_triase === null ? null : Number(r.akurasi_triase),
    jumlahAturan: Number(r.jumlah_aturan),
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

/**
 * Mengelola basis pengetahuan: cache mesin inferensi untuk versi PUBLISHED,
 * serta tata kelola versi: pakar membuat & mengubah draf → uji regresi → validasi pakar lain
 * (empat mata) → admin mempublikasikan → versi lama diarsipkan.
 */
export class KbService {
  private current!: KnowledgeBase;
  private currentEngine!: ForwardChainingEngine;

  constructor(private readonly db: PgDatabase) {}

  async reload(): Promise<void> {
    this.current = await buildKnowledgeBaseFromPg(this.db);
    this.currentEngine = new ForwardChainingEngine(this.current);
  }

  get kb(): KnowledgeBase {
    return this.current;
  }

  get engine(): ForwardChainingEngine {
    return this.currentEngine;
  }

  async listVersions(): Promise<KbVersionMeta[]> {
    const { rows } = await this.db.query<VersionRow>(`${VERSION_SELECT} ORDER BY v.versi DESC`);
    return rows.map(toMeta);
  }

  private async getVersionRow(versi: number): Promise<VersionRow> {
    const { rows } = await this.db.query<VersionRow>(`${VERSION_SELECT} WHERE v.versi = $1`, [versi]);
    if (!rows[0]) throw notFound(`Versi basis pengetahuan v${versi} tidak ditemukan.`);
    return rows[0];
  }

  async getVersion(versi: number): Promise<KbVersionDetail> {
    const row = await this.getVersionRow(versi);
    const kb = await buildKnowledgeBaseFromPg(this.db, versi);
    return {
      meta: toMeta(row),
      rules: kb.rules,
      symptoms: kb.symptoms,
      diseases: kb.diseases,
      triageLevels: kb.triageLevels,
      contextFacts: kb.contextFacts ?? [],
      disclaimer: kb.disclaimer,
      educationGuides: kb.educationGuides ?? [],
      pathways: kb.pathways,
      kontributor: await this.contributors(versi),
      lastRegression: row.laporan_regresi ?? null,
    };
  }

  private async contributors(versi: number): Promise<KbContributor[]> {
    const { rows } = await this.db.query<{ user_id: number; nama: string; terakhir_ubah: Date | string }>(
      `SELECT k.user_id, u.nama, k.terakhir_ubah FROM kontributor_versi k
       JOIN users u ON u.id = k.user_id WHERE k.versi_kb = $1 ORDER BY k.terakhir_ubah`,
      [versi]
    );
    return rows.map((r) => ({ userId: r.user_id, nama: r.nama, terakhirUbah: toIso(r.terakhir_ubah) }));
  }

  /** Catat pakar sebagai pengubah draf (dipakai aturan empat mata saat validasi). */
  private async markContributor(tx: PgDatabase, versi: number, actor: UserProfile): Promise<void> {
    await tx.query(
      `INSERT INTO kontributor_versi (versi_kb, user_id) VALUES ($1, $2)
       ON CONFLICT (versi_kb, user_id) DO UPDATE SET terakhir_ubah = NOW()`,
      [versi, actor.id]
    );
  }

  async createDraft(actor: UserProfile, catatan?: string): Promise<KbVersionMeta> {
    const existingDraft = await this.db.query<{ versi: number }>(
      `SELECT versi FROM versi_kb WHERE status IN ('DRAFT', 'VALIDATED') ORDER BY versi DESC LIMIT 1`
    );
    if (existingDraft.rows[0]) {
      throw conflict(
        `Masih ada versi v${existingDraft.rows[0].versi} yang belum dipublikasikan. Selesaikan atau gunakan versi tersebut.`
      );
    }
    const base = this.current.version;
    const newVersion = await this.db.transaction(async (tx) => {
      const next = await tx.query<{ n: number }>('SELECT COALESCE(MAX(versi), 0)::int + 1 AS n FROM versi_kb');
      const versi = next.rows[0].n;
      await tx.query(
        `INSERT INTO versi_kb (versi, status, catatan, dibuat_oleh, uji_regresi_lulus)
         VALUES ($1, 'DRAFT', $2, $3, FALSE)`,
        [versi, catatan?.trim() || `Draf turunan dari v${base}`, actor.id]
      );
      await tx.query(
        `UPDATE versi_kb
         SET (fakta_konteks, disclaimer, panduan_edukasi, jalur_skrining) =
             (SELECT fakta_konteks, disclaimer, panduan_edukasi, jalur_skrining FROM versi_kb WHERE versi = $2)
         WHERE versi = $1`,
        [versi, base]
      );
      await tx.query(
        `INSERT INTO triase_versi (versi_kb, kode, nama, warna_hex, bg_hex, batas_waktu, rekomendasi, pengingat_jam, daftar_jangan)
         SELECT $1, kode, nama, warna_hex, bg_hex, batas_waktu, rekomendasi, pengingat_jam, daftar_jangan
         FROM triase_versi WHERE versi_kb = $2`,
        [versi, base]
      );
      await tx.query(
        `INSERT INTO penyakit_versi (versi_kb, kode, nama, deskripsi_singkat, rentang_triase, gejala_terkait,
                                     edukasi_lakukan, edukasi_hindari, edukasi_ke_dokter, edukasi_lanjutan)
         SELECT $1, kode, nama, deskripsi_singkat, rentang_triase, gejala_terkait,
                edukasi_lakukan, edukasi_hindari, edukasi_ke_dokter, edukasi_lanjutan
         FROM penyakit_versi WHERE versi_kb = $2`,
        [versi, base]
      );
      await tx.query(
        `INSERT INTO gejala_versi (versi_kb, kode, pertanyaan, label, penjelasan, is_red_flag, lokasi_nyeri, kategori_keluhan)
         SELECT $1, kode, pertanyaan, label, penjelasan, is_red_flag, lokasi_nyeri, kategori_keluhan
         FROM gejala_versi WHERE versi_kb = $2`,
        [versi, base]
      );
      const rules = await tx.query<{ id: number }>('SELECT id FROM aturan WHERE versi_kb = $1 ORDER BY id', [base]);
      for (const r of rules.rows) {
        const ins = await tx.query<{ id: number }>(
          `INSERT INTO aturan (versi_kb, kode, jenis, prioritas, ekspresi, konklusi, label_konklusi, penjelasan,
                               cf_pakar, status_validasi, diusulkan_oleh, divalidasi_oleh)
           SELECT $1, kode, jenis, prioritas, ekspresi, konklusi, label_konklusi, penjelasan,
                  cf_pakar, status_validasi, diusulkan_oleh, divalidasi_oleh
           FROM aturan WHERE id = $2
           RETURNING id`,
          [versi, r.id]
        );
        await tx.query(
          `INSERT INTO detail_aturan (aturan_id, clause_group, kode_fakta, operator, nilai)
           SELECT $1, clause_group, kode_fakta, operator, nilai FROM detail_aturan WHERE aturan_id = $2 ORDER BY id`,
          [ins.rows[0].id, r.id]
        );
      }
      await writeAuditLog(tx, {
        userId: actor.id,
        peran: actor.peran,
        aksi: 'KB_BUAT_DRAF',
        entitas: 'versi_kb',
        entitasId: versi,
        detail: `Draf v${versi} dibuat dari v${base} (${rules.rows.length} aturan)`,
      });
      return versi;
    });
    return toMeta(await this.getVersionRow(newVersion));
  }

  private async assertEditable(versi: number): Promise<VersionRow> {
    const row = await this.getVersionRow(versi);
    if (!EDITABLE.includes(row.status)) {
      throw conflict(`Versi v${versi} berstatus ${row.status} dan tidak dapat diubah. Buat draf baru.`);
    }
    return row;
  }

  /** Validasi struktural aturan sebelum disimpan. */
  private validateRule(input: RuleUpsertRequest, draft: KnowledgeBase): RulePremise[] {
    if (!RULE_TYPES.includes(input.type)) throw badRequest('Jenis aturan tidak dikenal.');
    if (!Number.isInteger(input.priority) || input.priority < 1 || input.priority > 9) {
      throw badRequest('Prioritas harus bilangan bulat 1-9 (angka kecil = dieksekusi lebih dulu).');
    }
    const diseaseCodes = new Set(draft.diseases.map((d) => d.code));
    const symptomCodes = new Set(draft.symptoms.map((s) => s.code));
    if (input.type === 'DIAGNOSIS') {
      if (!diseaseCodes.has(input.conclusion)) throw badRequest('Konklusi aturan diagnosis harus kode penyakit (P01-P05).');
    } else if (!['T1', 'T2', 'T3'].includes(input.conclusion)) {
      throw badRequest('Konklusi aturan red flag/triase/default harus kode triase T1, T2, atau T3.');
    }
    if (input.type === 'RED_FLAG' && input.conclusion !== 'T1') {
      throw badRequest('Aturan red flag wajib berkonklusi T1 (Gawat Darurat).');
    }
    if (!input.conclusionLabel?.trim() || !input.explanation?.trim()) {
      throw badRequest('Label konklusi dan penjelasan untuk pengguna wajib diisi.');
    }
    if (!Array.isArray(input.premises) || input.premises.length === 0) {
      throw badRequest('Aturan harus memiliki minimal satu premis.');
    }
    return input.premises.map((p, i) => {
      const factCode = String(p.factCode ?? '').trim().toUpperCase();
      const operator = String(p.operator ?? 'EQ').toUpperCase();
      const clauseGroup = Number(p.clauseGroup ?? 1);
      const value = String(p.value ?? '').trim();
      const known =
        symptomCodes.has(factCode) ||
        diseaseCodes.has(factCode) ||
        /^T[1-3]$/.test(factCode) ||
        /^F0[1-3]$/.test(factCode) ||
        factCode === 'NO_DIAGNOSIS' ||
        factCode === 'NO_RED_FLAG';
      if (!known) throw badRequest(`Premis #${i + 1}: kode fakta "${factCode}" tidak dikenal.`);
      if (!(KNOWN_OPERATORS as readonly string[]).includes(operator)) {
        throw badRequest(`Premis #${i + 1}: operator "${operator}" tidak dikenal.`);
      }
      if (!Number.isInteger(clauseGroup) || clauseGroup < 1 || clauseGroup > 20) {
        throw badRequest(`Premis #${i + 1}: kelompok klausa harus 1-20.`);
      }
      if (factCode === 'F01') {
        if (!Number.isFinite(Number(value))) throw badRequest(`Premis #${i + 1}: F01 (durasi) butuh nilai angka.`);
      } else if (!['true', 'false'].includes(value.toLowerCase())) {
        throw badRequest(`Premis #${i + 1}: nilai fakta ${factCode} harus true/false.`);
      } else if (!['EQ', 'NEQ'].includes(operator)) {
        throw badRequest(`Premis #${i + 1}: fakta boolean ${factCode} hanya mendukung operator EQ/NEQ.`);
      }
      return { clauseGroup, factCode, operator, value: factCode === 'F01' ? value : value.toLowerCase() };
    });
  }

  private async resetAfterEdit(tx: PgDatabase, versi: number): Promise<void> {
    await tx.query(
      `UPDATE versi_kb SET status = 'DRAFT', uji_regresi_lulus = FALSE, divalidasi_dokter_id = NULL,
              sensitivitas_red_flag = NULL, akurasi_triase = NULL, laporan_regresi = NULL, updated_at = NOW()
       WHERE versi = $1`,
      [versi]
    );
  }

  async upsertRule(
    versi: number,
    actor: UserProfile,
    input: RuleUpsertRequest,
    existingCode?: string
  ): Promise<KbVersionDetail> {
    await this.assertEditable(versi);
    const premises = this.validateRule(input, await buildKnowledgeBaseFromPg(this.db, versi));
    const generated = formatExpression(premises);
    let expression = generated;

    const cfPakar =
      input.cfPakar === undefined || input.cfPakar === null
        ? null
        : Number(input.cfPakar);
    if (cfPakar !== null && (!Number.isFinite(cfPakar) || cfPakar < 0 || cfPakar > 1)) {
      throw badRequest('Bobot CF pakar harus bernilai antara 0.0 sampai 1.0.');
    }

    await this.db.transaction(async (tx) => {
      let ruleId: number;
      let code: string;
      if (existingCode) {
        const found = await tx.query<{ id: number; ekspresi: string }>(
          'SELECT id, ekspresi FROM aturan WHERE versi_kb = $1 AND kode = $2',
          [versi, existingCode]
        );
        if (!found.rows[0]) throw notFound(`Aturan ${existingCode} tidak ada di v${versi}.`);
        ruleId = found.rows[0].id;
        code = existingCode;
        // Ekspresi naratif hanya dipertahankan bila logika premis tidak berubah;
        // bila berubah, ekspresi disusun ulang agar penjelasan selalu sesuai logika yang dieksekusi.
        const oldPremises = await tx.query<{ clause_group: number; kode_fakta: string; operator: string; nilai: string }>(
          'SELECT clause_group, kode_fakta, operator, nilai FROM detail_aturan WHERE aturan_id = $1 ORDER BY id',
          [ruleId]
        );
        const sig = (ps: Array<[number, string, string, string]>) =>
          ps.map((p) => p.join('|')).sort().join(';');
        const unchanged =
          sig(oldPremises.rows.map((p) => [p.clause_group, p.kode_fakta, p.operator.toUpperCase(), p.nilai.toLowerCase()])) ===
          sig(premises.map((p) => [p.clauseGroup, p.factCode, p.operator, String(p.value).toLowerCase()]));
        if (unchanged) expression = input.expression?.trim() || found.rows[0].ekspresi || generated;
        await tx.query(
          `UPDATE aturan SET jenis = $1, prioritas = $2, ekspresi = $3, konklusi = $4, label_konklusi = $5,
                  penjelasan = $6, cf_pakar = $7, status_validasi = 'DRAFT', diusulkan_oleh = $8, divalidasi_oleh = NULL
           WHERE id = $9`,
          [input.type, input.priority, expression, input.conclusion, input.conclusionLabel.trim(), input.explanation.trim(), cfPakar, actor.id, ruleId]
        );
        await tx.query('DELETE FROM detail_aturan WHERE aturan_id = $1', [ruleId]);
      } else {
        const max = await tx.query<{ n: number }>(
          `SELECT COALESCE(MAX(CAST(SUBSTRING(kode FROM 2) AS INTEGER)), 0)::int AS n
           FROM aturan WHERE versi_kb = $1 AND kode ~ '^R[0-9]+$'`,
          [versi]
        );
        code = `R${String(max.rows[0].n + 1).padStart(2, '0')}`;
        const ins = await tx.query<{ id: number }>(
          `INSERT INTO aturan (versi_kb, kode, jenis, prioritas, ekspresi, konklusi, label_konklusi, penjelasan,
                               cf_pakar, status_validasi, diusulkan_oleh)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'DRAFT', $10) RETURNING id`,
          [versi, code, input.type, input.priority, expression, input.conclusion, input.conclusionLabel.trim(), input.explanation.trim(), cfPakar, actor.id]
        );
        ruleId = ins.rows[0].id;
      }
      for (const p of premises) {
        await tx.query(
          `INSERT INTO detail_aturan (aturan_id, clause_group, kode_fakta, operator, nilai) VALUES ($1, $2, $3, $4, $5)`,
          [ruleId, p.clauseGroup, p.factCode, p.operator, p.value]
        );
      }
      await this.resetAfterEdit(tx, versi);
      await this.markContributor(tx, versi, actor);
      await writeAuditLog(tx, {
        userId: actor.id,
        peran: actor.peran,
        aksi: existingCode ? 'KB_UBAH_ATURAN' : 'KB_TAMBAH_ATURAN',
        entitas: 'aturan',
        entitasId: `v${versi}/${code}`,
        detail: `${code}: ${expression} → ${input.conclusion}`,
      });
    });
    return this.getVersion(versi);
  }

  async deleteRule(versi: number, actor: UserProfile, code: string): Promise<KbVersionDetail> {
    await this.assertEditable(versi);
    await this.db.transaction(async (tx) => {
      const del = await tx.query('DELETE FROM aturan WHERE versi_kb = $1 AND kode = $2', [versi, code]);
      if (!del.rowCount) throw notFound(`Aturan ${code} tidak ada di v${versi}.`);
      await this.resetAfterEdit(tx, versi);
      await this.markContributor(tx, versi, actor);
      await writeAuditLog(tx, {
        userId: actor.id,
        peran: actor.peran,
        aksi: 'KB_HAPUS_ATURAN',
        entitas: 'aturan',
        entitasId: `v${versi}/${code}`,
        detail: `Aturan ${code} dihapus dari draf v${versi}`,
      });
    });
    return this.getVersion(versi);
  }

  /** Uji regresi wajib: 13 test case mesin + 36 vinyet klinis. */
  async runRegression(versi: number, actor: UserProfile): Promise<RegressionReport> {
    await this.getVersionRow(versi);
    const kb = await buildKnowledgeBaseFromPg(this.db, versi);
    const report = runRegressionSuite(kb);
    await this.db.query(
      `UPDATE versi_kb SET uji_regresi_lulus = $2, sensitivitas_red_flag = $3, akurasi_triase = $4,
              laporan_regresi = $5::jsonb, updated_at = NOW()
       WHERE versi = $1`,
      [versi, report.passed, report.redFlagSensitivity, report.triageAccuracy, JSON.stringify(report)]
    );
    await writeAuditLog(this.db, {
      userId: actor.id,
      peran: actor.peran,
      aksi: 'KB_UJI_REGRESI',
      entitas: 'versi_kb',
      entitasId: versi,
      detail: `${report.passed ? 'LULUS' : 'GAGAL'}: sensitivitas red flag ${report.redFlagSensitivity}%, akurasi triase ${report.triageAccuracy}%`,
    });
    return report;
  }

  /** Validasi klinis oleh dokter terverifikasi; hanya bila uji regresi lulus. */
  async validate(versi: number, doctor: UserProfile): Promise<KbVersionMeta> {
    const row = await this.getVersionRow(versi);
    if (row.status !== 'DRAFT') throw conflict(`Hanya versi DRAFT yang dapat divalidasi (status saat ini ${row.status}).`);
    if (!row.uji_regresi_lulus) {
      throw conflict('Uji regresi belum dijalankan atau belum lulus. Validasi klinis ditolak demi keselamatan pasien.');
    }
    const editors = await this.contributors(versi);
    if (editors.some((c) => c.userId === doctor.id)) {
      throw conflict(
        'Anda ikut mengubah draf ini, jadi tidak dapat memvalidasinya sendiri. Minta pakar lain yang tidak mengubah draf untuk memvalidasi (prinsip empat mata).'
      );
    }
    await this.db.transaction(async (tx) => {
      await tx.query(
        `UPDATE versi_kb SET status = 'VALIDATED', divalidasi_dokter_id = $2, updated_at = NOW() WHERE versi = $1`,
        [versi, doctor.id]
      );
      await tx.query(
        `UPDATE aturan SET status_validasi = 'VALIDATED', divalidasi_oleh = $2 WHERE versi_kb = $1`,
        [versi, doctor.id]
      );
      await writeAuditLog(tx, {
        userId: doctor.id,
        peran: doctor.peran,
        aksi: 'KB_VALIDASI_DOKTER',
        entitas: 'versi_kb',
        entitasId: versi,
        detail: `v${versi} divalidasi klinis oleh ${doctor.nama}`,
      });
    });
    return toMeta(await this.getVersionRow(versi));
  }

  // ---------------------------------------------------------------- isi klinis berversi

  /** Jalankan perubahan isi draf: cek status, reset validasi, catat pengubah & audit dalam satu transaksi. */
  private async editContent(
    versi: number,
    actor: UserProfile,
    audit: { aksi: string; entitas: string; kode: string; detail: string },
    apply: (tx: PgDatabase) => Promise<void>
  ): Promise<KbVersionDetail> {
    await this.assertEditable(versi);
    await this.db.transaction(async (tx) => {
      await apply(tx);
      await this.resetAfterEdit(tx, versi);
      await this.markContributor(tx, versi, actor);
      await writeAuditLog(tx, {
        userId: actor.id,
        peran: actor.peran,
        aksi: audit.aksi,
        entitas: audit.entitas,
        entitasId: `v${versi}/${audit.kode}`,
        detail: audit.detail,
      });
    });
    return this.getVersion(versi);
  }

  /** Tambah gejala baru (kode Gxx) atau ubah gejala yang ada pada draf. */
  async upsertSymptom(versi: number, actor: UserProfile, rawCode: string, input: SymptomUpsertRequest): Promise<KbVersionDetail> {
    const code = rawCode.trim().toUpperCase();
    if (!/^G\d{2,3}$/.test(code)) throw badRequest('Kode gejala harus berformat G diikuti 2-3 angka (mis. G21).');
    const question = text(input.question, 'Pertanyaan', 300);
    const label = text(input.label, 'Label', 120);
    const explanation = text(input.explanation, 'Penjelasan', 1000);
    const isRedFlag = input.isRedFlag === true;
    const painRegion = input.painRegion ?? null;
    if (painRegion !== null && !(PAIN_REGIONS as readonly string[]).includes(painRegion)) {
      throw badRequest('Lokasi nyeri tidak dikenal.');
    }
    let categories: string[];
    if (isRedFlag) {
      categories = ['RED_FLAG'];
    } else {
      categories = [...new Set((input.complaintCategories ?? []).map((c) => String(c).toUpperCase()))];
      if (categories.length === 0) throw badRequest('Pilih minimal satu kategori keluhan untuk gejala ini.');
      const unknown = categories.find((c) => !(COMPLAINT_CATEGORIES as readonly string[]).includes(c));
      if (unknown) throw badRequest(`Kategori keluhan "${unknown}" tidak dikenal.`);
    }
    const existing = await this.db.query('SELECT 1 FROM gejala_versi WHERE versi_kb = $1 AND kode = $2', [versi, code]);
    const isNew = !existing.rows[0];
    return this.editContent(
      versi,
      actor,
      {
        aksi: isNew ? 'KB_TAMBAH_GEJALA' : 'KB_UBAH_GEJALA',
        entitas: 'gejala',
        kode: code,
        detail: `${code} ${label}${isRedFlag ? ' (red flag)' : ''}`,
      },
      async (tx) => {
        await tx.query(
          `INSERT INTO gejala_versi (versi_kb, kode, pertanyaan, label, penjelasan, is_red_flag, lokasi_nyeri, kategori_keluhan)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
           ON CONFLICT (versi_kb, kode) DO UPDATE SET pertanyaan = EXCLUDED.pertanyaan, label = EXCLUDED.label,
             penjelasan = EXCLUDED.penjelasan, is_red_flag = EXCLUDED.is_red_flag,
             lokasi_nyeri = EXCLUDED.lokasi_nyeri, kategori_keluhan = EXCLUDED.kategori_keluhan`,
          [versi, code, question, label, explanation, isRedFlag, painRegion, JSON.stringify(categories)]
        );
      }
    );
  }

  /** Ubah deskripsi, gejala terkait, dan edukasi penyakit pada draf. */
  async updateDisease(versi: number, actor: UserProfile, rawCode: string, input: DiseaseUpdateRequest): Promise<KbVersionDetail> {
    const code = rawCode.trim().toUpperCase();
    const draft = await buildKnowledgeBaseFromPg(this.db, versi);
    if (!draft.diseases.some((d) => d.code === code)) throw notFound(`Penyakit ${code} tidak ada di v${versi}.`);
    const symptomCodes = new Set(draft.symptoms.filter((s) => !s.isRedFlag).map((s) => s.code));
    const related = [...new Set((input.relatedSymptoms ?? []).map((c) => String(c).trim().toUpperCase()))];
    const badSymptom = related.find((c) => !symptomCodes.has(c));
    if (badSymptom) throw badRequest(`Gejala terkait "${badSymptom}" tidak dikenal atau merupakan red flag.`);
    if (related.length === 0) throw badRequest('Penyakit harus memiliki minimal satu gejala terkait.');
    const name = text(input.name, 'Nama penyakit', 120);
    const shortDescription = text(input.shortDescription, 'Deskripsi singkat', 600);
    const triageRange = text(input.triageRange, 'Rentang triase', 60);
    const educationDo = textList(input.educationDo, 'Yang dapat dilakukan', { min: 1 });
    const educationAvoid = textList(input.educationAvoid, 'Yang perlu dihindari');
    const educationSeeDoctor = textList(input.educationSeeDoctor, 'Segera ke dokter bila', { min: 1 });

    const extended: Record<string, unknown> = {};
    if (typeof input.overview === 'string' && input.overview.trim()) {
      extended.overview = input.overview.trim().slice(0, 2000);
    }
    if (Array.isArray(input.typicalSymptoms) && input.typicalSymptoms.length > 0) {
      extended.typicalSymptoms = textList(input.typicalSymptoms, 'Gejala khas');
    }
    if (Array.isArray(input.causesAndTriggers) && input.causesAndTriggers.length > 0) {
      extended.causesAndTriggers = textList(input.causesAndTriggers, 'Penyebab dan pemicu');
    }
    if (Array.isArray(input.emergencySigns) && input.emergencySigns.length > 0) {
      extended.emergencySigns = textList(input.emergencySigns, 'Tanda bahaya IGD');
    }
    if (Array.isArray(input.mythsVsFacts) && input.mythsVsFacts.length > 0) {
      extended.mythsVsFacts = input.mythsVsFacts
        .filter((m) => m?.myth?.trim() && m?.fact?.trim())
        .slice(0, 10)
        .map((m) => ({ myth: m.myth.trim().slice(0, 300), fact: m.fact.trim().slice(0, 400) }));
    }
    if (Array.isArray(input.references) && input.references.length > 0) {
      extended.references = textList(input.references, 'Referensi medis', { max: 12 });
    }
    const extendedJson = Object.keys(extended).length > 0 ? JSON.stringify(extended) : null;

    return this.editContent(
      versi,
      actor,
      { aksi: 'KB_UBAH_PENYAKIT', entitas: 'penyakit', kode: code, detail: `${code} ${name}: deskripsi/edukasi diperbarui` },
      async (tx) => {
        await tx.query(
          `UPDATE penyakit_versi SET nama = $3, deskripsi_singkat = $4, rentang_triase = $5, gejala_terkait = $6::jsonb,
                  edukasi_lakukan = $7::jsonb, edukasi_hindari = $8::jsonb, edukasi_ke_dokter = $9::jsonb,
                  edukasi_lanjutan = COALESCE($10::jsonb, edukasi_lanjutan)
           WHERE versi_kb = $1 AND kode = $2`,
          [
            versi,
            code,
            name,
            shortDescription,
            triageRange,
            JSON.stringify(related),
            JSON.stringify(educationDo),
            JSON.stringify(educationAvoid),
            JSON.stringify(educationSeeDoctor),
            extendedJson,
          ]
        );
      }
    );
  }

  /** Tambah/ubah modul panduan edukasi praktis non-obat (EDU01, ...) yang tersinkron ke Tab Edukasi Android. */
  async upsertEducationGuide(
    versi: number,
    actor: UserProfile,
    rawCode: string,
    input: EducationGuideUpsertRequest
  ): Promise<KbVersionDetail> {
    const code = rawCode.trim().toUpperCase();
    if (!/^EDU\d{2,3}$/.test(code)) {
      throw badRequest('Kode panduan edukasi harus berformat EDU diikuti 2-3 angka (contoh: EDU01).');
    }
    const allowedCategories = new Set(['DISEASE', 'SAFETY', 'NUTRITION', 'PRACTICAL']);
    const category = String(input.category || 'PRACTICAL').trim().toUpperCase();
    if (!allowedCategories.has(category)) {
      throw badRequest('Kategori panduan harus salah satu dari DISEASE, SAFETY, NUTRITION, atau PRACTICAL.');
    }
    const badgeLabel = text(input.badgeLabel, 'Label kategori', 60);
    const title = text(input.title, 'Judul panduan', 140);
    const shortDescription = text(input.shortDescription, 'Ringkasan panduan', 500);
    const readMinutes = Math.max(1, Math.min(30, Math.round(Number(input.readMinutes) || 3)));
    if (!Array.isArray(input.sections) || input.sections.length === 0) {
      throw badRequest('Panduan edukasi wajib memiliki minimal 1 bagian isi.');
    }
    const sections = input.sections.slice(0, 10).map((sec, idx) => ({
      heading: text(sec.heading, `Judul bagian #${idx + 1}`, 120),
      summary: sec.summary?.trim() ? sec.summary.trim().slice(0, 500) : null,
      points: textList(sec.points, `Poin bagian #${idx + 1}`, { min: 1, max: 12 }),
    }));
    const references =
      Array.isArray(input.references) && input.references.length > 0
        ? textList(input.references, 'Referensi panduan', { max: 10 })
        : undefined;
    const mythsVsFacts =
      Array.isArray(input.mythsVsFacts) && input.mythsVsFacts.length > 0
        ? input.mythsVsFacts
            .filter((m) => m?.myth?.trim() && m?.fact?.trim())
            .slice(0, 8)
            .map((m) => ({ myth: m.myth.trim().slice(0, 300), fact: m.fact.trim().slice(0, 400) }))
        : undefined;

    const guide: EducationGuideDef = {
      code,
      category,
      badgeLabel,
      title,
      shortDescription,
      readMinutes,
      sections,
      ...(mythsVsFacts && mythsVsFacts.length > 0 ? { mythsVsFacts } : {}),
      ...(references && references.length > 0 ? { references } : {}),
    };

    return this.editContent(
      versi,
      actor,
      { aksi: 'KB_UBAH_PANDUAN', entitas: 'panduan_edukasi', kode: code, detail: `${code} ${title}` },
      async (tx) => {
        const cur = await tx.query<{ panduan_edukasi: EducationGuideDef[] | null }>(
          'SELECT panduan_edukasi FROM versi_kb WHERE versi = $1',
          [versi]
        );
        const list = Array.isArray(cur.rows[0]?.panduan_edukasi) ? [...cur.rows[0].panduan_edukasi] : [];
        const idx = list.findIndex((g) => g.code === code);
        if (idx >= 0) list[idx] = guide;
        else list.push(guide);
        list.sort((a, b) => a.code.localeCompare(b.code, 'id', { numeric: true }));
        await tx.query('UPDATE versi_kb SET panduan_edukasi = $2::jsonb WHERE versi = $1', [
          versi,
          JSON.stringify(list),
        ]);
      }
    );
  }

  /** Hapus modul panduan edukasi praktis dari draf KB. */
  async deleteEducationGuide(versi: number, actor: UserProfile, rawCode: string): Promise<KbVersionDetail> {
    const code = rawCode.trim().toUpperCase();
    return this.editContent(
      versi,
      actor,
      { aksi: 'KB_HAPUS_PANDUAN', entitas: 'panduan_edukasi', kode: code, detail: `Panduan ${code} dihapus dari draf v${versi}` },
      async (tx) => {
        const cur = await tx.query<{ panduan_edukasi: EducationGuideDef[] | null }>(
          'SELECT panduan_edukasi FROM versi_kb WHERE versi = $1',
          [versi]
        );
        const list = Array.isArray(cur.rows[0]?.panduan_edukasi) ? cur.rows[0].panduan_edukasi : [];
        const next = list.filter((g) => g.code !== code);
        if (next.length === list.length) throw notFound(`Panduan ${code} tidak ditemukan di v${versi}.`);
        await tx.query('UPDATE versi_kb SET panduan_edukasi = $2::jsonb WHERE versi = $1', [
          versi,
          JSON.stringify(next),
        ]);
      }
    );
  }

  /** Ubah teks rekomendasi, batas waktu, larangan, dan jam pengingat tingkat triase. Kode & warna tetap. */
  async updateTriage(versi: number, actor: UserProfile, rawCode: string, input: TriageUpdateRequest): Promise<KbVersionDetail> {
    const code = rawCode.trim().toUpperCase();
    if (!['T1', 'T2', 'T3'].includes(code)) throw notFound(`Tingkat triase ${code} tidak dikenal.`);
    const name = text(input.name, 'Nama tingkat triase', 80);
    const timeframe = text(input.timeframe, 'Batas waktu', 120);
    const recommendation = text(input.recommendation, 'Rekomendasi', 600);
    const dontList = textList(input.dontList, 'Daftar larangan', { min: code === 'T1' ? 1 : 0 });
    const reminder = input.reminderHours ?? null;
    if (code === 'T1' && reminder !== null) {
      throw badRequest('T1 (gawat darurat) tidak boleh memakai pengingat: pasien harus segera ke IGD.');
    }
    if (reminder !== null && (!Number.isInteger(reminder) || reminder < 1 || reminder > 168)) {
      throw badRequest('Jam pengingat harus bilangan bulat 1-168 atau kosong.');
    }
    return this.editContent(
      versi,
      actor,
      { aksi: 'KB_UBAH_TRIASE', entitas: 'tingkat_triase', kode: code, detail: `${code} ${name}: ${timeframe}` },
      async (tx) => {
        const upd = await tx.query(
          `UPDATE triase_versi SET nama = $3, batas_waktu = $4, rekomendasi = $5, pengingat_jam = $6, daftar_jangan = $7::jsonb
           WHERE versi_kb = $1 AND kode = $2`,
          [versi, code, name, timeframe, recommendation, reminder, JSON.stringify(dontList)]
        );
        if (!upd.rowCount) throw notFound(`Tingkat triase ${code} tidak ada di v${versi}.`);
      }
    );
  }

  /**
   * Ubah fakta konteks. Untuk F01 (durasi) pakar mengatur pilihan cepat ambang durasi;
   * ambang yang dipakai inferensi tetap berada di premis aturan F01.
   */
  async updateContextFact(
    versi: number,
    actor: UserProfile,
    rawCode: string,
    input: ContextFactUpdateRequest
  ): Promise<KbVersionDetail> {
    const code = rawCode.trim().toUpperCase();
    const draft = await buildKnowledgeBaseFromPg(this.db, versi);
    const facts = (draft.contextFacts ?? []).map((f) => ({ ...f }));
    const fact = facts.find((f) => f.code === code);
    if (!fact) throw notFound(`Fakta konteks ${code} tidak ada di v${versi}.`);
    fact.label = text(input.label, 'Label', 120);
    if (input.description !== undefined) {
      const d = typeof input.description === 'string' ? input.description.trim() : '';
      if (d.length > 600) throw badRequest('Deskripsi maksimal 600 karakter.');
      if (d) fact.description = d;
      else delete fact.description;
    }
    if (input.quickChips !== undefined) {
      if (fact.type !== 'INTEGER') throw badRequest(`Fakta ${code} bukan angka sehingga tidak memakai pilihan cepat.`);
      const chips = input.quickChips;
      if (!Array.isArray(chips) || chips.length < 2 || chips.length > 6) {
        throw badRequest('Pilihan cepat durasi harus 2-6 pilihan.');
      }
      const min = fact.min ?? 0;
      const max = fact.max ?? 365;
      fact.quickChips = chips.map((c, i) => {
        const value = Number(c?.value);
        if (!Number.isInteger(value) || value < min || value > max) {
          throw badRequest(`Pilihan #${i + 1}: nilai harus bilangan bulat ${min}-${max}.`);
        }
        return { label: text(c?.label, `Pilihan #${i + 1}: label`, 40), value };
      });
      for (let i = 1; i < fact.quickChips.length; i++) {
        if (fact.quickChips[i].value <= fact.quickChips[i - 1].value) {
          throw badRequest('Nilai pilihan cepat harus urut naik tanpa nilai yang sama.');
        }
      }
    }
    const chipsText = fact.quickChips?.map((c) => `${c.label}=${c.value}`).join(', ');
    return this.editContent(
      versi,
      actor,
      {
        aksi: 'KB_UBAH_FAKTA_KONTEKS',
        entitas: 'fakta_konteks',
        kode: code,
        detail: `${code} ${fact.label}${chipsText ? ` [${chipsText}]` : ''}`,
      },
      async (tx) => {
        await tx.query('UPDATE versi_kb SET fakta_konteks = $2::jsonb WHERE versi = $1', [versi, JSON.stringify(facts)]);
      }
    );
  }

  /** Selaraskan registri kode global dengan versi yang dipublikasikan (dipakai FK & tampilan riwayat). */
  private async syncRegistry(tx: PgDatabase, versi: number): Promise<void> {
    await tx.query(
      `INSERT INTO tingkat_triase (kode, nama, warna_hex, bg_hex, batas_waktu, rekomendasi, pengingat_jam, daftar_jangan)
       SELECT kode, nama, warna_hex, bg_hex, batas_waktu, rekomendasi, pengingat_jam, daftar_jangan
       FROM triase_versi WHERE versi_kb = $1
       ON CONFLICT (kode) DO UPDATE SET nama = EXCLUDED.nama, warna_hex = EXCLUDED.warna_hex, bg_hex = EXCLUDED.bg_hex,
         batas_waktu = EXCLUDED.batas_waktu, rekomendasi = EXCLUDED.rekomendasi,
         pengingat_jam = EXCLUDED.pengingat_jam, daftar_jangan = EXCLUDED.daftar_jangan`,
      [versi]
    );
    await tx.query(
      `INSERT INTO penyakit (kode, nama, deskripsi_singkat, rentang_triase, gejala_terkait,
                             edukasi_lakukan, edukasi_hindari, edukasi_ke_dokter)
       SELECT kode, nama, deskripsi_singkat, rentang_triase, gejala_terkait,
              edukasi_lakukan, edukasi_hindari, edukasi_ke_dokter
       FROM penyakit_versi WHERE versi_kb = $1
       ON CONFLICT (kode) DO UPDATE SET nama = EXCLUDED.nama, deskripsi_singkat = EXCLUDED.deskripsi_singkat,
         rentang_triase = EXCLUDED.rentang_triase, gejala_terkait = EXCLUDED.gejala_terkait,
         edukasi_lakukan = EXCLUDED.edukasi_lakukan, edukasi_hindari = EXCLUDED.edukasi_hindari,
         edukasi_ke_dokter = EXCLUDED.edukasi_ke_dokter`,
      [versi]
    );
    await tx.query(
      `INSERT INTO gejala (kode, pertanyaan, label, penjelasan, is_red_flag, lokasi_nyeri, kategori_keluhan)
       SELECT kode, pertanyaan, label, penjelasan, is_red_flag, lokasi_nyeri, kategori_keluhan
       FROM gejala_versi WHERE versi_kb = $1
       ON CONFLICT (kode) DO UPDATE SET pertanyaan = EXCLUDED.pertanyaan, label = EXCLUDED.label,
         penjelasan = EXCLUDED.penjelasan, is_red_flag = EXCLUDED.is_red_flag,
         lokasi_nyeri = EXCLUDED.lokasi_nyeri, kategori_keluhan = EXCLUDED.kategori_keluhan`,
      [versi]
    );
  }

  async publish(versi: number, admin: UserProfile): Promise<KbVersionMeta> {
    const row = await this.getVersionRow(versi);
    if (row.status !== 'VALIDATED') {
      throw conflict('Versi harus berstatus VALIDATED (lulus uji regresi & divalidasi dokter) sebelum dipublikasikan.');
    }
    if (!row.uji_regresi_lulus) throw conflict('Uji regresi versi ini belum lulus.');
    // Pengaman ganda: jalankan ulang regresi tepat sebelum publikasi.
    const recheck = runRegressionSuite(await buildKnowledgeBaseFromPg(this.db, versi));
    if (!recheck.passed) {
      throw new HttpError(409, 'Uji regresi ulang sebelum publikasi gagal. Publikasi dibatalkan.', {
        redFlagSensitivity: recheck.redFlagSensitivity,
        triageAccuracy: recheck.triageAccuracy,
      });
    }
    await this.db.transaction(async (tx) => {
      await tx.query(`UPDATE versi_kb SET status = 'ARCHIVED', updated_at = NOW() WHERE status = 'PUBLISHED'`);
      await tx.query(
        `UPDATE versi_kb SET status = 'PUBLISHED', published_by = $2, updated_at = NOW() WHERE versi = $1`,
        [versi, admin.id]
      );
      await this.syncRegistry(tx, versi);
      await writeAuditLog(tx, {
        userId: admin.id,
        peran: admin.peran,
        aksi: 'KB_PUBLIKASI',
        entitas: 'versi_kb',
        entitasId: versi,
        detail: `v${versi} dipublikasikan; versi sebelumnya diarsipkan`,
      });
    });
    await this.reload();
    return toMeta(await this.getVersionRow(versi));
  }
}
