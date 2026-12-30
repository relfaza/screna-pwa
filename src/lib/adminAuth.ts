import type { AuthResponse } from '../../shared/api';
import type { PakarSummary } from './pakarAuth';
import { ApiError, api } from './api';

export interface AdminLoginAudit {
  pelaku: string;
  aksi: 'Login Admin' | 'Login Pakar' | 'Logout Admin';
  entitas: 'Sistem';
  waktu: string;
}

export type AdminLoginResponse =
  | (AuthResponse & {
      status: 'VERIFIED';
      auditLog: AdminLoginAudit;
    })
  | {
      status: 'PENDING';
      pakar: PakarSummary;
    }
  | {
      status: 'REJECTED';
      alasanPenolakan: string;
      resubmitToken: string;
      pakar: PakarSummary;
    };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?\d{9,15}$/;
const LAST_AUDIT_KEY = 'screna.admin.lastAudit';

/** Validasi format input Email atau Nomor HP sebelum dikirim ke server. */
export function validateAdminIdentity(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Email atau nomor HP wajib diisi.';

  if (/[A-Za-z@]/.test(value)) {
    return EMAIL_RE.test(value) ? null : 'Format email tidak valid. Contoh: admin@screna.id';
  }

  const compact = value.replace(/[\s\-().]/g, '');
  if (!PHONE_RE.test(compact)) {
    return 'Format nomor HP tidak valid (9-15 digit angka, contoh: 0811000001).';
  }
  return null;
}

function normalizeLegacyStaffResponse(
  res: AuthResponse & { auditLog?: AdminLoginAudit }
): AdminLoginResponse {
  if (res.user.peran !== 'admin' && res.user.peran !== 'dokter') {
    throw new ApiError(401, 'Email/No. HP atau kata sandi salah');
  }
  if (res.user.peran === 'dokter' && res.user.statusVerifikasi === 'PENDING') {
    return {
      status: 'PENDING',
      pakar: {
        id: res.user.id,
        nama: res.user.nama,
        email: res.user.email,
        noHp: res.user.noHp,
        nomorStr: res.user.nomorStr ?? null,
        spesialisasi: res.user.spesialisasi ?? null,
        instansi: res.user.instansi ?? null,
        statusVerifikasi: 'PENDING',
      },
    };
  }
  if (res.user.peran === 'dokter' && res.user.statusVerifikasi === 'REJECTED') {
    return {
      status: 'REJECTED',
      alasanPenolakan: 'Verifikasi STR ditolak oleh Admin. Silakan unggah ulang dokumen STR Anda.',
      resubmitToken: '',
      pakar: {
        id: res.user.id,
        nama: res.user.nama,
        email: res.user.email,
        noHp: res.user.noHp,
        nomorStr: res.user.nomorStr ?? null,
        spesialisasi: res.user.spesialisasi ?? null,
        instansi: res.user.instansi ?? null,
        statusVerifikasi: 'REJECTED',
      },
    };
  }
  return {
    ...res,
    status: 'VERIFIED',
    auditLog: res.auditLog ?? {
      pelaku: res.user.nama,
      aksi: res.user.peran === 'admin' ? 'Login Admin' : 'Login Pakar',
      entitas: 'Sistem',
      waktu: new Date().toISOString(),
    },
  };
}

export async function loginAdmin(identitas: string, password: string): Promise<AdminLoginResponse> {
  const trimmed = identitas.trim();
  try {
    const res = await api.post<AdminLoginResponse>('/api/admin/auth/login', {
      identitas: trimmed,
      password,
    });
    if ('status' in res) return res;
    return normalizeLegacyStaffResponse(res as AuthResponse & { auditLog?: AdminLoginAudit });
  } catch (err) {
    // Fallback ke endpoint auth bawaan (/api/auth/login) bila proses server API belum di-restart.
    if (err instanceof ApiError && err.status === 404) {
      try {
        const res = await api.post<AuthResponse>('/api/auth/login', {
          identitas: trimmed,
          password,
          aplikasi: 'web',
        });
        return normalizeLegacyStaffResponse(res);
      } catch (fallbackErr) {
        if (fallbackErr instanceof ApiError && fallbackErr.status === 401) {
          throw new ApiError(401, 'Email/No. HP atau kata sandi salah');
        }
        throw fallbackErr;
      }
    }
    throw err;
  }
}

export function saveLastAdminAudit(entry: AdminLoginAudit): void {
  try {
    sessionStorage.setItem(LAST_AUDIT_KEY, JSON.stringify(entry));
  } catch {
    // Abaikan bila storage tidak tersedia.
  }
}

export function readLastAdminAudit(): AdminLoginAudit | null {
  try {
    const raw = sessionStorage.getItem(LAST_AUDIT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AdminLoginAudit;
  } catch {
    return null;
  }
}

export function clearLastAdminAudit(): void {
  try {
    sessionStorage.removeItem(LAST_AUDIT_KEY);
  } catch {
    // Abaikan bila storage tidak tersedia.
  }
}

export async function changeOwnPassword(payload: {
  passwordLama: string;
  passwordBaru: string;
  konfirmasiPassword: string;
}): Promise<{ ok: true; token: string; user: AuthResponse['user'] }> {
  return api.patch('/api/users/me/password', payload);
}

/** Catat aktivitas "Logout Admin" ke log_audit (tetap aman bila server belum di-restart). */
export async function recordAdminLogoutAudit(): Promise<void> {
  try {
    await api.post('/api/admin/auth/logout', {});
  } catch {
    // Abaikan error 404/jaringan agar proses keluar sesi Admin tetap lancar.
  }
}
