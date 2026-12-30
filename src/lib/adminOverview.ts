import type { AdminStats } from '../../shared/api';
import { ApiError, api } from './api';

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

/** Mengambil ringkasan operasional anonim (dengan fallback otomatis ke /api/admin/stats bila server belum di-restart). */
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

/** Format stempel waktu ke format Indonesia WIB, mis. "20 Des 2026, 17.25 WIB". */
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
