import type { OtpChallenge } from '../../shared/api';
import type { DoctorVerificationStatus, UserProfile } from '../../shared/types';
import { ApiError, api } from './api';

export interface PakarSummary {
  id: number;
  nama: string;
  email: string;
  noHp: string | null;
  nomorStr: string | null;
  spesialisasi: string | null;
  instansi: string | null;
  statusVerifikasi: DoctorVerificationStatus;
}

export type PakarLoginResponse =
  | {
      status: 'VERIFIED';
      token: string;
      user: UserProfile;
    }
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

export interface PakarRegisterPayload {
  nama: string;
  email: string;
  noHp: string;
  tanggalLahir: string;
  jenisKelamin: 'L' | 'P';
  password: string;
  konfirmasiPassword: string;
  nomorStr: string;
  spesialisasi: string;
  instansi: string;
  dokumenStrNama: string;
  setujuKebijakanPrivasi: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?\d{9,15}$/;
const FLASH_KEY = 'screna.pakar.flash';

export function validatePakarIdentity(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Email atau nomor HP wajib diisi.';
  if (/[A-Za-z@]/.test(value)) {
    return EMAIL_RE.test(value) ? null : 'Format email tidak valid. Contoh: dokter@screna.id';
  }
  const compact = value.replace(/[\s\-().]/g, '');
  return PHONE_RE.test(compact) ? null : 'Format nomor HP tidak valid (9–15 digit angka).';
}

export function validatePakarEmail(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Email wajib diisi.';
  return EMAIL_RE.test(value) ? null : 'Format email tidak valid. Contoh: dokter@screna.id';
}

export function validatePakarPhone(raw: string): string | null {
  const compact = raw.trim().replace(/[\s\-().]/g, '');
  if (!compact) return 'Nomor HP wajib diisi.';
  return PHONE_RE.test(compact) ? null : 'Nomor HP tidak valid (9–15 digit angka).';
}

export function validatePakarPassword(pw: string): string | null {
  if (!pw) return 'Kata sandi wajib diisi.';
  if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
    return 'Kata sandi minimal 8 karakter dan mengandung kombinasi huruf serta angka.';
  }
  return null;
}

export function validatePakarStr(raw: string): string | null {
  const cleaned = raw.trim();
  const digits = cleaned.replace(/\D/g, '');
  if (!cleaned) return 'Nomor STR wajib diisi.';
  if (digits.length < 6 || digits.length > 20 || cleaned.length > 32) {
    return 'Nomor STR harus terdiri dari 6–20 digit angka (contoh: 31.1.1.100.4.24.209184).';
  }
  return null;
}

export function setPakarFlash(message: string): void {
  try {
    sessionStorage.setItem(FLASH_KEY, message);
  } catch {
    // abaikan
  }
}

export function consumePakarFlash(): string | null {
  try {
    const msg = sessionStorage.getItem(FLASH_KEY);
    if (msg) sessionStorage.removeItem(FLASH_KEY);
    return msg;
  } catch {
    return null;
  }
}

export async function loginPakar(identitas: string, password: string): Promise<PakarLoginResponse> {
  return api.post<PakarLoginResponse>('/api/pakar/auth/login', {
    identitas: identitas.trim(),
    password,
  });
}

export async function registerPakar(
  payload: PakarRegisterPayload
): Promise<{ ok: true; userId: number; statusVerifikasi: 'PENDING'; message: string }> {
  return api.post('/api/pakar/auth/register', payload);
}

export async function resubmitPakarStr(payload: {
  resubmitToken: string;
  nomorStr: string;
  dokumenStrNama: string;
}): Promise<{ ok: true; status: 'PENDING'; pakar: PakarSummary; message: string }> {
  return api.post('/api/pakar/auth/resubmit-str', payload);
}

export async function requestPakarPasswordReset(email: string): Promise<OtpChallenge> {
  try {
    return await api.post<OtpChallenge>('/api/pakar/auth/forgot-password', { email: email.trim().toLowerCase() });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return api.post<OtpChallenge>('/api/auth/password/forgot', { identitas: email.trim().toLowerCase() });
    }
    throw err;
  }
}

export async function confirmPakarPasswordReset(payload: {
  ref: string;
  kode: string;
  passwordBaru: string;
  konfirmasiPassword: string;
}): Promise<{ ok: true; message?: string }> {
  try {
    return await api.post('/api/pakar/auth/reset-password', payload);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return api.post('/api/auth/password/reset', payload);
    }
    throw err;
  }
}

export async function recordPakarLogoutAudit(): Promise<void> {
  try {
    await api.post('/api/pakar/auth/logout', {});
  } catch {
    // Abaikan agar proses keluar tetap lancar.
  }
}
