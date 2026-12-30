import { Elysia } from 'elysia';
import type { AppContext } from '../context';
import type { PgDatabase } from '../db/client';
import type { ScreeningClinicalMetadata } from '../../shared/api';
import type { KbStatus, TriageCode } from '../../shared/types';
import {
  cleanTechnicalCodes,
  complaintHumanLabel,
  painLocationHumanLabel,
} from '../../shared/clinicalLabels';
import { MOBILE_DEFAULT_EDUCATION_GUIDES } from '../../shared/mobileEducationPreset';
import { HttpError, requireUser, toIso } from '../lib/http';
import { normalizeAuditActionLabel } from './adminAuditLog';

export type PakarUrgencyKey = 'darurat' | 'konsultasi' | 'mandiri';

export interface PakarPriorityCase {
  id: number;
  kode: string;
  pasienNama: string;
  usiaTahun: number | null;
  keluhanUtama: string;
  urgensi: PakarUrgencyKey;
  labelPenanganan: string;
  dugaanUtama: string;
  menungguMenit: number;
  sisaJamAkses: number;
  kelompokRentan: boolean;
  adaTandaBahaya: boolean;
  alasanBahaya: string | null;
  lewatiPertanyaan: boolean;
}

export interface PakarDailyTrendPoint {
  tanggal: string;
  labelHari: string;
  total: number;
  darurat: number;
  konsultasi: number;
  mandiri: number;
}

export interface PakarClinicalOverview {
  antrean: {
    totalAktif: number;
    belumDitinjau: number;
    sudahDitinjau: number;
    gawatDaruratBaru: number;
    konsultasiBaru: number;
    mandiriBaru: number;
    tingkatPenyelesaianPersen: number;
    rataRataResponMenit: number | null;
    akanKedaluwarsa24Jam: number;
    prioritasTeratas: PakarPriorityCase[];
  };
  populasi: {
    totalSkrining: number;
    skriningHariIni: number;
    skrining7Hari: number;
    skrining7HariSebelumnya: number;
    tren7HariPersen: number;
    persentaseTandaBahaya: number;
    kasusBahaya7Hari: number;
    persentaseKelompokRentan: number;
    rataRataDurasiDetik: number;
    kasusLewatiSetelahBahaya: number;
    trenHarian: PakarDailyTrendPoint[];
    distribusiPenanganan: {
      darurat: { jumlah: number; persen: number };
      konsultasi: { jumlah: number; persen: number };
      mandiri: { jumlah: number; persen: number };
    };
    distribusiKeluhan: Array<{ label: string; jumlah: number; persen: number }>;
    distribusiDugaan: Array<{
      nama: string;
      jumlah: number;
      persen: number;
      rataKeyakinanPersen: number | null;
    }>;
    tandaBahayaTersering: Array<{ label: string; jumlah: number; persenDariBahaya: number }>;
    gejalaTersering: Array<{ label: string; jumlah: number; persen: number }>;
    lokasiNyeriTersering: Array<{ label: string; jumlah: number; persen: number }>;
    aturanTersering: Array<{ label: string; jenisLabel: string; jumlah: number; persen: number }>;
  };
  tataKelola: {
    versiAktif: number;
    terakhirDiperbarui: string;
    jumlahPertanyaan: number;
    jumlahTandaBahaya: number;
    jumlahAturan: number;
    jumlahPanduanEdukasi: number;
    jumlahJalurAktif: number;
    sensitivitasAktif: number | null;
    ketepatanAktif: number | null;
    drafTerbuka: {
      versi: number;
      status: KbStatus;
      ujiKeamananLulus: boolean;
      sensitivitasBahaya: number | null;
      ketepatanPenanganan: number | null;
      butuhValidasiSaya: boolean;
      sayaPenyusun: boolean;
      catatanRevisiAdmin: string | null;
      penyusun: string[];
    } | null;
    riwayatVersi: Array<{
      versi: number;
      status: KbStatus;
      catatan: string | null;
      catatanRevisiAdmin: string | null;
      ujiKeamananLulus: boolean;
      sensitivitasBahaya: number | null;
      ketepatanPenanganan: number | null;
      jumlahAturan: number;
      penyusun: string[];
      validatorNama: string | null;
      penerbitNama: string | null;
      sayaPenyusun: boolean;
      butuhValidasiSaya: boolean;
      diperbaruiPada: string;
    }>;
  };
  kontribusiSaya: {
    jumlahVersiDisusun: number;
    jumlahValidasiSelesai: number;
    totalAktivitas: number;
    terakhirAktif: string | null;
  };
  aktivitasTerbaru: Array<{
    id: number;
    waktu: string;
    aksi: string;
    ringkasan: string;
  }>;
  updatedAt: string;
}

interface ShareQueueRow {
  id: number;
  token_akses: string;
  persetujuan_waktu: Date | string;
  kedaluwarsa: Date | string;
  catatan_dokter: string | null;
  catatan_waktu: Date | string | null;
  pasien_nama: string;
  pasien_tahun_lahir: number | null;
  keluhan_utama: string;
  kelompok_rentan: boolean;
  is_red_flag: boolean;
  alasan_red_flag: string | null;
  kode_triase: TriageCode;
  dugaan_nama: string | null;
  metadata_klinis: ScreeningClinicalMetadata | null;
}

function calcTriagePct(t1: number, t2: number, t3: number) {
  const total = t1 + t2 + t3;
  if (total <= 0) return { p1: 0, p2: 0, p3: 0 };
  const p1 = Math.round((t1 / total) * 100);
  const p2 = Math.round((t2 / total) * 100);
  const p3 = Math.max(0, 100 - p1 - p2);
  return { p1, p2, p3 };
}

function urgencyMeta(code: TriageCode): { urgensi: PakarUrgencyKey; label: string } {
  if (code === 'T1') return { urgensi: 'darurat', label: 'Gawat Darurat' };
  if (code === 'T2') return { urgensi: 'konsultasi', label: 'Konsultasi Dokter' };
  return { urgensi: 'mandiri', label: 'Perawatan Mandiri' };
}

function ageFromBirthYear(birthYear: number | null): number | null {
  if (!birthYear || !Number.isFinite(birthYear)) return null;
  return Math.max(0, new Date().getFullYear() - birthYear);
}

function wibDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function wibDayShort(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
    day: '2-digit',
  }).format(date);
}

async function requireVerifiedPakar(db: PgDatabase, headers: Record<string, string | undefined>) {
  const pakar = await requireUser(db, headers, { roles: ['dokter'] });
  if (pakar.statusVerifikasi !== 'VERIFIED') {
    throw new HttpError(403, 'Akses Dashboard Klinis hanya tersedia bagi dokter dengan STR Terverifikasi.');
  }
  return pakar;
}

export const pakarOverviewRoutes = ({ db, kb }: AppContext) =>
  new Elysia({ prefix: '/api/pakar' }).get(
    '/overview',
    async ({ headers }): Promise<PakarClinicalOverview> => {
      const pakar = await requireVerifiedPakar(db, headers);
      const nowMs = Date.now();

      const [
        queueRes,
        popRes,
        triageRes,
        trendRes,
        complaintRes,
        diseaseRes,
        redFlagTopRes,
        symptomTopRes,
        painLocRes,
        ruleTopRes,
        skippedRes,
        versions,
        allContribsRes,
        myContribStatsRes,
        auditRes,
        auditCountRes,
      ] = await Promise.all([
        db.query<ShareQueueRow>(
          `SELECT b.id, b.token_akses, b.persetujuan_waktu, b.kedaluwarsa,
                  b.catatan_dokter, b.catatan_waktu,
                  up.nama AS pasien_nama, up.tahun_lahir AS pasien_tahun_lahir,
                  s.keluhan_utama, s.kelompok_rentan, s.is_red_flag, s.alasan_red_flag,
                  s.kode_triase, p.nama AS dugaan_nama, s.metadata_klinis
           FROM berbagi_hasil b
           JOIN sesi_skrining s ON s.id = b.sesi_id
           JOIN users up ON up.id = b.pasien_id
           LEFT JOIN penyakit p ON p.kode = s.dugaan_utama
           WHERE b.dokter_id = $1
             AND b.dicabut_pada IS NULL
             AND b.kedaluwarsa > NOW()
           ORDER BY s.kode_triase ASC, b.persetujuan_waktu ASC`,
          [pakar.id]
        ),
        db.query<{
          total: number;
          today: number;
          last7: number;
          prev7: number;
          red_total: number;
          red_7: number;
          vulnerable_total: number;
          avg_duration: number | null;
        }>(
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (
                    WHERE TO_CHAR(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
                        = TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
                  )::int AS today,
                  COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS last7,
                  COUNT(*) FILTER (
                    WHERE created_at >= NOW() - INTERVAL '14 days'
                      AND created_at < NOW() - INTERVAL '7 days'
                  )::int AS prev7,
                  COUNT(*) FILTER (WHERE is_red_flag)::int AS red_total,
                  COUNT(*) FILTER (WHERE is_red_flag AND created_at >= NOW() - INTERVAL '7 days')::int AS red_7,
                  COUNT(*) FILTER (WHERE kelompok_rentan)::int AS vulnerable_total,
                  AVG(NULLIF(durasi_detik, 0))::float8 AS avg_duration
           FROM sesi_skrining`
        ),
        db.query<{ kode_triase: TriageCode; n: number }>(
          'SELECT kode_triase, COUNT(*)::int AS n FROM sesi_skrining GROUP BY kode_triase'
        ),
        db.query<{
          tgl: string;
          total: number;
          darurat: number;
          konsultasi: number;
          mandiri: number;
        }>(
          `SELECT TO_CHAR(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS tgl,
                  COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE kode_triase = 'T1')::int AS darurat,
                  COUNT(*) FILTER (WHERE kode_triase = 'T2')::int AS konsultasi,
                  COUNT(*) FILTER (WHERE kode_triase = 'T3')::int AS mandiri
           FROM sesi_skrining
           WHERE created_at >= NOW() - INTERVAL '8 days'
           GROUP BY tgl
           ORDER BY tgl ASC`
        ),
        db.query<{ keluhan_utama: string; n: number }>(
          'SELECT keluhan_utama, COUNT(*)::int AS n FROM sesi_skrining GROUP BY keluhan_utama'
        ),
        db.query<{ nama: string | null; n: number; avg_cf: number | null }>(
          `SELECT p.nama AS nama, COUNT(*)::int AS n, AVG(s.cf_dugaan_akhir)::float8 AS avg_cf
           FROM sesi_skrining s
           LEFT JOIN penyakit p ON p.kode = s.dugaan_utama
           GROUP BY p.nama
           ORDER BY n DESC
           LIMIT 5`
        ),
        db.query<{ label: string; n: number }>(
          `SELECT g.label, COUNT(*)::int AS n
           FROM jawaban_skrining j
           JOIN gejala g ON g.kode = j.kode_gejala
           WHERE g.is_red_flag = TRUE AND j.jawaban = TRUE
           GROUP BY g.label
           ORDER BY n DESC
           LIMIT 5`
        ),
        db.query<{ label: string; n: number }>(
          `SELECT g.label, COUNT(*)::int AS n
           FROM jawaban_skrining j
           JOIN gejala g ON g.kode = j.kode_gejala
           WHERE g.is_red_flag = FALSE AND j.jawaban = TRUE
           GROUP BY g.label
           ORDER BY n DESC
           LIMIT 6`
        ),
        db.query<{ lokasi_nyeri: string; n: number }>(
          `SELECT lokasi_nyeri, COUNT(*)::int AS n
           FROM sesi_skrining
           WHERE lokasi_nyeri IS NOT NULL AND TRIM(lokasi_nyeri) <> ''
           GROUP BY lokasi_nyeri
           ORDER BY n DESC
           LIMIT 5`
        ),
        db.query<{ label_konklusi: string; jenis: string; n: number }>(
          `SELECT label_konklusi, jenis, COUNT(*)::int AS n
           FROM jejak_inferensi
           GROUP BY label_konklusi, jenis
           ORDER BY n DESC
           LIMIT 5`
        ),
        db.query<{ n: number }>(
          `SELECT COUNT(*)::int AS n
           FROM sesi_skrining
           WHERE metadata_klinis IS NOT NULL
             AND (metadata_klinis->>'skippedAfterRedFlag') = 'true'`
        ),
        kb.listVersions(),
        db.query<{ versi_kb: number; user_id: number; nama: string }>(
          `SELECT kv.versi_kb, kv.user_id, u.nama
           FROM kontributor_versi kv
           JOIN users u ON u.id = kv.user_id
           ORDER BY kv.terakhir_ubah DESC`
        ),
        db.query<{ disusun: number; divalidasi: number }>(
          `SELECT
             (SELECT COUNT(DISTINCT v.versi)::int
              FROM versi_kb v
              LEFT JOIN kontributor_versi kv ON kv.versi_kb = v.versi AND kv.user_id = $1
              WHERE kv.user_id IS NOT NULL OR v.dibuat_oleh = $1) AS disusun,
             (SELECT COUNT(*)::int
              FROM versi_kb
              WHERE divalidasi_dokter_id = $1) AS divalidasi`,
          [pakar.id]
        ),
        db.query<{
          id: number;
          waktu: Date | string;
          aksi: string;
          entitas: string;
          detail: string | null;
        }>(
          `SELECT id, waktu, aksi, entitas, detail
           FROM log_audit
           WHERE user_id = $1
           ORDER BY waktu DESC
           LIMIT 6`,
          [pakar.id]
        ),
        db.query<{ n: number; terakhir: Date | string | null }>(
          `SELECT COUNT(*)::int AS n, MAX(waktu) AS terakhir
           FROM log_audit
           WHERE user_id = $1`,
          [pakar.id]
        ),
      ]);

      // --- 1. Antrean aktif milik dokter ---
      const activeRows = queueRes.rows;
      const unreviewed = activeRows.filter((r) => !r.catatan_dokter);
      const reviewed = activeRows.filter((r) => Boolean(r.catatan_dokter));
      const responseTimes: number[] = [];
      for (const r of reviewed) {
        if (!r.catatan_waktu) continue;
        const diffMin =
          (new Date(r.catatan_waktu).getTime() - new Date(r.persetujuan_waktu).getTime()) / 60000;
        if (Number.isFinite(diffMin) && diffMin >= 0) responseTimes.push(diffMin);
      }
      const avgResponseMin =
        responseTimes.length > 0
          ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
          : null;

      const expiring24h = unreviewed.filter((r) => {
        const expMs = new Date(r.kedaluwarsa).getTime();
        return expMs - nowMs <= 24 * 60 * 60 * 1000;
      }).length;

      const prioritasTeratas: PakarPriorityCase[] = unreviewed.slice(0, 5).map((r) => {
        const u = urgencyMeta(r.kode_triase);
        const menungguMenit = Math.max(
          0,
          Math.round((nowMs - new Date(r.persetujuan_waktu).getTime()) / 60000)
        );
        const sisaJamAkses = Math.max(
          1,
          Math.ceil((new Date(r.kedaluwarsa).getTime() - nowMs) / (60 * 60 * 1000))
        );
        const dugaanClean = r.dugaan_nama
          ? cleanTechnicalCodes(r.dugaan_nama)
          : r.is_red_flag
            ? 'Tanda Bahaya Darurat'
            : 'Pemantauan Umum';
        return {
          id: Number(r.id),
          kode: r.token_akses,
          pasienNama: r.pasien_nama,
          usiaTahun: ageFromBirthYear(r.pasien_tahun_lahir),
          keluhanUtama: complaintHumanLabel(r.keluhan_utama),
          urgensi: u.urgensi,
          labelPenanganan: u.label,
          dugaanUtama: dugaanClean,
          menungguMenit,
          sisaJamAkses,
          kelompokRentan: Boolean(r.kelompok_rentan),
          adaTandaBahaya: Boolean(r.is_red_flag),
          alasanBahaya: r.alasan_red_flag ? cleanTechnicalCodes(r.alasan_red_flag) : null,
          lewatiPertanyaan: Boolean(r.metadata_klinis?.skippedAfterRedFlag),
        };
      });

      const completionPct =
        activeRows.length > 0 ? Math.round((reviewed.length / activeRows.length) * 100) : 100;

      // --- 2. Analitik populasi anonim ---
      const pop = popRes.rows[0] ?? {
        total: 0,
        today: 0,
        last7: 0,
        prev7: 0,
        red_total: 0,
        red_7: 0,
        vulnerable_total: 0,
        avg_duration: null,
      };
      const totalSkrining = Number(pop.total ?? 0);
      const last7 = Number(pop.last7 ?? 0);
      const prev7 = Number(pop.prev7 ?? 0);
      const tren7HariPersen =
        prev7 > 0 ? Math.round(((last7 - prev7) / prev7) * 100) : last7 > 0 ? 100 : 0;

      const t1Count = triageRes.rows.find((x) => x.kode_triase === 'T1')?.n ?? 0;
      const t2Count = triageRes.rows.find((x) => x.kode_triase === 'T2')?.n ?? 0;
      const t3Count = triageRes.rows.find((x) => x.kode_triase === 'T3')?.n ?? 0;
      const pct = calcTriagePct(t1Count, t2Count, t3Count);

      const trendMap = new Map(trendRes.rows.map((row) => [row.tgl, row]));
      const trenHarian: PakarDailyTrendPoint[] = [];
      for (let offset = 6; offset >= 0; offset -= 1) {
        const d = new Date(nowMs - offset * 24 * 60 * 60 * 1000);
        const key = wibDateKey(d);
        const found = trendMap.get(key);
        trenHarian.push({
          tanggal: key,
          labelHari: wibDayShort(d),
          total: Number(found?.total ?? 0),
          darurat: Number(found?.darurat ?? 0),
          konsultasi: Number(found?.konsultasi ?? 0),
          mandiri: Number(found?.mandiri ?? 0),
        });
      }

      const complaintBucket = new Map<string, number>();
      for (const row of complaintRes.rows) {
        const label = complaintHumanLabel(row.keluhan_utama);
        complaintBucket.set(label, (complaintBucket.get(label) ?? 0) + Number(row.n));
      }
      const distribusiKeluhan = [...complaintBucket.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([label, jumlah]) => ({
          label,
          jumlah,
          persen: totalSkrining > 0 ? Math.round((jumlah / totalSkrining) * 100) : 0,
        }));

      const distribusiDugaan = diseaseRes.rows.map((row) => ({
        nama: row.nama ? cleanTechnicalCodes(row.nama) : 'Belum spesifik (Pemantauan)',
        jumlah: Number(row.n),
        persen: totalSkrining > 0 ? Math.round((Number(row.n) / totalSkrining) * 100) : 0,
        rataKeyakinanPersen:
          row.avg_cf !== null && Number.isFinite(row.avg_cf) ? Math.round(row.avg_cf * 100) : null,
      }));

      const totalRedFlags = Math.max(1, Number(pop.red_total ?? 0));
      const tandaBahayaTersering = redFlagTopRes.rows.map((row) => ({
        label: cleanTechnicalCodes(row.label),
        jumlah: Number(row.n),
        persenDariBahaya:
          Number(pop.red_total ?? 0) > 0
            ? Math.min(100, Math.round((Number(row.n) / totalRedFlags) * 100))
            : 0,
      }));

      const gejalaTersering = symptomTopRes.rows.map((row) => ({
        label: cleanTechnicalCodes(row.label),
        jumlah: Number(row.n),
        persen: totalSkrining > 0 ? Math.min(100, Math.round((Number(row.n) / totalSkrining) * 100)) : 0,
      }));

      const painBucket = new Map<string, number>();
      let painTotal = 0;
      for (const row of painLocRes.rows) {
        const label = painLocationHumanLabel(row.lokasi_nyeri);
        const count = Number(row.n);
        painBucket.set(label, (painBucket.get(label) ?? 0) + count);
        painTotal += count;
      }
      const lokasiNyeriTersering = [...painBucket.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([label, jumlah]) => ({
          label,
          jumlah,
          persen: painTotal > 0 ? Math.round((jumlah / painTotal) * 100) : 0,
        }));

      const totalRuleHits = ruleTopRes.rows.reduce((sum, r) => sum + Number(r.n), 0);
      const jenisHumanMap: Record<string, string> = {
        RED_FLAG: 'Tanda Bahaya',
        DIAGNOSIS: 'Dugaan Kondisi',
        TRIAGE: 'Penentuan Penanganan',
        DEFAULT: 'Pemantauan Umum',
      };
      const aturanTersering = ruleTopRes.rows.map((row) => ({
        label: cleanTechnicalCodes(row.label_konklusi),
        jenisLabel: jenisHumanMap[row.jenis] ?? 'Aturan Klinis',
        jumlah: Number(row.n),
        persen: totalRuleHits > 0 ? Math.round((Number(row.n) / totalRuleHits) * 100) : 0,
      }));

      // --- 3. Tata kelola basis pengetahuan ---
      const contribsByVersion = new Map<number, Array<{ userId: number; nama: string }>>();
      for (const c of allContribsRes.rows) {
        const list = contribsByVersion.get(Number(c.versi_kb)) ?? [];
        list.push({ userId: Number(c.user_id), nama: c.nama });
        contribsByVersion.set(Number(c.versi_kb), list);
      }

      const riwayatVersi = versions.map((v) => {
        const contribs = contribsByVersion.get(v.versi) ?? [];
        const sayaPenyusun = contribs.some((c) => c.userId === pakar.id);
        return {
          versi: v.versi,
          status: v.status,
          catatan: v.catatan ? cleanTechnicalCodes(v.catatan) : null,
          catatanRevisiAdmin: v.catatanRevisiAdmin ? cleanTechnicalCodes(v.catatanRevisiAdmin) : null,
          ujiKeamananLulus: Boolean(v.ujiRegresiLulus),
          sensitivitasBahaya: v.sensitivitasRedFlag,
          ketepatanPenanganan: v.akurasiTriase,
          jumlahAturan: v.jumlahAturan,
          penyusun: contribs.map((c) => c.nama),
          validatorNama: v.divalidasiDokter,
          penerbitNama: v.dipublikasikanOleh,
          sayaPenyusun,
          butuhValidasiSaya: v.status === 'DRAFT' && Boolean(v.ujiRegresiLulus) && !sayaPenyusun,
          diperbaruiPada: v.updatedAt,
        };
      });

      const publishedMeta = versions.find((v) => v.status === 'PUBLISHED') ?? null;
      const openDraftMeta =
        riwayatVersi.find((v) => v.status === 'DRAFT' || v.status === 'VALIDATED') ?? null;
      const drafTerbuka: PakarClinicalOverview['tataKelola']['drafTerbuka'] = openDraftMeta
        ? {
            versi: openDraftMeta.versi,
            status: openDraftMeta.status,
            ujiKeamananLulus: openDraftMeta.ujiKeamananLulus,
            sensitivitasBahaya: openDraftMeta.sensitivitasBahaya,
            ketepatanPenanganan: openDraftMeta.ketepatanPenanganan,
            butuhValidasiSaya: openDraftMeta.butuhValidasiSaya,
            sayaPenyusun: openDraftMeta.sayaPenyusun,
            catatanRevisiAdmin: openDraftMeta.catatanRevisiAdmin,
            penyusun: openDraftMeta.penyusun,
          }
        : null;

      const activeKb = kb.kb;
      const jumlahTandaBahaya = activeKb.symptoms.filter((s) => s.isRedFlag).length;
      const myStats = myContribStatsRes.rows[0] ?? { disusun: 0, divalidasi: 0 };
      const auditCount = auditCountRes.rows[0] ?? { n: 0, terakhir: null };

      // --- 4. Aktivitas terbaru dokter ---
      const aktivitasTerbaru = auditRes.rows.map((row) => ({
        id: Number(row.id),
        waktu: toIso(row.waktu),
        aksi: normalizeAuditActionLabel(row.aksi, pakar.peran),
        ringkasan: cleanTechnicalCodes((row.detail || row.entitas).replace(/_/g, ' ')),
      }));

      return {
        antrean: {
          totalAktif: activeRows.length,
          belumDitinjau: unreviewed.length,
          sudahDitinjau: reviewed.length,
          gawatDaruratBaru: unreviewed.filter((r) => r.kode_triase === 'T1').length,
          konsultasiBaru: unreviewed.filter((r) => r.kode_triase === 'T2').length,
          mandiriBaru: unreviewed.filter((r) => r.kode_triase === 'T3').length,
          tingkatPenyelesaianPersen: completionPct,
          rataRataResponMenit: avgResponseMin,
          akanKedaluwarsa24Jam: expiring24h,
          prioritasTeratas,
        },
        populasi: {
          totalSkrining,
          skriningHariIni: Number(pop.today ?? 0),
          skrining7Hari: last7,
          skrining7HariSebelumnya: prev7,
          tren7HariPersen,
          persentaseTandaBahaya:
            totalSkrining > 0
              ? Math.round((Number(pop.red_total ?? 0) / totalSkrining) * 1000) / 10
              : 0,
          kasusBahaya7Hari: Number(pop.red_7 ?? 0),
          persentaseKelompokRentan:
            totalSkrining > 0
              ? Math.round((Number(pop.vulnerable_total ?? 0) / totalSkrining) * 1000) / 10
              : 0,
          rataRataDurasiDetik:
            pop.avg_duration !== null && Number.isFinite(pop.avg_duration)
              ? Math.round(pop.avg_duration)
              : 0,
          kasusLewatiSetelahBahaya: Number(skippedRes.rows[0]?.n ?? 0),
          trenHarian,
          distribusiPenanganan: {
            darurat: { jumlah: t1Count, persen: pct.p1 },
            konsultasi: { jumlah: t2Count, persen: pct.p2 },
            mandiri: { jumlah: t3Count, persen: pct.p3 },
          },
          distribusiKeluhan,
          distribusiDugaan,
          tandaBahayaTersering,
          gejalaTersering,
          lokasiNyeriTersering,
          aturanTersering,
        },
        tataKelola: {
          versiAktif: activeKb.version,
          terakhirDiperbarui: activeKb.updatedAt,
          jumlahPertanyaan: activeKb.symptoms.length,
          jumlahTandaBahaya,
          jumlahAturan: activeKb.rules.length,
          jumlahPanduanEdukasi:
            activeKb.educationGuides && activeKb.educationGuides.length > 0
              ? activeKb.educationGuides.length
              : MOBILE_DEFAULT_EDUCATION_GUIDES.length,
          jumlahJalurAktif: activeKb.pathways?.length ?? 4,
          sensitivitasAktif: publishedMeta?.sensitivitasRedFlag ?? 100,
          ketepatanAktif: publishedMeta?.akurasiTriase ?? null,
          drafTerbuka,
          riwayatVersi,
        },
        kontribusiSaya: {
          jumlahVersiDisusun: Number(myStats.disusun ?? 0),
          jumlahValidasiSelesai: Number(myStats.divalidasi ?? 0),
          totalAktivitas: Number(auditCount.n ?? 0),
          terakhirAktif: auditCount.terakhir ? toIso(auditCount.terakhir) : null,
        },
        aktivitasTerbaru,
        updatedAt: new Date().toISOString(),
      };
    }
  );
