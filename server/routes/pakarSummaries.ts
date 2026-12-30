import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { PgDatabase } from '../db/client';
import type { ScreeningClinicalMetadata, ShareOptions } from '../../shared/api';
import type { TriageCode } from '../../shared/types';
import { cleanTechnicalCodes, complaintHumanLabel } from '../../shared/clinicalLabels';
import { writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, HttpError, notFound, parseIntParam, requireUser, toIso, toIsoOrNull } from '../lib/http';
import { createNotification } from '../services/notificationService';

export type PakarReviewStatus = 'Baru' | 'Ditinjau';

export interface PakarSymptomAnswer {
  kode: string;
  label: string;
  jawaban: string;
  isRedFlag?: boolean;
  isPositif?: boolean;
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
  pasienNama: string;
  usiaTahun: number | null;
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
  jumlahDibuka: number;
  kelompokRentan?: boolean;
  adaTandaBahaya?: boolean;
  menungguMenit?: number;
}

export interface PakarSummaryDetail extends PakarSummaryItem {
  opsiData: ShareOptions;
  riwayatAlergi: string | null;
  lokasiNyeri: string | null;
  jamMakanTerakhir: string | null;
  cfDugaanAkhir: number | null;
  metadataKlinis: ScreeningClinicalMetadata | null;
  jawabanGejala: PakarSymptomAnswer[];
  faktaKontekstual: {
    durasiHari: number;
    durasiLabel: string;
    kelompokRentan: string;
    tandaWaspada: string;
    adaTandaWaspada: boolean;
  } | null;
  jejakAturan: PakarRuleTrace[];
  catatanDokter: string | null;
  catatanOlehNama: string | null;
  catatanWaktu: string | null;
}

export interface PakarSummaryStats {
  totalAktif: number;
  baruCount: number;
  t1BaruCount: number;
  t2BaruCount?: number;
  t3BaruCount?: number;
  ditinjauCount: number;
}

export interface PakarSummaryListResponse {
  items: PakarSummaryItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  stats: PakarSummaryStats;
}

interface RealShareRow {
  id: number;
  sesi_id: number;
  pasien_id: number;
  dokter_id: number | null;
  token_akses: string;
  opsi_data: ShareOptions | null;
  persetujuan_waktu: Date | string;
  kedaluwarsa: Date | string;
  dicabut_pada: Date | string | null;
  jumlah_dibuka: number;
  catatan_dokter: string | null;
  catatan_oleh_nama: string | null;
  catatan_waktu: Date | string | null;
  pasien_nama: string;
  pasien_tahun_lahir: number | null;
  pasien_riwayat_alergi: string | null;
  keluhan_utama: string;
  durasi_hari: number;
  kelompok_rentan: boolean;
  tanda_waspada: boolean;
  is_red_flag: boolean;
  alasan_red_flag: string | null;
  lokasi_nyeri: string | null;
  jam_makan_terakhir: string | null;
  cf_dugaan_akhir: number | null;
  metadata_klinis: ScreeningClinicalMetadata | null;
  kode_triase: TriageCode;
  triase_nama: string;
  dugaan_utama: string | null;
  dugaan_nama: string | null;
  sesi_created_at: Date | string;
}

const REAL_SHARE_SELECT = `
  SELECT b.id, b.sesi_id, b.pasien_id, b.dokter_id, b.token_akses, b.opsi_data,
         b.persetujuan_waktu, b.kedaluwarsa, b.dicabut_pada, b.jumlah_dibuka,
         b.catatan_dokter, b.catatan_waktu, ud.nama AS catatan_oleh_nama,
         up.nama AS pasien_nama, up.tahun_lahir AS pasien_tahun_lahir, up.riwayat_alergi AS pasien_riwayat_alergi,
         s.keluhan_utama, s.durasi_hari, s.kelompok_rentan, s.tanda_waspada,
         s.is_red_flag, s.alasan_red_flag, s.lokasi_nyeri, s.jam_makan_terakhir,
         s.cf_dugaan_akhir, s.metadata_klinis,
         s.kode_triase, t.nama AS triase_nama, s.dugaan_utama, p.nama AS dugaan_nama,
         s.created_at AS sesi_created_at
  FROM berbagi_hasil b
  JOIN sesi_skrining s ON s.id = b.sesi_id
  JOIN users up ON up.id = b.pasien_id
  JOIN tingkat_triase t ON t.kode = s.kode_triase
  LEFT JOIN penyakit p ON p.kode = s.dugaan_utama
  LEFT JOIN users ud ON ud.id = b.catatan_dokter_oleh`;

function ageFromBirthYear(birthYear: number | null): number | null {
  if (!birthYear || !Number.isFinite(birthYear)) return null;
  return Math.max(0, new Date().getFullYear() - birthYear);
}

function normalizeOptions(raw: ShareOptions | null): ShareOptions {
  return {
    jawaban: raw?.jawaban !== false,
    jejakAturan: raw?.jejakAturan !== false,
    konteks: raw?.konteks !== false,
  };
}

function mapSummaryItem(r: RealShareRow, ruleCodes: string[]): PakarSummaryItem {
  const now = Date.now();
  const expMs = new Date(r.kedaluwarsa).getTime();
  const isRevoked = Boolean(r.dicabut_pada);
  const diffMs = expMs - now;
  const remainingDays = isRevoked || diffMs <= 0 ? 0 : Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  const isExpired = isRevoked || remainingDays <= 0;
  const menungguMenit = Math.max(
    0,
    Math.round((now - new Date(r.persetujuan_waktu).getTime()) / 60000)
  );
  const dugaanLabel = r.dugaan_nama
    ? cleanTechnicalCodes(r.dugaan_nama)
    : r.is_red_flag
      ? 'Tanda Bahaya Darurat'
      : 'Tidak spesifik (Pemantauan)';

  return {
    id: Number(r.id),
    kode: r.token_akses,
    pasienNama: r.pasien_nama,
    usiaTahun: ageFromBirthYear(r.pasien_tahun_lahir),
    tanggal: toIso(r.sesi_created_at),
    keluhanUtama: complaintHumanLabel(r.keluhan_utama),
    kodeTriase: r.kode_triase,
    labelTriase: r.triase_nama,
    dugaanUtama: dugaanLabel,
    aturanAktif: ruleCodes,
    status: r.catatan_dokter ? 'Ditinjau' : 'Baru',
    sisaHariAkses: remainingDays,
    isExpired,
    alasanKedaluwarsa: isRevoked ? 'revoked' : remainingDays <= 0 ? 'expired' : null,
    kedaluwarsa: toIso(r.kedaluwarsa),
    jumlahDibuka: Number(r.jumlah_dibuka ?? 0),
    kelompokRentan: Boolean(r.kelompok_rentan),
    adaTandaBahaya: Boolean(r.is_red_flag),
    menungguMenit,
  };
}

async function requireVerifiedPakar(db: PgDatabase, headers: Record<string, string | undefined>) {
  const pakar = await requireUser(db, headers, { roles: ['dokter'] });
  if (pakar.statusVerifikasi !== 'VERIFIED') {
    throw new HttpError(403, 'Akses Dashboard Pakar hanya tersedia bagi dokter dengan STR Terverifikasi.');
  }
  return pakar;
}

async function buildDetailFromRow(db: PgDatabase, r: RealShareRow): Promise<PakarSummaryDetail> {
  const opts = normalizeOptions(r.opsi_data);

  const [answersRes, rulesRes] = await Promise.all([
    opts.jawaban
      ? db.query<{ kode_gejala: string; label: string; jawaban: boolean; is_red_flag: boolean }>(
          `SELECT j.kode_gejala, g.label, j.jawaban, g.is_red_flag
           FROM jawaban_skrining j
           JOIN gejala g ON g.kode = j.kode_gejala
           WHERE j.sesi_id = $1
           ORDER BY j.urutan ASC`,
          [r.sesi_id]
        )
      : Promise.resolve({ rows: [] }),
    opts.jejakAturan
      ? db.query<{ kode_aturan: string; label_konklusi: string; penjelasan: string; prioritas: number }>(
          `SELECT kode_aturan, label_konklusi, penjelasan, prioritas
           FROM jejak_inferensi
           WHERE sesi_id = $1
           ORDER BY urutan ASC`,
          [r.sesi_id]
        )
      : Promise.resolve({ rows: [] }),
  ]);

  const ruleCodes = rulesRes.rows.map((x) => x.kode_aturan);
  const base = mapSummaryItem(r, ruleCodes);
  const durasiHari = Number(r.durasi_hari ?? 0);

  return {
    ...base,
    opsiData: opts,
    riwayatAlergi: opts.konteks ? r.pasien_riwayat_alergi ?? null : null,
    lokasiNyeri: opts.konteks ? r.lokasi_nyeri ?? null : null,
    jamMakanTerakhir: opts.konteks ? r.jam_makan_terakhir ?? null : null,
    cfDugaanAkhir: r.cf_dugaan_akhir !== null && r.cf_dugaan_akhir !== undefined ? Number(r.cf_dugaan_akhir) : null,
    metadataKlinis: opts.konteks ? r.metadata_klinis ?? null : null,
    jawabanGejala: answersRes.rows.map((a) => {
      const richLabel = r.metadata_klinis?.rawAnswers?.[a.kode_gejala]?.label;
      return {
        kode: a.kode_gejala,
        label: cleanTechnicalCodes(a.label),
        jawaban: richLabel ? cleanTechnicalCodes(richLabel) : a.jawaban ? 'Ya' : 'Tidak',
        isRedFlag: Boolean(a.is_red_flag),
        isPositif: Boolean(a.jawaban),
      };
    }),
    faktaKontekstual: opts.konteks
      ? {
          durasiHari,
          durasiLabel: durasiHari > 0 ? `${durasiHari} hari` : '< 1 hari',
          kelompokRentan: r.kelompok_rentan ? 'Termasuk kelompok rentan' : 'Tidak termasuk kelompok rentan',
          tandaWaspada: r.tanda_waspada
            ? r.alasan_red_flag || 'Tanda waspada atau bahaya terdeteksi'
            : 'Tidak ditemukan',
          adaTandaWaspada: Boolean(r.tanda_waspada || r.is_red_flag),
        }
      : null,
    jejakAturan: rulesRes.rows.map((x) => ({
      kode: `Aturan ${x.kode_aturan}`,
      judul: x.label_konklusi,
      alasan: x.penjelasan,
      prioritas: Number(x.prioritas),
    })),
    catatanDokter: r.catatan_dokter ?? null,
    catatanOlehNama: r.catatan_oleh_nama ?? null,
    catatanWaktu: toIsoOrNull(r.catatan_waktu ?? null),
  };
}

function assertShareAccessible(r: RealShareRow, pakarId: number): void {
  if (r.dicabut_pada) {
    throw new HttpError(410, 'Akses ringkasan ini telah dicabut oleh pasien.');
  }
  if (new Date(r.kedaluwarsa).getTime() <= Date.now()) {
    throw new HttpError(410, 'Masa berlaku tautan berbagi sudah kedaluwarsa.');
  }
  if (r.dokter_id !== null && Number(r.dokter_id) !== pakarId) {
    throw new HttpError(403, 'Ringkasan skrining ini dibagikan khusus untuk dokter lain.');
  }
}

/**
 * Integrasi nyata Dashboard Ahli Pakar <-> Aplikasi Android:
 * Membaca kiriman langsung dari tabel berbagi_hasil, mendukung buka lewat kode SCR-/HLO-,
 * dan mengirim notifikasi DOCTOR_NOTE ke HP pasien setiap kali catatan dokter disimpan.
 */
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
    const id = parseIntParam(params.id, 'ID ringkasan');
    const catatan = body.catatan.trim();
    if (catatan.length < 2) throw badRequest('Catatan tindak lanjut minimal 2 karakter.');
    if (catatan.length > 2000) throw badRequest('Catatan tindak lanjut maksimal 2000 karakter.');

    const res = await db.query<RealShareRow>(`${REAL_SHARE_SELECT} WHERE b.id = $1`, [id]);
    const existing = res.rows[0];
    if (!existing) throw notFound('Ringkasan skrining tidak ditemukan.');
    assertShareAccessible(existing, pakar.id);

    await db.transaction(async (tx) => {
      await tx.query(
        `UPDATE berbagi_hasil
         SET catatan_dokter = $2, catatan_dokter_oleh = $3, catatan_waktu = NOW(),
             dokter_id = COALESCE(dokter_id, $3)
         WHERE id = $1`,
        [id, catatan, pakar.id]
      );

      await createNotification(tx, {
        userId: existing.pasien_id,
        tipe: 'DOCTOR_NOTE',
        judul: `Catatan baru dari ${pakar.nama}`,
        pesan: catatan.length > 140 ? `${catatan.slice(0, 137)}...` : catatan,
        sessionId: existing.sesi_id,
      });

      await writeAuditLog(tx, {
        userId: pakar.id,
        peran: pakar.peran,
        aksi: 'Menyimpan Catatan Tindak Lanjut',
        entitas: `Ringkasan Skrining ${existing.token_akses}`,
        entitasId: id,
        detail: `Pelaku: ${pakar.nama}. Catatan tindak lanjut (${existing.kode_triase}) tersimpan dan notifikasi terkirim ke pasien`,
        ip: clientIp(headers),
      });
    });

    const refreshed = (await db.query<RealShareRow>(`${REAL_SHARE_SELECT} WHERE b.id = $1`, [id])).rows[0];
    return {
      ok: true as const,
      detail: await buildDetailFromRow(db, refreshed),
      message: 'Catatan tindak lanjut tersimpan dan notifikasi telah dikirim ke aplikasi pasien.',
    };
  };

  return new Elysia({ prefix: '/api/pakar/summaries' })
    .get('/', async ({ headers, query }): Promise<PakarSummaryListResponse> => {
      const pakar = await requireVerifiedPakar(db, headers);

      const statusParam = typeof query.status === 'string' ? query.status.trim() : 'semua';
      const triageParam = typeof query.triage === 'string' ? query.triage.trim().toUpperCase() : 'SEMUA';
      const q = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';
      const sortAsc = String(query.sort ?? 'tanggal_desc').toLowerCase() === 'tanggal_asc';
      const pageSize = Math.max(1, Math.min(50, Number(query.pageSize) || 6));
      const requestedPage = Math.max(1, Number(query.page) || 1);

      const orderSql = sortAsc
        ? 's.created_at ASC, b.id ASC'
        : '(b.dicabut_pada IS NULL AND b.kedaluwarsa > NOW()) DESC, s.kode_triase ASC, b.id DESC';

      const { rows } = await db.query<RealShareRow>(
        `${REAL_SHARE_SELECT}
         WHERE b.dokter_id = $1
         ORDER BY ${orderSql}`,
        [pakar.id]
      );

      const sessionIds = Array.from(new Set(rows.map((r) => r.sesi_id)));
      const rulesBySession = new Map<number, string[]>();
      if (sessionIds.length > 0) {
        const traces = await db.query<{ sesi_id: number; kode_aturan: string }>(
          'SELECT sesi_id, kode_aturan FROM jejak_inferensi WHERE sesi_id = ANY($1::int[]) ORDER BY urutan ASC',
          [sessionIds]
        );
        for (const tr of traces.rows) {
          const list = rulesBySession.get(tr.sesi_id) ?? [];
          list.push(tr.kode_aturan);
          rulesBySession.set(tr.sesi_id, list);
        }
      }

      const allItems = rows.map((r) => mapSummaryItem(r, rulesBySession.get(r.sesi_id) ?? []));
      const activeItems = allItems.filter((item) => !item.isExpired);
      const stats: PakarSummaryStats = {
        totalAktif: activeItems.length,
        baruCount: activeItems.filter((item) => item.status === 'Baru').length,
        t1BaruCount: activeItems.filter((item) => item.status === 'Baru' && item.kodeTriase === 'T1').length,
        t2BaruCount: activeItems.filter((item) => item.status === 'Baru' && item.kodeTriase === 'T2').length,
        t3BaruCount: activeItems.filter((item) => item.status === 'Baru' && item.kodeTriase === 'T3').length,
        ditinjauCount: activeItems.filter((item) => item.status === 'Ditinjau').length,
      };
      let items = allItems;

      if (statusParam === 'Baru' || statusParam === 'Ditinjau') {
        items = items.filter((item) => item.status === statusParam);
      }

      if (triageParam === 'T1' || triageParam === 'T2' || triageParam === 'T3') {
        items = items.filter((item) => item.kodeTriase === triageParam);
      }

      if (q) {
        items = items.filter(
          (item) =>
            item.kode.toLowerCase().includes(q) ||
            item.pasienNama.toLowerCase().includes(q) ||
            item.keluhanUtama.toLowerCase().includes(q) ||
            item.kodeTriase.toLowerCase().includes(q) ||
            item.labelTriase.toLowerCase().includes(q) ||
            item.dugaanUtama.toLowerCase().includes(q) ||
            item.aturanAktif.some((code) => code.toLowerCase().includes(q)) ||
            (item.usiaTahun !== null && `${item.usiaTahun} tahun`.includes(q)) ||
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
        stats,
      };
    })
    .post(
      '/open-code',
      async ({ headers, body }) => {
        const pakar = await requireVerifiedPakar(db, headers);
        const token = body.kode.trim();
        if (!token) throw badRequest('Masukkan kode berbagi dari pasien (contoh: SCR-...).');

        const { rows } = await db.query<RealShareRow>(
          `${REAL_SHARE_SELECT} WHERE UPPER(b.token_akses) = UPPER($1) LIMIT 1`,
          [token]
        );
        const row = rows[0];
        if (!row) {
          throw notFound('Kode berbagi tidak ditemukan. Periksa kembali kode yang diberikan pasien.');
        }
        assertShareAccessible(row, pakar.id);

        await db.transaction(async (tx) => {
          await tx.query(
            `UPDATE berbagi_hasil
             SET dokter_id = COALESCE(dokter_id, $2), jumlah_dibuka = jumlah_dibuka + 1, terakhir_dibuka_dokter = NOW()
             WHERE id = $1`,
            [row.id, pakar.id]
          );
          await writeAuditLog(tx, {
            userId: pakar.id,
            peran: pakar.peran,
            aksi: 'BERBAGI_DIBUKA',
            entitas: 'berbagi_hasil',
            entitasId: row.id,
            detail: `Pakar membuka ringkasan sesi #${row.sesi_id} lewat kode ${row.token_akses}`,
            ip: clientIp(headers),
          });
        });

        const refreshed = (await db.query<RealShareRow>(`${REAL_SHARE_SELECT} WHERE b.id = $1`, [row.id])).rows[0];
        return {
          ok: true as const,
          detail: await buildDetailFromRow(db, refreshed),
        };
      },
      { body: t.Object({ kode: t.String() }) }
    )
    .get('/:id', async ({ headers, params }): Promise<PakarSummaryDetail> => {
      const pakar = await requireVerifiedPakar(db, headers);
      const id = parseIntParam(params.id, 'ID ringkasan');
      const { rows } = await db.query<RealShareRow>(`${REAL_SHARE_SELECT} WHERE b.id = $1`, [id]);
      const row = rows[0];
      if (!row) throw notFound('Ringkasan skrining tidak ditemukan.');
      assertShareAccessible(row, pakar.id);

      await db.query(
        `UPDATE berbagi_hasil
         SET jumlah_dibuka = jumlah_dibuka + 1, terakhir_dibuka_dokter = NOW()
         WHERE id = $1`,
        [row.id]
      );
      await writeAuditLog(db, {
        userId: pakar.id,
        peran: pakar.peran,
        aksi: 'BERBAGI_DIBUKA',
        entitas: 'berbagi_hasil',
        entitasId: row.id,
        detail: `Pakar membuka detail ringkasan sesi #${row.sesi_id}`,
        ip: clientIp(headers),
      });

      const refreshed = (await db.query<RealShareRow>(`${REAL_SHARE_SELECT} WHERE b.id = $1`, [id])).rows[0];
      return buildDetailFromRow(db, refreshed);
    })
    .post('/:id/note', handleSaveNote, {
      body: t.Object({ catatan: t.String() }),
    })
    .patch('/:id/note', handleSaveNote, {
      body: t.Object({ catatan: t.String() }),
    });
};
