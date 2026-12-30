import type { AdminStats } from '../../shared/api';
import type { KbStatus } from '../../shared/types';
import { ApiError, api } from './api';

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
    pendingPakar?: number;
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
  kb?: {
    publishedVersion: number;
    rulesCount: number;
    symptomsCount: number;
  };
  penggunaDetail?: {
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
  skriningDetail?: {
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
  tataKelola?: {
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
  performaPakar?: AdminExpertPerformanceItem[];
  kesehatanPlatform?: {
    modeDatabase: string;
    sesiAktifAndroid: number;
    sesiAktifWeb: number;
    akunTerkunciSaatIni: number;
    loginGagal7Hari: number;
    totalLogAudit: number;
    logAudit7Hari: number;
  };
  rekomendasiPembaruan?: AdminUpdateRecommendation[];
  kontribusiAdmin?: {
    versiDiterbitkanSaya: number;
    dokterDisetujuiSaya: number;
    totalAktivitasSaya: number;
    terakhirAktif: string | null;
  };
  aktivitasTerbaru?: Array<{
    id: number;
    waktu: string;
    pelaku: string;
    aksi: string;
    entitas: string;
    kategori: string;
  }>;
  updatedAt: string;
}

function calcTriagePercentages(t1: number, t2: number, t3: number): { T1: number; T2: number; T3: number } {
  const total = t1 + t2 + t3;
  if (total <= 0) return { T1: 0, T2: 0, T3: 0 };
  const p1 = Math.round((t1 / total) * 100);
  const p2 = Math.round((t2 / total) * 100);
  const p3 = Math.max(0, 100 - p1 - p2);
  return { T1: p1, T2: p2, T3: p3 };
}

function mapLegacyStatsToOverview(stats: AdminStats): AdminOperationalOverview {
  const pakar = stats.users.dokter ?? 0;
  const admin = stats.users.admin ?? 0;
  const anonim = stats.users.pasien ?? 0;
  const t1 = stats.triageDistribution.T1 ?? 0;
  const t2 = stats.triageDistribution.T2 ?? 0;
  const t3 = stats.triageDistribution.T3 ?? 0;
  const pct = calcTriagePercentages(t1, t2, t3);
  const totalScreenings = stats.totalScreenings ?? 0;
  const redFlagTotal = stats.redFlagScreenings ?? 0;

  return {
    users: {
      total: pakar + admin + anonim,
      pakar,
      admin,
      anonim,
      pendingPakar: stats.pendingDoctors ?? 0,
    },
    screenings: {
      today: totalScreenings,
      yesterday: 0,
      total: totalScreenings,
      trendPercent: totalScreenings > 0 ? 100 : 0,
    },
    redFlag: {
      percentage: totalScreenings > 0 ? Math.round((redFlagTotal / totalScreenings) * 1000) / 10 : 0,
      todayCases: redFlagTotal,
      totalCases: redFlagTotal,
    },
    triage: {
      T1: { count: t1, percentage: pct.T1 },
      T2: { count: t2, percentage: pct.T2 },
      T3: { count: t3, percentage: pct.T3 },
    },
    updatedAt: new Date().toISOString(),
  };
}

/** Mengambil ringkasan kendali Admin lengkap (dengan fallback aman bila server belum dimuat ulang). */
export async function fetchAdminOverview(): Promise<AdminOperationalOverview> {
  try {
    return await api.get<AdminOperationalOverview>('/api/admin/overview');
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      const legacy = await api.get<AdminStats>('/api/admin/stats');
      return mapLegacyStatsToOverview(legacy);
    }
    throw err;
  }
}

/** Format stempel waktu ke format Indonesia WIB, mis. "30 Des 2026, 13.05 WIB". */
export function formatWibTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const formatted = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return `${formatted} WIB`;
}

export function formatNumberId(value: number): string {
  return new Intl.NumberFormat('id-ID').format(value);
}

export function getInitials(name: string | null | undefined): string {
  if (!name) return 'AD';
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
