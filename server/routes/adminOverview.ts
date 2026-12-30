import { Elysia } from 'elysia';
import type { AppContext } from '../context';
import type { ScreeningClinicalMetadata } from '../../shared/api';
import type { KbStatus } from '../../shared/types';
import {
  cleanTechnicalCodes,
  complaintHumanLabel,
  painLocationHumanLabel,
  triggerHumanLabel,
} from '../../shared/clinicalLabels';
import { MOBILE_DEFAULT_EDUCATION_GUIDES } from '../../shared/mobileEducationPreset';
import { MOBILE_SUPPLEMENTAL_SYMPTOMS } from '../../shared/mobileScreeningPreset';
import { requireUser, toIso } from '../lib/http';
import { classifyAuditCategory, normalizeAuditActionLabel } from './adminAuditLog';

export interface AdminAgeGroupStat {
  kelompok: string;
  jumlah: number;
  persen: number;
}

export interface AdminDailyTrendPoint {
  tanggal: string;
  labelHari: string;
  total: number;
  darurat: number;
  konsultasi: number;
  mandiri: number;
}

export interface AdminReleaseQueueItem {
  versi: number;
  status: KbStatus;
  catatan: string | null;
  catatanRevisiAdmin: string | null;
  ujiKeamananLulus: boolean;
  sensitivitasBahaya: number | null;
  ketepatanPenanganan: number | null;
  penyusun: string[];
  validatorNama: string | null;
  diperbaruiPada: string;
}

export interface AdminExpertPerformanceItem {
  id: number;
  nama: string;
  spesialisasi: string;
  instansi: string;
  statusVerifikasi: string;
  aktif: boolean;
  versiDisusun: number;
  validasiSelesai: number;
  totalAktivitas: number;
  terakhirAktif: string | null;
}

export interface AdminUpdateRecommendation {
  prioritas: 'tinggi' | 'sedang' | 'info';
  kategori: string;
  judul: string;
  alasan: string;
  aksiLabel: string;
  targetMenu: 'kb' | 'pengguna' | 'audit' | 'ringkasan';
}

export interface AdminOperationalOverview {
  users: {
    total: number;
    pakar: number;
    admin: number;
    anonim: number;
    pendingPakar: number;
  };
  screenings: {
    today: number;
    yesterday: number;
    total: number;
    trendPercent: number;
  };
  redFlag: {
    percentage: number;
    todayCases: number;
    totalCases: number;
  };
  triage: {
    T1: { count: number; percentage: number };
    T2: { count: number; percentage: number };
    T3: { count: number; percentage: number };
  };
  kb: {
    publishedVersion: number;
    rulesCount: number;
    symptomsCount: number;
  };
  penggunaDetail: {
    pasienAktif: number;
    pasienNonaktif: number;
    pasienBaru7Hari: number;
    pasienBaru30Hari: number;
    kepatuhanPrivasiPersen: number;
    punyaCatatanAlergi: number;
    kelompokRentanTerdaftar: number;
    profilLengkapPersen: number;
    pakarTerverifikasi: number;
    pakarMenunggu: number;
    pakarDitolak: number;
    pakarNonaktif: number;
    stafWajibGantiSandi: number;
    demografiUsia: AdminAgeGroupStat[];
    demografiGender: { lakiLaki: number; perempuan: number; belumDiisi: number };
  };
  skriningDetail: {
    total: number;
    hariIni: number;
    kemarin: number;
    tujuhHari: number;
    tujuhHariSebelumnya: number;
    tigaPuluhHari: number;
    tren7HariPersen: number;
    rataRataDurasiDetik: number;
    persentaseKelompokRentan: number;
    kasusLewatiSetelahBahaya: number;
    rasioKeluargaPersen: number;
    trenHarian14Hari: AdminDailyTrendPoint[];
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
    pemicuTersering: Array<{ label: string; jumlah: number; persen: number }>;
    distribusiVersiAplikasi: Array<{ versi: number; jumlahSesi: number; persen: number; terbaru: boolean }>;
  };
  tataKelola: {
    versiAktif: number;
    terakhirDiperbarui: string;
    jumlahPertanyaan: number;
    jumlahTandaBahaya: number;
    jumlahAturan: number;
    jumlahPenyakit: number;
    jumlahPanduanEdukasi: number;
    jumlahJalurAktif: number;
    sensitivitasAktif: number | null;
    ketepatanAktif: number | null;
    totalVersi: number;
    siapPublikasi: number;
    drafBerjalan: number;
    antreanRilis: AdminReleaseQueueItem | null;
  };
  performaPakar: AdminExpertPerformanceItem[];
  kesehatanPlatform: {
    modeDatabase: string;
    sesiAktifAndroid: number;
    sesiAktifWeb: number;
    akunTerkunciSaatIni: number;
    loginGagal7Hari: number;
    totalLogAudit: number;
    logAudit7Hari: number;
  };
  rekomendasiPembaruan: AdminUpdateRecommendation[];
  kontribusiAdmin: {
    versiDiterbitkanSaya: number;
    dokterDisetujuiSaya: number;
    totalAktivitasSaya: number;
    terakhirAktif: string | null;
  };
  aktivitasTerbaru: Array<{
    id: number;
    waktu: string;
    pelaku: string;
    aksi: string;
    entitas: string;
    kategori: string;
  }>;
  updatedAt: string;
}

function calcPercentages(t1: number, t2: number, t3: number): { T1: number; T2: number; T3: number } {
  const total = t1 + t2 + t3;
  if (total <= 0) return { T1: 0, T2: 0, T3: 0 };
  const p1 = Math.round((t1 / total) * 100);
  const p2 = Math.round((t2 / total) * 100);
  const p3 = Math.max(0, 100 - p1 - p2);
  return { T1: p1, T2: p2, T3: p3 };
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
    day: '2-digit',
    month: 'short',
  }).format(date);
}

function ageFromProfile(tanggalLahir: string | Date | null, tahunLahir: number | null): number | null {
  const nowYear = new Date().getFullYear();
  if (tanggalLahir) {
    const raw = typeof tanggalLahir === 'string' ? tanggalLahir : tanggalLahir.toISOString();
    const year = Number(raw.slice(0, 4));
    if (Number.isFinite(year) && year >= 1900 && year <= nowYear) {
      return Math.max(0, nowYear - year);
    }
  }
  if (tahunLahir && Number.isFinite(tahunLahir) && tahunLahir >= 1900 && tahunLahir <= nowYear) {
    return Math.max(0, nowYear - tahunLahir);
  }
  return null;
}

function ageGroupLabel(age: number | null): string {
  if (age === null) return 'Belum diisi';
  if (age < 5) return 'Balita (di bawah 5 th)';
  if (age <= 17) return 'Anak & Remaja (5-17 th)';
  if (age <= 35) return 'Dewasa Muda (18-35 th)';
  if (age <= 59) return 'Dewasa (36-59 th)';
  return 'Lansia (60+ th)';
}

function formatActorLabel(nama: string | null, peran: string | null): string {
  if (nama) {
    if (peran === 'admin' && !nama.toLowerCase().includes('(admin)')) {
      return `${nama} (Admin)`;
    }
    return nama;
  }
  if (peran === 'admin') return 'Admin Sistem';
  if (peran === 'dokter') return 'Dokter Pakar';
  return 'Sistem Screna';
}

function formatEntityLabel(entitas: string, entitasId: string | null): string {
  const key = entitas.trim().toLowerCase();
  const verMatch = entitasId?.match(/^v?(\d+)/i);
  const verLabel = verMatch ? `Versi ${verMatch[1]}` : null;
  if (key === 'users') return 'Akun Pengguna';
  if (key === 'versi_kb') return verLabel ? `Konten Skrining ${verLabel}` : 'Konten Skrining';
  if (key === 'profil_dokter') return entitasId ? `Profil Dokter #${entitasId}` : 'Profil Dokter';
  if (key === 'penyakit') return verLabel ? `Profil Penyakit (${verLabel})` : 'Profil Penyakit';
  if (key === 'panduan_edukasi') return verLabel ? `Panduan Edukasi (${verLabel})` : 'Panduan Edukasi';
  if (key === 'tingkat_triase') return verLabel ? `Tingkat Penanganan (${verLabel})` : 'Tingkat Penanganan';
  if (key === 'aturan') return verLabel ? `Logika Penentuan (${verLabel})` : 'Logika Penentuan';
  if (key === 'gejala') return verLabel ? `Pertanyaan Skrining (${verLabel})` : 'Pertanyaan Skrining';
  if (key === 'fakta_konteks') return verLabel ? `Konteks Skrining (${verLabel})` : 'Konteks Skrining';
  if (key === 'berbagi_hasil') return 'Ringkasan Skrining';
  return cleanTechnicalCodes(entitas.replace(/_/g, ' '));
}

function extractTriggerKeys(meta: unknown): string[] {
  if (!meta || typeof meta !== 'object') return [];
  const obj = meta as Record<string, unknown>;
  const keys = new Set<string>();

  const candidateFields = ['triggers', 'triggeredFactors', 'selectedTriggers', 'riskFactors', 'pemicu'];
  for (const field of candidateFields) {
    const val = obj[field];
    if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === 'string' && item.trim()) keys.add(item.trim());
        else if (item && typeof item === 'object' && 'code' in item && typeof item.code === 'string') {
          keys.add(item.code.trim());
        } else if (item && typeof item === 'object' && 'label' in item && typeof item.label === 'string') {
          keys.add(item.label.trim());
        }
      }
    }
  }
  if (obj.allergyNote && typeof obj.allergyNote === 'string' && obj.allergyNote.trim()) {
    keys.add('E11');
  }
  return [...keys];
}

function resolveTriggerDisplay(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (/^E\d{2}$/.test(upper)) return triggerHumanLabel(upper);
  return cleanTechnicalCodes(raw);
}

export const adminOverviewRoutes = ({ db, kb }: AppContext) =>
  new Elysia({ prefix: '/api/admin' }).get('/overview', async ({ headers }): Promise<AdminOperationalOverview> => {
    const currentAdmin = await requireUser(db, headers, { roles: ['admin'] });

    const [
      roleRows,
      patientAggRes,
      patientDemogRes,
      staffAggRes,
      screeningRows,
      triageRows,
      trendRows,
      complaintRows,
      diseaseRows,
      redFlagTopRows,
      symptomTopRows,
      painLocRows,
      metadataRows,
      appVersionRows,
      kbVersionsRes,
      contribsRes,
      expertsRes,
      expertAuditRes,
      platformRes,
      auditRecentRes,
      adminContribRes,
    ] = await Promise.all([
      db.query<{ peran: string; n: number }>(
        'SELECT peran, COUNT(*)::int AS n FROM users GROUP BY peran'
      ),
      db.query<{
        aktif: number;
        nonaktif: number;
        baru_7: number;
        baru_30: number;
        patuh_privasi: number;
        punya_alergi: number;
        rentan: number;
        profil_lengkap: number;
      }>(
        `SELECT COUNT(*) FILTER (WHERE aktif = TRUE)::int AS aktif,
                COUNT(*) FILTER (WHERE aktif = FALSE)::int AS nonaktif,
                COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS baru_7,
                COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS baru_30,
                COUNT(*) FILTER (WHERE disclaimer_disetujui = TRUE AND kebijakan_privasi_waktu IS NOT NULL)::int AS patuh_privasi,
                COUNT(*) FILTER (WHERE COALESCE(TRIM(riwayat_alergi), '') <> '')::int AS punya_alergi,
                COUNT(*) FILTER (WHERE kelompok_rentan_manual = TRUE)::int AS rentan,
                COUNT(*) FILTER (
                  WHERE (tanggal_lahir IS NOT NULL OR tahun_lahir IS NOT NULL)
                    AND COALESCE(TRIM(jenis_kelamin), '') <> ''
                )::int AS profil_lengkap
         FROM users
         WHERE peran = 'pasien'`
      ),
      db.query<{
        tanggal_lahir: Date | string | null;
        tahun_lahir: number | null;
        jenis_kelamin: string | null;
      }>(
        `SELECT tanggal_lahir, tahun_lahir, jenis_kelamin
         FROM users
         WHERE peran = 'pasien'`
      ),
      db.query<{
        pakar_verified: number;
        pakar_pending: number;
        pakar_rejected: number;
        pakar_nonaktif: number;
        wajib_ganti_sandi: number;
      }>(
        `SELECT COUNT(*) FILTER (WHERE u.peran = 'dokter' AND pd.status_verifikasi = 'VERIFIED' AND u.aktif = TRUE)::int AS pakar_verified,
                COUNT(*) FILTER (WHERE u.peran = 'dokter' AND pd.status_verifikasi = 'PENDING')::int AS pakar_pending,
                COUNT(*) FILTER (WHERE u.peran = 'dokter' AND pd.status_verifikasi = 'REJECTED')::int AS pakar_rejected,
                COUNT(*) FILTER (WHERE u.peran = 'dokter' AND u.aktif = FALSE)::int AS pakar_nonaktif,
                COUNT(*) FILTER (WHERE u.peran IN ('dokter', 'admin') AND u.wajib_ganti_sandi = TRUE)::int AS wajib_ganti_sandi
         FROM users u
         LEFT JOIN profil_dokter pd ON pd.user_id = u.id`
      ),
      db.query<{
        total: number;
        today: number;
        yesterday: number;
        last7: number;
        prev7: number;
        last30: number;
        red_total: number;
        red_today: number;
        alarm_today: number;
        vulnerable_total: number;
        avg_duration: number | null;
      }>(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (
                  WHERE TO_CHAR(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
                      = TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
                )::int AS today,
                COUNT(*) FILTER (
                  WHERE TO_CHAR(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
                      = TO_CHAR((NOW() AT TIME ZONE 'Asia/Jakarta') - INTERVAL '1 day', 'YYYY-MM-DD')
                )::int AS yesterday,
                COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS last7,
                COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '14 days' AND created_at < NOW() - INTERVAL '7 days')::int AS prev7,
                COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS last30,
                COUNT(*) FILTER (WHERE is_red_flag)::int AS red_total,
                COUNT(*) FILTER (
                  WHERE is_red_flag
                    AND TO_CHAR(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
                      = TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
                )::int AS red_today,
                COUNT(*) FILTER (
                  WHERE (is_red_flag OR tanda_waspada)
                    AND TO_CHAR(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
                      = TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
                )::int AS alarm_today,
                COUNT(*) FILTER (WHERE kelompok_rentan = TRUE)::int AS vulnerable_total,
                COALESCE(ROUND(AVG(NULLIF(durasi_detik, 0))), 0)::int AS avg_duration
         FROM sesi_skrining`
      ),
      db.query<{ kode_triase: string; n: number }>(
        'SELECT kode_triase, COUNT(*)::int AS n FROM sesi_skrining GROUP BY kode_triase'
      ),
      db.query<{ tgl: string; kode_triase: string; n: number }>(
        `SELECT TO_CHAR(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS tgl,
                kode_triase,
                COUNT(*)::int AS n
         FROM sesi_skrining
         WHERE created_at >= NOW() - INTERVAL '15 days'
         GROUP BY tgl, kode_triase`
      ),
      db.query<{ keluhan_utama: string; n: number }>(
        `SELECT keluhan_utama, COUNT(*)::int AS n
         FROM sesi_skrining
         GROUP BY keluhan_utama
         ORDER BY n DESC
         LIMIT 8`
      ),
      db.query<{ nama: string; n: number; avg_cf: number | null }>(
        `SELECT p.nama,
                COUNT(s.id)::int AS n,
                AVG(s.cf_dugaan_akhir) AS avg_cf
         FROM sesi_skrining s
         JOIN penyakit p ON p.kode = s.dugaan_utama
         GROUP BY p.kode, p.nama
         ORDER BY n DESC`
      ),
      db.query<{ label: string; n: number }>(
        `SELECT g.label, COUNT(*)::int AS n
         FROM jawaban_skrining j
         JOIN gejala g ON g.kode = j.kode_gejala
         WHERE g.is_red_flag = TRUE AND j.jawaban = TRUE
         GROUP BY g.kode, g.label
         ORDER BY n DESC
         LIMIT 5`
      ),
      db.query<{ label: string; n: number }>(
        `SELECT g.label, COUNT(*)::int AS n
         FROM jawaban_skrining j
         JOIN gejala g ON g.kode = j.kode_gejala
         WHERE g.is_red_flag = FALSE AND j.jawaban = TRUE
         GROUP BY g.kode, g.label
         ORDER BY n DESC
         LIMIT 6`
      ),
      db.query<{ lokasi_nyeri: string; n: number }>(
        `SELECT lokasi_nyeri, COUNT(*)::int AS n
         FROM sesi_skrining
         WHERE COALESCE(TRIM(lokasi_nyeri), '') <> ''
         GROUP BY lokasi_nyeri
         ORDER BY n DESC
         LIMIT 5`
      ),
      db.query<{ metadata_klinis: ScreeningClinicalMetadata | null }>(
        `SELECT metadata_klinis
         FROM sesi_skrining
         WHERE metadata_klinis IS NOT NULL`
      ),
      db.query<{ versi_kb: number; n: number }>(
        `SELECT versi_kb, COUNT(*)::int AS n
         FROM sesi_skrining
         GROUP BY versi_kb
         ORDER BY versi_kb DESC`
      ),
      db.query<{
        versi: number;
        status: KbStatus;
        catatan: string | null;
        catatan_revisi_admin: string | null;
        uji_regresi_lulus: boolean;
        sensitivitas_red_flag: number | null;
        akurasi_triase: number | null;
        validator_nama: string | null;
        updated_at: Date | string;
      }>(
        `SELECT v.versi, v.status, v.catatan, v.catatan_revisi_admin,
                v.uji_regresi_lulus, v.sensitivitas_red_flag, v.akurasi_triase,
                uv.nama AS validator_nama, v.updated_at
         FROM versi_kb v
         LEFT JOIN users uv ON uv.id = v.divalidasi_dokter_id
         ORDER BY v.versi DESC`
      ),
      db.query<{ versi_kb: number; user_id: number; nama: string }>(
        `SELECT kv.versi_kb, kv.user_id, u.nama
         FROM kontributor_versi kv
         JOIN users u ON u.id = kv.user_id
         ORDER BY kv.terakhir_ubah DESC`
      ),
      db.query<{
        id: number;
        nama: string;
        spesialisasi: string | null;
        instansi: string | null;
        status_verifikasi: string | null;
        aktif: boolean;
        versi_disusun: number;
        validasi_selesai: number;
      }>(
        `SELECT u.id, u.nama, pd.spesialisasi, pd.instansi, pd.status_verifikasi, u.aktif,
                (SELECT COUNT(*)::int FROM kontributor_versi kv WHERE kv.user_id = u.id) AS versi_disusun,
                (SELECT COUNT(*)::int FROM versi_kb v WHERE v.divalidasi_dokter_id = u.id) AS validasi_selesai
         FROM users u
         LEFT JOIN profil_dokter pd ON pd.user_id = u.id
         WHERE u.peran = 'dokter'
         ORDER BY versi_disusun DESC, validasi_selesai DESC, u.nama ASC`
      ),
      db.query<{ user_id: number; total: number; terakhir: Date | string | null }>(
        `SELECT user_id, COUNT(*)::int AS total, MAX(waktu) AS terakhir
         FROM log_audit
         WHERE user_id IS NOT NULL
         GROUP BY user_id`
      ),
      db.query<{
        sesi_android: number;
        sesi_web: number;
        akun_terkunci: number;
        login_gagal_7: number;
        total_audit: number;
        audit_7: number;
      }>(
        `SELECT (SELECT COUNT(*)::int FROM sesi_refresh WHERE aplikasi = 'android' AND dicabut_pada IS NULL AND kedaluwarsa > NOW()) AS sesi_android,
                (SELECT COUNT(*)::int FROM sesi_refresh WHERE aplikasi <> 'android' AND dicabut_pada IS NULL AND kedaluwarsa > NOW()) AS sesi_web,
                (SELECT COUNT(*)::int FROM percobaan_login WHERE terkunci_sampai IS NOT NULL AND terkunci_sampai > NOW()) AS akun_terkunci,
                (SELECT COUNT(*)::int FROM log_audit WHERE (aksi ILIKE '%login%gagal%' OR aksi = 'LOGIN_TERKUNCI') AND waktu >= NOW() - INTERVAL '7 days') AS login_gagal_7,
                (SELECT COUNT(*)::int FROM log_audit) AS total_audit,
                (SELECT COUNT(*)::int FROM log_audit WHERE waktu >= NOW() - INTERVAL '7 days') AS audit_7`
      ),
      db.query<{
        id: number;
        waktu: Date | string;
        nama: string | null;
        peran: string | null;
        aksi: string;
        entitas: string;
        entitas_id: string | null;
      }>(
        `SELECT l.id, l.waktu, u.nama, l.peran, l.aksi, l.entitas, l.entitas_id
         FROM log_audit l
         LEFT JOIN users u ON u.id = l.user_id
         ORDER BY l.waktu DESC, l.id DESC
         LIMIT 8`
      ),
      db.query<{
        versi_terbit: number;
        dokter_disetujui: number;
        total_aktivitas: number;
        terakhir_aktif: Date | string | null;
      }>(
        `SELECT (SELECT COUNT(*)::int FROM versi_kb WHERE published_by = $1) AS versi_terbit,
                (SELECT COUNT(*)::int FROM profil_dokter WHERE verified_by = $1 AND status_verifikasi = 'VERIFIED') AS dokter_disetujui,
                (SELECT COUNT(*)::int FROM log_audit WHERE user_id = $1) AS total_aktivitas,
                (SELECT MAX(waktu) FROM log_audit WHERE user_id = $1) AS terakhir_aktif`,
        [currentAdmin.id]
      ),
    ]);

    const countRole = (peran: string) => roleRows.rows.find((r) => r.peran === peran)?.n ?? 0;
    const pakar = countRole('dokter');
    const admin = countRole('admin');
    const anonim = countRole('pasien');
    const staffAgg = staffAggRes.rows[0] ?? {
      pakar_verified: 0,
      pakar_pending: 0,
      pakar_rejected: 0,
      pakar_nonaktif: 0,
      wajib_ganti_sandi: 0,
    };
    const pendingPakar = staffAgg.pakar_pending;

    const pAgg = patientAggRes.rows[0] ?? {
      aktif: 0,
      nonaktif: 0,
      baru_7: 0,
      baru_30: 0,
      patuh_privasi: 0,
      punya_alergi: 0,
      rentan: 0,
      profil_lengkap: 0,
    };

    const ageBuckets = new Map<string, number>([
      ['Balita (di bawah 5 th)', 0],
      ['Anak & Remaja (5-17 th)', 0],
      ['Dewasa Muda (18-35 th)', 0],
      ['Dewasa (36-59 th)', 0],
      ['Lansia (60+ th)', 0],
      ['Belum diisi', 0],
    ]);
    let lakiLaki = 0;
    let perempuan = 0;
    let genderBelumDiisi = 0;
    for (const row of patientDemogRes.rows) {
      const group = ageGroupLabel(ageFromProfile(row.tanggal_lahir, row.tahun_lahir));
      ageBuckets.set(group, (ageBuckets.get(group) ?? 0) + 1);
      const jk = (row.jenis_kelamin ?? '').trim().toUpperCase();
      if (jk === 'L' || jk === 'LAKI-LAKI') lakiLaki += 1;
      else if (jk === 'P' || jk === 'PEREMPUAN') perempuan += 1;
      else genderBelumDiisi += 1;
    }
    const demografiUsia: AdminAgeGroupStat[] = [...ageBuckets.entries()].map(([kelompok, jumlah]) => ({
      kelompok,
      jumlah,
      persen: anonim > 0 ? Math.round((jumlah / anonim) * 100) : 0,
    }));

    const s = screeningRows.rows[0] ?? {
      total: 0,
      today: 0,
      yesterday: 0,
      last7: 0,
      prev7: 0,
      last30: 0,
      red_total: 0,
      red_today: 0,
      alarm_today: 0,
      vulnerable_total: 0,
      avg_duration: 0,
    };

    const t1 = triageRows.rows.find((x) => x.kode_triase === 'T1')?.n ?? 0;
    const t2 = triageRows.rows.find((x) => x.kode_triase === 'T2')?.n ?? 0;
    const t3 = triageRows.rows.find((x) => x.kode_triase === 'T3')?.n ?? 0;
    const pct = calcPercentages(t1, t2, t3);

    const trendPercent =
      s.yesterday > 0
        ? Math.round(((s.today - s.yesterday) / s.yesterday) * 100)
        : s.today > 0
          ? 100
          : 0;
    const tren7HariPersen =
      s.prev7 > 0
        ? Math.round(((s.last7 - s.prev7) / s.prev7) * 100)
        : s.last7 > 0
          ? 100
          : 0;
    const redFlagPercent = s.total > 0 ? Math.round((s.red_total / s.total) * 1000) / 10 : 0;
    const vulnerablePercent = s.total > 0 ? Math.round((s.vulnerable_total / s.total) * 1000) / 10 : 0;

    // Tren 14 hari terakhir (WIB)
    const trendMap = new Map<string, { darurat: number; konsultasi: number; mandiri: number }>();
    for (const row of trendRows.rows) {
      const bucket = trendMap.get(row.tgl) ?? { darurat: 0, konsultasi: 0, mandiri: 0 };
      if (row.kode_triase === 'T1') bucket.darurat += row.n;
      else if (row.kode_triase === 'T2') bucket.konsultasi += row.n;
      else bucket.mandiri += row.n;
      trendMap.set(row.tgl, bucket);
    }
    const trenHarian14Hari: AdminDailyTrendPoint[] = [];
    for (let i = 13; i >= 0; i -= 1) {
      const dt = new Date(Date.now() - i * 86_400_000);
      const key = wibDateKey(dt);
      const b = trendMap.get(key) ?? { darurat: 0, konsultasi: 0, mandiri: 0 };
      trenHarian14Hari.push({
        tanggal: key,
        labelHari: wibDayShort(dt),
        total: b.darurat + b.konsultasi + b.mandiri,
        darurat: b.darurat,
        konsultasi: b.konsultasi,
        mandiri: b.mandiri,
      });
    }

    // Ekstrak rasio keluarga, kasus lewati setelah tanda bahaya, dan pemicu tersering dari metadata_klinis
    let keluargaCount = 0;
    let kasusLewatiSetelahBahaya = 0;
    const triggerCounter = new Map<string, number>();
    for (const row of metadataRows.rows) {
      const meta = row.metadata_klinis;
      if (!meta || typeof meta !== 'object') continue;
      if (meta.subjectType === 'FAMILY') keluargaCount += 1;
      if (meta.skippedAfterRedFlag === true) kasusLewatiSetelahBahaya += 1;
      for (const rawKey of extractTriggerKeys(meta)) {
        const display = resolveTriggerDisplay(rawKey);
        if (display) triggerCounter.set(display, (triggerCounter.get(display) ?? 0) + 1);
      }
    }

    const pemicuTersering = [...triggerCounter.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label, jumlah]) => ({
        label,
        jumlah,
        persen: s.total > 0 ? Math.round((jumlah / s.total) * 100) : 0,
      }));

    // Tata kelola versi KB
    const contribByVersion = new Map<number, string[]>();
    for (const c of contribsRes.rows) {
      const list = contribByVersion.get(c.versi_kb) ?? [];
      if (!list.includes(c.nama)) list.push(c.nama);
      contribByVersion.set(c.versi_kb, list);
    }

    const kbVersions = kbVersionsRes.rows;
    const publishedMeta = kbVersions.find((v) => v.status === 'PUBLISHED') ?? kbVersions[0] ?? null;
    const siapPublikasi = kbVersions.filter((v) => v.status === 'VALIDATED').length;
    const drafBerjalan = kbVersions.filter((v) => v.status === 'DRAFT').length;
    const queuedRow =
      kbVersions.find((v) => v.status === 'VALIDATED') ?? kbVersions.find((v) => v.status === 'DRAFT') ?? null;

    const existingSymptomCodes = new Set(kb.kb.symptoms.map((sym) => sym.code));
    const missingSupCount = MOBILE_SUPPLEMENTAL_SYMPTOMS.filter((sym) => !existingSymptomCodes.has(sym.code)).length;
    const jumlahPertanyaan = kb.kb.symptoms.length + missingSupCount;
    const jumlahTandaBahaya =
      kb.kb.symptoms.filter((sym) => sym.isRedFlag).length +
      MOBILE_SUPPLEMENTAL_SYMPTOMS.filter((sym) => sym.isRedFlag && !existingSymptomCodes.has(sym.code)).length;
    const jumlahPanduanEdukasi =
      kb.kb.educationGuides && kb.kb.educationGuides.length > 0
        ? kb.kb.educationGuides.length
        : MOBILE_DEFAULT_EDUCATION_GUIDES.length;
    const jumlahJalurAktif = kb.kb.pathways && kb.kb.pathways.length > 0 ? kb.kb.pathways.length : 4;

    const auditByUser = new Map(expertAuditRes.rows.map((r) => [r.user_id, r]));
    const performaPakar: AdminExpertPerformanceItem[] = expertsRes.rows.map((doc) => {
      const audit = auditByUser.get(doc.id);
      return {
        id: doc.id,
        nama: doc.nama,
        spesialisasi: doc.spesialisasi || 'Dokter Umum',
        instansi: doc.instansi || 'Layanan Kesehatan Screna',
        statusVerifikasi: doc.status_verifikasi || 'PENDING',
        aktif: doc.aktif !== false,
        versiDisusun: doc.versi_disusun,
        validasiSelesai: doc.validasi_selesai,
        totalAktivitas: audit?.total ?? 0,
        terakhirAktif: audit?.terakhir ? toIso(audit.terakhir) : null,
      };
    });

    const pStat = platformRes.rows[0] ?? {
      sesi_android: 0,
      sesi_web: 0,
      akun_terkunci: 0,
      login_gagal_7: 0,
      total_audit: 0,
      audit_7: 0,
    };

    const distribusiKeluhan = complaintRows.rows.map((r) => ({
      label: complaintHumanLabel(r.keluhan_utama),
      jumlah: r.n,
      persen: s.total > 0 ? Math.round((r.n / s.total) * 100) : 0,
    }));

    const distribusiDugaan = diseaseRows.rows.map((r) => ({
      nama: cleanTechnicalCodes(r.nama),
      jumlah: r.n,
      persen: s.total > 0 ? Math.round((r.n / s.total) * 100) : 0,
      rataKeyakinanPersen:
        r.avg_cf !== null && Number.isFinite(Number(r.avg_cf)) ? Math.round(Number(r.avg_cf) * 100) : null,
    }));

    const tandaBahayaTersering = redFlagTopRows.rows.map((r) => ({
      label: cleanTechnicalCodes(r.label),
      jumlah: r.n,
      persenDariBahaya: s.red_total > 0 ? Math.round((r.n / s.red_total) * 100) : 0,
    }));

    const gejalaTersering = symptomTopRows.rows.map((r) => ({
      label: cleanTechnicalCodes(r.label),
      jumlah: r.n,
      persen: s.total > 0 ? Math.round((r.n / s.total) * 100) : 0,
    }));

    const lokasiNyeriTersering = painLocRows.rows.map((r) => ({
      label: painLocationHumanLabel(r.lokasi_nyeri),
      jumlah: r.n,
      persen: s.total > 0 ? Math.round((r.n / s.total) * 100) : 0,
    }));

    const distribusiVersiAplikasi = appVersionRows.rows.map((r) => ({
      versi: r.versi_kb,
      jumlahSesi: r.n,
      persen: s.total > 0 ? Math.round((r.n / s.total) * 100) : 0,
      terbaru: r.versi_kb === kb.kb.version,
    }));

    // Rekomendasi pembaruan produk berbasis data nyata
    const rekomendasiPembaruan: AdminUpdateRecommendation[] = [];
    if (siapPublikasi > 0 && queuedRow && queuedRow.status === 'VALIDATED') {
      rekomendasiPembaruan.push({
        prioritas: 'tinggi',
        kategori: 'Rilis Konten',
        judul: `Publikasikan pembaruan konten versi ${queuedRow.versi} ke HP pasien`,
        alasan: `Draf sudah lulus uji keamanan dan divalidasi silang oleh ${queuedRow.validator_nama ?? 'dokter pakar lain'}.`,
        aksiLabel: 'Tinjau & Terbitkan',
        targetMenu: 'kb',
      });
    }
    if (pendingPakar > 0) {
      rekomendasiPembaruan.push({
        prioritas: 'tinggi',
        kategori: 'Tim Ahli Pakar',
        judul: `Selesaikan verifikasi STR untuk ${pendingPakar} akun dokter`,
        alasan: 'Dokter baru dapat menyusun dan memvalidasi pertanyaan setelah STR disetujui Admin.',
        aksiLabel: 'Verifikasi STR',
        targetMenu: 'pengguna',
      });
    }
    if (pStat.akun_terkunci > 0 || pStat.login_gagal_7 >= 5) {
      rekomendasiPembaruan.push({
        prioritas: 'tinggi',
        kategori: 'Keamanan',
        judul: 'Tinjau lonjakan percobaan masuk yang gagal',
        alasan: `Terdeteksi ${pStat.login_gagal_7} percobaan gagal dalam 7 hari terakhir dan ${pStat.akun_terkunci} identitas sedang terkunci.`,
        aksiLabel: 'Periksa Log Audit',
        targetMenu: 'audit',
      });
    }
    if (s.total > 0 && Number(s.avg_duration ?? 0) > 120) {
      rekomendasiPembaruan.push({
        prioritas: 'sedang',
        kategori: 'Efisiensi Alur',
        judul: 'Evaluasi durasi skrining yang melewati 2 menit',
        alasan: `Rata-rata durasi saat ini ${Number(s.avg_duration ?? 0)} detik. Pertimbangkan memangkas pertanyaan cabang bersama dokter.`,
        aksiLabel: 'Lihat Konten Skrining',
        targetMenu: 'kb',
      });
    }
    const outdatedSessions = appVersionRows.rows
      .filter((r) => r.versi_kb < kb.kb.version)
      .reduce((acc, r) => acc + r.n, 0);
    if (s.total > 0 && outdatedSessions > 0) {
      rekomendasiPembaruan.push({
        prioritas: 'sedang',
        kategori: 'Sinkronisasi HP',
        judul: 'Dorong penyegaran versi konten di perangkat Android',
        alasan: `${outdatedSessions} sesi masih memakai versi konten lama sebelum versi ${kb.kb.version}.`,
        aksiLabel: 'Pantau Versi Aktif',
        targetMenu: 'kb',
      });
    }
    if (distribusiKeluhan[0]) {
      rekomendasiPembaruan.push({
        prioritas: 'info',
        kategori: 'Fokus Edukasi',
        judul: `Prioritaskan modul edukasi untuk "${distribusiKeluhan[0].label}"`,
        alasan: `Keluhan paling dominan (${distribusiKeluhan[0].persen}% dari total sesi). Cocok jadi sorotan pembaruan artikel berikutnya.`,
        aksiLabel: 'Tinjau Edukasi',
        targetMenu: 'kb',
      });
    }
    if (staffAgg.pakar_verified < 2) {
      rekomendasiPembaruan.push({
        prioritas: 'sedang',
        kategori: 'Kapasitas Validasi',
        judul: 'Tambahkan dokter terverifikasi untuk kelancaran validasi silang',
        alasan: `Saat ini ada ${staffAgg.pakar_verified} dokter aktif. Minimal 2 dokter dibutuhkan agar tiap draf bisa diperiksa rekan sejawat.`,
        aksiLabel: 'Buat Akun Dokter',
        targetMenu: 'pengguna',
      });
    }
    if (rekomendasiPembaruan.length === 0) {
      rekomendasiPembaruan.push({
        prioritas: 'info',
        kategori: 'Operasional',
        judul: 'Seluruh indikator sistem berada dalam kondisi sehat',
        alasan: 'Tidak ada antrean mendesak. Lanjutkan pemantauan tren mingguan dan evaluasi berkala bersama tim dokter.',
        aksiLabel: 'Buka Log Audit',
        targetMenu: 'audit',
      });
    }

    const adminC = adminContribRes.rows[0] ?? {
      versi_terbit: 0,
      dokter_disetujui: 0,
      total_aktivitas: 0,
      terakhir_aktif: null,
    };

    const aktivitasTerbaru = auditRecentRes.rows.map((r) => {
      const aksi = normalizeAuditActionLabel(r.aksi, r.peran);
      return {
        id: r.id,
        waktu: toIso(r.waktu),
        pelaku: formatActorLabel(r.nama, r.peran),
        aksi,
        entitas: formatEntityLabel(r.entitas, r.entitas_id),
        kategori: classifyAuditCategory(aksi),
      };
    });

    return {
      users: {
        total: pakar + admin + anonim,
        pakar,
        admin,
        anonim,
        pendingPakar,
      },
      screenings: {
        today: s.today,
        yesterday: s.yesterday,
        total: s.total,
        trendPercent,
      },
      redFlag: {
        percentage: redFlagPercent,
        todayCases: s.red_today,
        totalCases: s.red_total,
      },
      triage: {
        T1: { count: t1, percentage: pct.T1 },
        T2: { count: t2, percentage: pct.T2 },
        T3: { count: t3, percentage: pct.T3 },
      },
      kb: {
        publishedVersion: kb.kb.version,
        rulesCount: kb.kb.rules.length,
        symptomsCount: kb.kb.symptoms.length,
      },
      penggunaDetail: {
        pasienAktif: pAgg.aktif,
        pasienNonaktif: pAgg.nonaktif,
        pasienBaru7Hari: pAgg.baru_7,
        pasienBaru30Hari: pAgg.baru_30,
        kepatuhanPrivasiPersen: anonim > 0 ? Math.round((pAgg.patuh_privasi / anonim) * 100) : 0,
        punyaCatatanAlergi: pAgg.punya_alergi,
        kelompokRentanTerdaftar: pAgg.rentan,
        profilLengkapPersen: anonim > 0 ? Math.round((pAgg.profil_lengkap / anonim) * 100) : 0,
        pakarTerverifikasi: staffAgg.pakar_verified,
        pakarMenunggu: staffAgg.pakar_pending,
        pakarDitolak: staffAgg.pakar_rejected,
        pakarNonaktif: staffAgg.pakar_nonaktif,
        stafWajibGantiSandi: staffAgg.wajib_ganti_sandi,
        demografiUsia,
        demografiGender: {
          lakiLaki,
          perempuan,
          belumDiisi: genderBelumDiisi,
        },
      },
      skriningDetail: {
        total: s.total,
        hariIni: s.today,
        kemarin: s.yesterday,
        tujuhHari: s.last7,
        tujuhHariSebelumnya: s.prev7,
        tigaPuluhHari: s.last30,
        tren7HariPersen,
        rataRataDurasiDetik: Number(s.avg_duration ?? 0),
        persentaseKelompokRentan: vulnerablePercent,
        kasusLewatiSetelahBahaya,
        rasioKeluargaPersen: s.total > 0 ? Math.round((keluargaCount / s.total) * 100) : 0,
        trenHarian14Hari,
        distribusiKeluhan,
        distribusiDugaan,
        tandaBahayaTersering,
        gejalaTersering,
        lokasiNyeriTersering,
        pemicuTersering,
        distribusiVersiAplikasi,
      },
      tataKelola: {
        versiAktif: kb.kb.version,
        terakhirDiperbarui: publishedMeta ? toIso(publishedMeta.updated_at) : new Date().toISOString(),
        jumlahPertanyaan,
        jumlahTandaBahaya,
        jumlahAturan: kb.kb.rules.length,
        jumlahPenyakit: kb.kb.diseases.length,
        jumlahPanduanEdukasi,
        jumlahJalurAktif,
        sensitivitasAktif: publishedMeta?.sensitivitas_red_flag ?? null,
        ketepatanAktif: publishedMeta?.akurasi_triase ?? null,
        totalVersi: kbVersions.length,
        siapPublikasi,
        drafBerjalan,
        antreanRilis: queuedRow
          ? {
              versi: queuedRow.versi,
              status: queuedRow.status,
              catatan: queuedRow.catatan ? cleanTechnicalCodes(queuedRow.catatan) : null,
              catatanRevisiAdmin: queuedRow.catatan_revisi_admin ? cleanTechnicalCodes(queuedRow.catatan_revisi_admin) : null,
              ujiKeamananLulus: queuedRow.uji_regresi_lulus,
              sensitivitasBahaya: queuedRow.sensitivitas_red_flag,
              ketepatanPenanganan: queuedRow.akurasi_triase,
              penyusun: contribByVersion.get(queuedRow.versi) ?? [],
              validatorNama: queuedRow.validator_nama,
              diperbaruiPada: toIso(queuedRow.updated_at),
            }
          : null,
      },
      performaPakar,
      kesehatanPlatform: {
        modeDatabase: db.mode,
        sesiAktifAndroid: pStat.sesi_android,
        sesiAktifWeb: pStat.sesi_web,
        akunTerkunciSaatIni: pStat.akun_terkunci,
        loginGagal7Hari: pStat.login_gagal_7,
        totalLogAudit: pStat.total_audit,
        logAudit7Hari: pStat.audit_7,
      },
      rekomendasiPembaruan,
      kontribusiAdmin: {
        versiDiterbitkanSaya: adminC.versi_terbit,
        dokterDisetujuiSaya: adminC.dokter_disetujui,
        totalAktivitasSaya: adminC.total_aktivitas,
        terakhirAktif: adminC.terakhir_aktif ? toIso(adminC.terakhir_aktif) : null,
      },
      aktivitasTerbaru,
      updatedAt: new Date().toISOString(),
    };
  });
