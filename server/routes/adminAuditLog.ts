import { Elysia } from 'elysia';
import type { AppContext } from '../context';
import { cleanTechnicalCodes } from '../../shared/clinicalLabels';
import { requireUser, toIso } from '../lib/http';

export type AuditActivityCategory =
  | 'autentikasi'
  | 'verifikasi_str'
  | 'manajemen_akun'
  | 'uji_regresi'
  | 'publikasi_versi'
  | 'lainnya';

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

interface RawAuditRow {
  id: number;
  waktu: Date | string;
  nama: string | null;
  peran: string | null;
  aksi: string;
  entitas: string;
  entitas_id: string | null;
  detail: string | null;
}

const LEGACY_ACTION_LABELS: Record<string, string> = {
  LOGIN: 'Masuk Portal Admin',
  LOGOUT: 'Keluar Portal Admin',
  LOGIN_GAGAL: 'Percobaan Masuk Gagal',
  LOGIN_ADMIN_GAGAL: 'Percobaan Masuk Gagal',
  LOGIN_DITOLAK: 'Akses Masuk Ditolak',
  LOGIN_TERKUNCI: 'Akun Terkunci Sementara',
  DOKTER_VERIFIKASI: 'Menyetujui Verifikasi STR',
  DOKTER_TOLAK: 'Menolak Verifikasi STR',
  AKUN_NONAKTIFKAN: 'Menonaktifkan Akun',
  AKUN_AKTIFKAN: 'Mengaktifkan Akun',
  AKUN_HAPUS: 'Menghapus Akun',
  KB_BUAT_DRAF: 'Membuat Draf Pembaruan',
  KB_DRAF_BUAT: 'Membuat Draf Pembaruan',
  KB_UBAH_ATURAN: 'Memperbarui Logika Penentuan',
  KB_TAMBAH_ATURAN: 'Menambah Logika Penentuan',
  KB_HAPUS_ATURAN: 'Menghapus Logika Penentuan',
  KB_REGRESI: 'Menjalankan Uji Keamanan',
  KB_UJI_REGRESI: 'Menjalankan Uji Keamanan',
  KB_PUBLIKASI: 'Menerbitkan Versi ke Aplikasi',
  KB_VALIDASI: 'Validasi Silang Dokter',
  KB_VALIDASI_DOKTER: 'Validasi Silang Dokter',
  KB_MINTA_REVISI: 'Meminta Revisi Konten',
  KB_TAMBAH_GEJALA: 'Menambah Pertanyaan Skrining',
  KB_UBAH_GEJALA: 'Memperbarui Pertanyaan Skrining',
  KB_GEJALA_UBAH: 'Memperbarui Pertanyaan Skrining',
  KB_UBAH_JALUR: 'Memperbarui Alur Pertanyaan',
  KB_JALUR_UBAH: 'Memperbarui Alur Pertanyaan',
  KB_SINKRON_PRESET_MOBILE: 'Menyelaraskan Paket Aplikasi',
  KB_PRESET_SYNC: 'Menyelaraskan Paket Aplikasi',
  KB_UBAH_PENYAKIT: 'Memperbarui Profil Penyakit',
  KB_PENYAKIT_UBAH: 'Memperbarui Profil Penyakit',
  KB_UBAH_PANDUAN: 'Memperbarui Panduan Edukasi',
  KB_HAPUS_PANDUAN: 'Menghapus Panduan Edukasi',
  KB_EDUKASI_UBAH: 'Memperbarui Panduan Edukasi',
  KB_UBAH_TRIASE: 'Memperbarui Tingkat Penanganan',
  KB_TAMBAH_SYARAT_KONTEKS: 'Menambahkan Syarat Klinis Baru',
  KB_UBAH_FAKTA_KONTEKS: 'Memperbarui Konteks Skrining',
  BERBAGI_BUAT: 'Berbagi Ringkasan Skrining',
  BERBAGI_DIBUKA: 'Membuka Ringkasan Pasien',
  BERBAGI_CATATAN: 'Menambah Catatan Dokter',
  BERBAGI_CABUT: 'Mencabut Izin Berbagi',
  PERSETUJUAN_DISCLAIMER: 'Menyetujui Pernyataan Layanan',
  PROFIL_UBAH: 'Memperbarui Profil Akun',
  SANDI_UBAH: 'Mengubah Kata Sandi',
  SANDI_DIUBAH: 'Mengubah Kata Sandi',
  'Memperbarui Data Dokter': 'Memperbarui Data Dokter',
  SEED_POSTGRES_SYSTEM: 'Inisialisasi Sistem',
};

export function normalizeAuditActionLabel(aksi: string, peran: string | null): string {
  if (aksi === 'LOGIN' && peran === 'dokter') return 'Masuk Portal Dokter';
  if (aksi === 'LOGIN' && peran === 'pasien') return 'Masuk Aplikasi Pasien';
  return LEGACY_ACTION_LABELS[aksi] ?? cleanTechnicalCodes(aksi);
}

export function classifyAuditCategory(aksi: string): AuditActivityCategory {
  const lower = aksi.toLowerCase();
  if (
    lower.includes('login') ||
    lower.includes('logout') ||
    lower.includes('masuk') ||
    lower.includes('keluar') ||
    lower.includes('terkunci') ||
    lower.includes('sesi_dicabut') ||
    lower.includes('sandi_') ||
    lower.includes('kata sandi') ||
    lower.includes('mereset kata sandi')
  ) {
    return 'autentikasi';
  }
  if (lower.includes('verifikasi str') || lower.includes('dokter_verifikasi') || lower.includes('dokter_tolak')) {
    return 'verifikasi_str';
  }
  if (
    lower.includes('membuat akun') ||
    lower.includes('memperbarui data dokter') ||
    lower.includes('memperbarui data staf') ||
    lower.includes('menonaktifkan akun') ||
    lower.includes('mengaktifkan kembali akun') ||
    lower.includes('mengaktifkan akun') ||
    lower.includes('menghapus akun') ||
    lower.includes('akun_') ||
    lower.includes('registrasi') ||
    lower.includes('profil_ubah') ||
    lower.includes('profil akun') ||
    lower.includes('persetujuan layanan')
  ) {
    return 'manajemen_akun';
  }
  if (lower.includes('uji regresi') || lower.includes('uji keamanan') || lower.includes('kb_regresi')) {
    return 'uji_regresi';
  }
  if (
    lower.includes('mempublikasikan') ||
    lower.includes('menerbitkan') ||
    lower.includes('publikasi') ||
    lower.includes('validasi silang') ||
    lower.includes('draf') ||
    lower.includes('revisi') ||
    lower.includes('pertanyaan') ||
    lower.includes('profil penyakit') ||
    lower.includes('panduan edukasi') ||
    lower.includes('logika penentuan') ||
    lower.includes('alur') ||
    lower.includes('paket aplikasi') ||
    lower.includes('tingkat penanganan') ||
    lower.includes('konteks skrining') ||
    lower.includes('kb_')
  ) {
    return 'publikasi_versi';
  }
  return 'lainnya';
}

function formatActor(nama: string | null, peran: string | null): string {
  if (nama) {
    const cleanName = cleanTechnicalCodes(nama);
    if (peran === 'admin' && !cleanName.toLowerCase().includes('(admin)')) {
      return `${cleanName} (Admin)`;
    }
    return cleanName;
  }
  if (peran === 'admin') return 'Admin Sistem Screna';
  if (peran === 'dokter') return 'Dokter Pakar';
  return 'Sistem Screna';
}

function formatEntity(entitas: string, entitasId: string | null): string {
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

function formatWibCsvTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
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

function wibDateStamp(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${pick('year')}${pick('month')}${pick('day')}`;
}

export function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function mapRawRow(r: RawAuditRow): AdminAuditLogItem {
  const aksiLabel = normalizeAuditActionLabel(r.aksi, r.peran);
  return {
    id: r.id,
    pelaku: formatActor(r.nama, r.peran),
    peran: r.peran,
    aksi: aksiLabel,
    kategori: classifyAuditCategory(aksiLabel),
    entitas: formatEntity(r.entitas, r.entitas_id),
    detail: r.detail ? cleanTechnicalCodes(r.detail) : null,
    waktu: toIso(r.waktu),
  };
}

async function queryFilteredAuditLogs(
  db: AppContext['db'],
  opts: { kategori?: string; q?: string; sort?: string }
): Promise<AdminAuditLogItem[]> {
  const sortAsc = String(opts.sort ?? 'waktu_desc').toLowerCase() === 'waktu_asc';
  const orderSql = sortAsc ? 'l.waktu ASC, l.id ASC' : 'l.waktu DESC, l.id DESC';

  const { rows } = await db.query<RawAuditRow>(
    `SELECT l.id, l.waktu, u.nama, l.peran, l.aksi, l.entitas, l.entitas_id, l.detail
     FROM log_audit l
     LEFT JOIN users u ON u.id = l.user_id
     ORDER BY ${orderSql}
     LIMIT 1000`
  );

  let items = rows.map(mapRawRow);

  const kategori = (opts.kategori ?? 'semua').trim().toLowerCase();
  if (kategori && kategori !== 'semua') {
    items = items.filter((item) => item.kategori === kategori);
  }

  const q = (opts.q ?? '').trim().toLowerCase();
  if (q) {
    items = items.filter(
      (item) =>
        item.pelaku.toLowerCase().includes(q) ||
        item.aksi.toLowerCase().includes(q) ||
        item.entitas.toLowerCase().includes(q) ||
        (item.detail ?? '').toLowerCase().includes(q)
    );
  }

  return items;
}

export const adminAuditLogRoutes = ({ db }: AppContext) =>
  new Elysia({ prefix: '/api/admin/audit-logs' })
    .get('/', async ({ headers, query }): Promise<AdminAuditLogListResponse> => {
      await requireUser(db, headers, { roles: ['admin'] });
      const kategori = typeof query.kategori === 'string' ? query.kategori : 'semua';
      const q = typeof query.q === 'string' ? query.q : '';
      const sort = typeof query.sort === 'string' ? query.sort : 'waktu_desc';
      const pageSize = Math.max(1, Math.min(50, Number(query.pageSize) || 5));
      const requestedPage = Math.max(1, Number(query.page) || 1);

      const filtered = await queryFilteredAuditLogs(db, { kategori, q, sort });
      const total = filtered.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const page = Math.min(requestedPage, totalPages);
      const offset = (page - 1) * pageSize;

      return {
        items: filtered.slice(offset, offset + pageSize),
        total,
        page,
        pageSize,
        totalPages,
      };
    })
    .get('/export', async ({ headers, query }) => {
      await requireUser(db, headers, { roles: ['admin'] });
      const kategori = typeof query.kategori === 'string' ? query.kategori : 'semua';
      const q = typeof query.q === 'string' ? query.q : '';
      const sort = typeof query.sort === 'string' ? query.sort : 'waktu_desc';

      const filtered = await queryFilteredAuditLogs(db, { kategori, q, sort });
      const lines = [
        'Pelaku,Aksi,Entitas,Waktu',
        ...filtered.map((item) =>
          [
            escapeCsvCell(item.pelaku),
            escapeCsvCell(item.aksi),
            escapeCsvCell(item.entitas),
            escapeCsvCell(formatWibCsvTime(item.waktu)),
          ].join(',')
        ),
      ];
      const csvBody = '\uFEFF' + lines.join('\r\n');
      const filename = `screna-log-audit-${wibDateStamp()}.csv`;

      return new Response(csvBody, {
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': `attachment; filename="${filename}"`,
          'cache-control': 'no-store',
        },
      });
    });
