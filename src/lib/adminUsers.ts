import type { AdminDoctorItem, AdminUserItem } from '../../shared/api';
import type { DoctorVerificationStatus } from '../../shared/types';
import { ApiError, api } from './api';
import { session } from './session.svelte';

export type AdminStaffAccountStatus = 'Tertunda' | 'Aktif' | 'Nonaktif';
export type StaffRoleFilter = 'semua' | 'dokter' | 'admin';
export type StaffStatusFilter = 'semua' | 'pending' | 'aktif' | 'nonaktif';
export type StaffSort = 'nama_asc' | 'nama_desc';

export type PatientStatusFilter = 'semua' | 'aktif' | 'nonaktif';
export type PatientSort = 'terbaru' | 'nama_asc' | 'skrining_desc';

export interface AdminStaffItem {
  id: number;
  nama: string;
  email: string;
  noHp: string | null;
  peran: 'dokter' | 'admin';
  nomorStr: string | null;
  spesialisasi: string | null;
  instansi: string | null;
  statusVerifikasi: DoctorVerificationStatus | null;
  catatanVerifikasi: string | null;
  aktif: boolean;
  wajibGantiSandi: boolean;
  alasanNonaktif: string | null;
  statusAkun: AdminStaffAccountStatus;
  versiDisusun: number;
  validasiSelesai: number;
  terakhirAktif: string | null;
  isSelf: boolean;
  createdAt: string;
}

export interface AdminStaffListResponse {
  items: AdminStaffItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminPatientItem {
  id: number;
  nama: string;
  email: string;
  noHp: string | null;
  jenisKelamin: string | null;
  kelompokUsia: string;
  kelompokRentanManual: boolean;
  punyaRiwayatAlergi: boolean;
  disclaimerDisetujui: boolean;
  kebijakanPrivasiDisetujui: boolean;
  aktif: boolean;
  alasanNonaktif: string | null;
  jumlahSkrining: number;
  skriningTerakhirPada: string | null;
  createdAt: string;
}

export interface AdminPatientListResponse {
  items: AdminPatientItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  ringkasan: {
    totalPasien: number;
    aktif: number;
    nonaktif: number;
    baru7Hari: number;
    patuhPrivasi: number;
  };
}

export interface AdminStaffActionResponse {
  ok: true;
  message: string;
  item?: AdminStaffItem;
  temporaryPassword?: string;
}

export interface CreatePakarStaffPayload {
  nama: string;
  email: string;
  noHp?: string;
  nomorStr: string;
  spesialisasi?: string;
  instansi?: string;
  passwordSementara?: string;
  statusVerifikasi?: 'VERIFIED' | 'PENDING';
}

export interface FetchAdminStaffParams {
  peran: StaffRoleFilter;
  status?: StaffStatusFilter;
  q: string;
  sort: StaffSort;
  page: number;
  pageSize?: number;
}

export interface FetchAdminPatientsParams {
  status: PatientStatusFilter;
  q: string;
  sort: PatientSort;
  page: number;
  pageSize?: number;
}

function deriveStatusAkun(
  peran: 'dokter' | 'admin',
  aktif: boolean,
  statusVerifikasi: DoctorVerificationStatus | null
): AdminStaffAccountStatus {
  if (!aktif) return 'Nonaktif';
  if (peran === 'dokter' && statusVerifikasi === 'PENDING') return 'Tertunda';
  if (peran === 'dokter' && statusVerifikasi === 'REJECTED') return 'Nonaktif';
  return 'Aktif';
}

async function fetchAdminStaffFallback(params: FetchAdminStaffParams): Promise<AdminStaffListResponse> {
  const [users, doctors] = await Promise.all([
    api.get<AdminUserItem[]>('/api/admin/users'),
    api.get<AdminDoctorItem[]>('/api/admin/doctors'),
  ]);

  const doctorMap = new Map<number, AdminDoctorItem>(doctors.map((d) => [d.userId, d]));
  const currentId = session.user?.id ?? -1;

  let merged: AdminStaffItem[] = users
    .filter((u): u is AdminUserItem & { peran: 'dokter' | 'admin' } => u.peran === 'dokter' || u.peran === 'admin')
    .map((u) => {
      const doc = doctorMap.get(u.id);
      const statusVerifikasi = doc?.status ?? u.statusVerifikasi ?? null;
      return {
        id: u.id,
        nama: u.nama,
        email: u.email,
        noHp: doc?.noHp ?? null,
        peran: u.peran,
        nomorStr: doc?.nomorStr ?? null,
        spesialisasi: doc?.spesialisasi ?? null,
        instansi: doc?.instansi ?? null,
        statusVerifikasi,
        catatanVerifikasi: doc?.catatan ?? null,
        aktif: u.aktif,
        wajibGantiSandi: false,
        alasanNonaktif: u.alasanNonaktif,
        statusAkun: deriveStatusAkun(u.peran, u.aktif, statusVerifikasi),
        versiDisusun: 0,
        validasiSelesai: 0,
        terakhirAktif: null,
        isSelf: u.id === currentId,
        createdAt: u.createdAt,
      };
    });

  if (params.peran !== 'semua') {
    merged = merged.filter((item) => item.peran === params.peran);
  }
  if (params.status === 'pending') {
    merged = merged.filter((item) => item.statusAkun === 'Tertunda');
  } else if (params.status === 'aktif') {
    merged = merged.filter((item) => item.statusAkun === 'Aktif');
  } else if (params.status === 'nonaktif') {
    merged = merged.filter((item) => item.statusAkun === 'Nonaktif');
  }

  const q = params.q.trim().toLowerCase();
  if (q) {
    merged = merged.filter(
      (item) =>
        item.nama.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        (item.nomorStr ?? '').toLowerCase().includes(q) ||
        (item.spesialisasi ?? '').toLowerCase().includes(q) ||
        (item.instansi ?? '').toLowerCase().includes(q)
    );
  }

  merged.sort((a, b) => {
    const cmp = a.nama.localeCompare(b.nama, 'id', { sensitivity: 'base' });
    return params.sort === 'nama_desc' ? -cmp : cmp;
  });

  const pageSize = params.pageSize ?? 8;
  const total = merged.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, params.page), totalPages);
  const start = (page - 1) * pageSize;

  return {
    items: merged.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function fetchAdminStaff(params: FetchAdminStaffParams): Promise<AdminStaffListResponse> {
  const qs = new URLSearchParams();
  if (params.peran !== 'semua') qs.set('peran', params.peran);
  if (params.status && params.status !== 'semua') qs.set('status', params.status);
  if (params.q.trim()) qs.set('q', params.q.trim());
  qs.set('sort', params.sort);
  qs.set('page', String(params.page));
  qs.set('pageSize', String(params.pageSize ?? 8));

  try {
    return await api.get<AdminStaffListResponse>(`/api/admin/staff?${qs}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return fetchAdminStaffFallback(params);
    }
    throw err;
  }
}

export async function fetchAdminPatients(params: FetchAdminPatientsParams): Promise<AdminPatientListResponse> {
  const qs = new URLSearchParams();
  if (params.status !== 'semua') qs.set('status', params.status);
  if (params.q.trim()) qs.set('q', params.q.trim());
  qs.set('sort', params.sort);
  qs.set('page', String(params.page));
  qs.set('pageSize', String(params.pageSize ?? 8));

  return api.get<AdminPatientListResponse>(`/api/admin/patients?${qs}`);
}

export async function updatePatientAccountStatus(
  userId: number,
  aktif: boolean,
  alasan?: string
): Promise<{ ok: true; aktif: boolean; message: string }> {
  return api.post(`/api/admin/patients/${userId}/status`, {
    aktif,
    alasan: alasan?.trim() || undefined,
  });
}

export async function approveStaffStr(userId: number, nama: string): Promise<AdminStaffActionResponse> {
  try {
    return await api.post<AdminStaffActionResponse>(`/api/admin/staff/${userId}/approve-str`, {});
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      await api.post(`/api/admin/doctors/${userId}/verify`, { status: 'VERIFIED' });
      return { ok: true, message: `Verifikasi STR ${nama} disetujui dan akun diaktifkan.` };
    }
    throw err;
  }
}

export async function rejectStaffStr(userId: number, nama: string, alasan?: string): Promise<AdminStaffActionResponse> {
  const reason = alasan?.trim() || 'Verifikasi STR ditolak oleh Admin';
  try {
    return await api.post<AdminStaffActionResponse>(`/api/admin/staff/${userId}/reject-str`, {
      alasan: alasan?.trim() || undefined,
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      await api.post(`/api/admin/doctors/${userId}/verify`, { status: 'REJECTED', catatan: reason });
      await api.post(`/api/admin/users/${userId}/status`, { aktif: false, alasan: reason });
      return { ok: true, message: `Verifikasi STR ${nama} ditolak dan akun dinonaktifkan.` };
    }
    throw err;
  }
}

export async function deactivateStaffAccount(
  userId: number,
  nama: string,
  alasan?: string
): Promise<AdminStaffActionResponse> {
  const reason = alasan?.trim() || 'Dinonaktifkan oleh Admin';
  try {
    return await api.post<AdminStaffActionResponse>(`/api/admin/staff/${userId}/deactivate`, {
      alasan: alasan?.trim() || undefined,
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      await api.post(`/api/admin/users/${userId}/status`, { aktif: false, alasan: reason });
      return { ok: true, message: `Akun ${nama} berhasil dinonaktifkan.` };
    }
    throw err;
  }
}

export async function activateStaffAccount(userId: number, nama: string): Promise<AdminStaffActionResponse> {
  try {
    return await api.post<AdminStaffActionResponse>(`/api/admin/staff/${userId}/activate`, {});
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      await api.post(`/api/admin/users/${userId}/status`, { aktif: true });
      return { ok: true, message: `Akun ${nama} berhasil diaktifkan kembali.` };
    }
    throw err;
  }
}

export async function deleteStaffAccount(userId: number): Promise<AdminStaffActionResponse> {
  return api.del<AdminStaffActionResponse>(`/api/admin/staff/${userId}`);
}

export async function createPakarStaff(payload: CreatePakarStaffPayload): Promise<AdminStaffActionResponse> {
  return api.post<AdminStaffActionResponse>('/api/admin/staff', payload);
}

export interface UpdateStaffAccountPayload {
  nama?: string;
  noHp?: string | null;
  nomorStr?: string;
  spesialisasi?: string;
  instansi?: string;
}

export async function updateStaffAccount(
  userId: number,
  payload: UpdateStaffAccountPayload
): Promise<AdminStaffActionResponse> {
  return api.patch<AdminStaffActionResponse>(`/api/admin/staff/${userId}`, payload);
}

export async function resetStaffPassword(
  userId: number,
  passwordSementara?: string
): Promise<AdminStaffActionResponse> {
  return api.post<AdminStaffActionResponse>(`/api/admin/staff/${userId}/reset-password`, {
    passwordSementara: passwordSementara?.trim() || undefined,
  });
}
