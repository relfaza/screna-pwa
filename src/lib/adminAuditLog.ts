import type { AuditEntry } from '../../shared/api';
import { ApiError, api } from './api';
import { session } from './session.svelte';

export type AuditActivityFilter =
  | 'semua'
  | 'autentikasi'
  | 'verifikasi_str'
  | 'manajemen_akun'
  | 'uji_regresi'
  | 'publikasi_versi';

export type AuditActivityCategory = Exclude<AuditActivityFilter, 'semua'> | 'lainnya';
export type AuditTimeSort = 'waktu_desc' | 'waktu_asc';

export interface AdminAuditLogItem {
  id: number;
  pelaku: string;
  peran: string | null;
  aksi: string;
  kategori: AuditActivityCategory;
  entitas: string;
  detail: string | null;
  waktu: string;
}

export interface AdminAuditLogListResponse {
  items: AdminAuditLogItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface FetchAdminAuditParams {
  kategori: AuditActivityFilter;
  q: string;
  sort: AuditTimeSort;
  page: number;
  pageSize?: number;
}

const LOCAL_FALLBACK_AUDIT_KEY = 'screna.admin.audit.localFallback';

const LEGACY_ACTION_LABELS: Record<string, string> = {
  LOGIN: 'Login Admin',
  LOGOUT: 'Logout Admin',
  LOGIN_GAGAL: 'Login Gagal',
  LOGIN_ADMIN_GAGAL: 'Login Gagal',
  LOGIN_DITOLAK: 'Login Ditolak',
  LOGIN_TERKUNCI: 'Login Terkunci',
  DOKTER_VERIFIKASI: 'Menyetujui Verifikasi STR',
  DOKTER_TOLAK: 'Menolak Verifikasi STR',
  AKUN_NONAKTIFKAN: 'Menonaktifkan Akun',
  AKUN_AKTIFKAN: 'Mengaktifkan Akun',
  KB_REGRESI: 'Menjalankan Uji Keamanan',
  KB_PUBLIKASI: 'Menerbitkan Versi ke Aplikasi',
  KB_VALIDASI: 'Memvalidasi Pembaruan Konten',
  KB_DRAF_BUAT: 'Mengirim Draf untuk Publikasi',
  KB_TAMBAH_SYARAT_KONTEKS: 'Menambahkan Syarat Klinis Baru',
  SEED_POSTGRES_SYSTEM: 'Inisialisasi Sistem',
};

function normalizeAction(aksi: string, peran: string | null): string {
  if (aksi === 'LOGIN' && peran === 'dokter') return 'Login Pakar';
  if (aksi === 'LOGIN' && peran === 'pasien') return 'Login Pasien';
  return LEGACY_ACTION_LABELS[aksi] ?? aksi;
}

function classifyCategory(aksi: string): AuditActivityCategory {
  const lower = aksi.toLowerCase();
  if (lower.includes('login') || lower.includes('logout') || lower.includes('sesi_dicabut') || lower.includes('sandi_')) {
    return 'autentikasi';
  }
  if (lower.includes('verifikasi str') || lower.includes('dokter_verifikasi') || lower.includes('dokter_tolak')) {
    return 'verifikasi_str';
  }
  if (
    lower.includes('menonaktifkan akun') ||
    lower.includes('mengaktifkan kembali akun') ||
    lower.includes('mengaktifkan akun') ||
    lower.includes('menghapus akun') ||
    lower.includes('akun_nonaktifkan') ||
    lower.includes('akun_aktifkan') ||
    lower.includes('registrasi') ||
    lower.includes('profil_ubah')
  ) {
    return 'manajemen_akun';
  }
  if (lower.includes('uji regresi') || lower.includes('kb_regresi')) {
    return 'uji_regresi';
  }
  if (
    lower.includes('mempublikasikan versi') ||
    lower.includes('publikasi') ||
    lower.includes('draf') ||
    lower.includes('kb_validasi') ||
    lower.includes('kb_publikasi')
  ) {
    return 'publikasi_versi';
  }
  return 'lainnya';
}

function formatActor(nama: string | null, peran: string | null): string {
  if (nama) {
    if (peran === 'admin' && !nama.toLowerCase().includes('(admin)')) return `${nama} (Admin)`;
    return nama;
  }
  if (peran === 'admin') return 'Admin Sistem (Admin)';
  if (peran === 'dokter') return 'Dokter Pakar';
  return 'Sistem Screna';
}

function formatEntity(entitas: string, entitasId: string | null): string {
  if (entitas === 'users') return 'Sistem';
  if (entitas === 'versi_kb') return entitasId ? `Basis Pengetahuan • v${entitasId}` : 'Basis Pengetahuan';
  if (entitas === 'profil_dokter') return entitasId ? `Profil Dokter #${entitasId}` : 'Profil Dokter';
  return entitas;
}

/** Format waktu audit sesuai contoh WIB: "19 Des 2026, 12:30 WIB". */
export function formatAuditWibTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const parts = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${pick('day')} ${pick('month')} ${pick('year')}, ${pick('hour')}:${pick('minute')} WIB`;
}

export function getAuditCsvFilename(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `screna-log-audit-${pick('year')}${pick('month')}${pick('day')}.csv`;
}

export function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildAuditCsv(items: AdminAuditLogItem[]): string {
  const lines = [
    'Pelaku,Aksi,Entitas,Waktu',
    ...items.map((item) =>
      [
        escapeCsvCell(item.pelaku),
        escapeCsvCell(item.aksi),
        escapeCsvCell(item.entitas),
        escapeCsvCell(formatAuditWibTime(item.waktu)),
      ].join(',')
    ),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

export function appendLocalFallbackAudit(entry: { aksi: string; entitas: string; detail?: string }): void {
  try {
    const raw = sessionStorage.getItem(LOCAL_FALLBACK_AUDIT_KEY);
    const list: AdminAuditLogItem[] = raw ? (JSON.parse(raw) as AdminAuditLogItem[]) : [];
    const actor = formatActor(session.user?.nama ?? 'Admin Sistem', session.user?.peran ?? 'admin');
    list.unshift({
      id: Date.now() + Math.floor(Math.random() * 1000),
      pelaku: actor,
      peran: session.user?.peran ?? 'admin',
      aksi: entry.aksi,
      kategori: classifyCategory(entry.aksi),
      entitas: entry.entitas,
      detail: entry.detail ?? null,
      waktu: new Date().toISOString(),
    });
    sessionStorage.setItem(LOCAL_FALLBACK_AUDIT_KEY, JSON.stringify(list.slice(0, 100)));
  } catch {
    // abaikan
  }
}

function readLocalFallbackAudits(): AdminAuditLogItem[] {
  try {
    const raw = sessionStorage.getItem(LOCAL_FALLBACK_AUDIT_KEY);
    return raw ? (JSON.parse(raw) as AdminAuditLogItem[]) : [];
  } catch {
    return [];
  }
}

async function fetchAuditFallbackAll(params: {
  kategori: AuditActivityFilter;
  q: string;
  sort: AuditTimeSort;
}): Promise<AdminAuditLogItem[]> {
  const legacy = await api.get<AuditEntry[]>('/api/admin/audit?limit=300');
  const mapped: AdminAuditLogItem[] = legacy.map((entry) => {
    const aksi = normalizeAction(entry.aksi, entry.peran);
    return {
      id: entry.id,
      pelaku: formatActor(entry.userName, entry.peran),
      peran: entry.peran,
      aksi,
      kategori: classifyCategory(aksi),
      entitas: formatEntity(entry.entitas, entry.entitasId),
      detail: entry.detail,
      waktu: entry.waktu,
    };
  });

  let merged = [...readLocalFallbackAudits(), ...mapped];

  if (params.kategori !== 'semua') {
    merged = merged.filter((item) => item.kategori === params.kategori);
  }

  const q = params.q.trim().toLowerCase();
  if (q) {
    merged = merged.filter(
      (item) =>
        item.pelaku.toLowerCase().includes(q) ||
        item.aksi.toLowerCase().includes(q) ||
        item.entitas.toLowerCase().includes(q) ||
        (item.detail ?? '').toLowerCase().includes(q)
    );
  }

  merged.sort((a, b) => {
    const diff = new Date(a.waktu).getTime() - new Date(b.waktu).getTime();
    return params.sort === 'waktu_asc' ? diff : -diff;
  });

  return merged;
}

export async function fetchAdminAuditLogs(params: FetchAdminAuditParams): Promise<AdminAuditLogListResponse> {
  const qs = new URLSearchParams();
  if (params.kategori !== 'semua') qs.set('kategori', params.kategori);
  if (params.q.trim()) qs.set('q', params.q.trim());
  qs.set('sort', params.sort);
  qs.set('page', String(params.page));
  qs.set('pageSize', String(params.pageSize ?? 5));

  try {
    return await api.get<AdminAuditLogListResponse>(`/api/admin/audit-logs?${qs}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      const all = await fetchAuditFallbackAll(params);
      const pageSize = params.pageSize ?? 5;
      const total = all.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const page = Math.min(Math.max(1, params.page), totalPages);
      const offset = (page - 1) * pageSize;
      return {
        items: all.slice(offset, offset + pageSize),
        total,
        page,
        pageSize,
        totalPages,
      };
    }
    throw err;
  }
}

function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Mengunduh Log Audit sesuai filter & pencarian aktif sebagai screna-log-audit-YYYYMMDD.csv. */
export async function exportAdminAuditCsv(params: {
  kategori: AuditActivityFilter;
  q: string;
  sort: AuditTimeSort;
}): Promise<string> {
  const filename = getAuditCsvFilename();
  const qs = new URLSearchParams();
  if (params.kategori !== 'semua') qs.set('kategori', params.kategori);
  if (params.q.trim()) qs.set('q', params.q.trim());
  qs.set('sort', params.sort);

  const headers: Record<string, string> = {};
  if (session.token) headers.authorization = `Bearer ${session.token}`;

  const res = await fetch(`/api/admin/audit-logs/export?${qs}`, { method: 'GET', headers });
  if (res.ok) {
    const csvText = await res.text();
    triggerCsvDownload(csvText, filename);
    return filename;
  }

  if (res.status === 404) {
    const all = await fetchAuditFallbackAll(params);
    triggerCsvDownload(buildAuditCsv(all), filename);
    return filename;
  }

  const data = await res.json().catch(() => null);
  throw new ApiError(res.status, (data && data.error) || `Gagal mengekspor CSV (${res.status}).`);
}
