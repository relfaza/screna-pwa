import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { AuthResponse } from '../../shared/api';
import { loadUserProfile, signAuthToken, verifyPassword, writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, HttpError, requireUser } from '../lib/http';
import {
  findUserByIdentity,
  lockedError,
  lockRemaining,
  normalizeIdentity,
  recordLoginFailure,
  resetLoginFailures,
} from '../services/authService';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?\d{9,15}$/;
const INVALID_ADMIN_CREDENTIALS = 'Email/No. HP atau kata sandi salah';

export interface AdminLoginAuditSummary {
  pelaku: string;
  aksi: 'Login Admin' | 'Login Pakar' | 'Logout Admin';
  entitas: 'Sistem';
  waktu: string;
}

export interface AdminAuthResponse extends AuthResponse {
  auditLog: AdminLoginAuditSummary;
}

function validateIdentityFormat(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Email atau nomor HP wajib diisi.';
  if (/[A-Za-z@]/.test(value)) {
    return EMAIL_RE.test(value) ? null : 'Format email tidak valid.';
  }
  const compact = value.replace(/[\s\-().]/g, '');
  return PHONE_RE.test(compact) ? null : 'Format nomor HP tidak valid (9–15 digit angka).';
}

export const adminAuthRoutes = ({ db }: AppContext) =>
  new Elysia({ prefix: '/api/admin/auth' }).post(
    '/login',
    async ({ body, headers }): Promise<AdminAuthResponse> => {
      const rawIdentity = body.identitas.trim();
      const formatError = validateIdentityFormat(rawIdentity);
      if (formatError) throw badRequest(formatError);
      if (!body.password) throw badRequest('Kata sandi wajib diisi.');

      const identity = normalizeIdentity(rawIdentity);
      const ip = clientIp(headers);

      const locked = await lockRemaining(db, identity.key);
      if (locked > 0) {
        await writeAuditLog(db, {
          aksi: 'LOGIN_TERKUNCI',
          entitas: 'Sistem',
          detail: `Percobaan login Admin saat akun terkunci untuk ${identity.value}`,
          ip,
        });
        throw lockedError(locked);
      }

      const row = await findUserByIdentity(db, identity);
      const isValidStaff = Boolean(
        row && (row.peran === 'admin' || row.peran === 'dokter') && verifyPassword(body.password, row.password_hash)
      );

      if (!isValidStaff || !row) {
        await writeAuditLog(db, {
          userId: row?.id ?? null,
          peran: row?.peran ?? null,
          aksi: 'LOGIN_ADMIN_GAGAL',
          entitas: 'Sistem',
          entitasId: row?.id ?? null,
          detail: `Percobaan login gagal untuk ${identity.value}`,
          ip,
        });
        const lockedNow = await recordLoginFailure(db, identity.key);
        if (lockedNow > 0) throw lockedError(lockedNow);
        throw new HttpError(401, INVALID_ADMIN_CREDENTIALS);
      }

      const user = (await loadUserProfile(db, row.id))!;
      if (user.aktif === false) {
        await writeAuditLog(db, {
          userId: user.id,
          peran: user.peran,
          aksi: 'LOGIN_DITOLAK',
          entitas: 'Sistem',
          entitasId: user.id,
          detail: 'Login ditolak: akun dinonaktifkan',
          ip,
        });
        throw new HttpError(403, 'Akun Anda sedang dinonaktifkan. Hubungi administrator sistem.');
      }

      await resetLoginFailures(db, identity.key);

      const waktu = new Date().toISOString();
      const aksi: 'Login Admin' | 'Login Pakar' = user.peran === 'admin' ? 'Login Admin' : 'Login Pakar';
      await writeAuditLog(db, {
        userId: user.id,
        peran: user.peran,
        aksi,
        entitas: 'Sistem',
        entitasId: user.id,
        detail: `Pelaku: ${user.nama} (${user.email}) — Login melalui Screna Portal`,
        ip,
      });

      const tokenVersi = Number(row.token_versi ?? 0);
      return {
        token: signAuthToken({ userId: user.id, peran: user.peran, tv: tokenVersi }),
        user,
        auditLog: {
          pelaku: user.nama,
          aksi,
          entitas: 'Sistem',
          waktu,
        },
      };
    },
    {
      body: t.Object({
        identitas: t.String(),
        password: t.String(),
      }),
    }
  )
  .post('/logout', async ({ headers }): Promise<{ ok: true; auditLog: AdminLoginAuditSummary }> => {
    const admin = await requireUser(db, headers, { roles: ['admin'] });
    const waktu = new Date().toISOString();
    await writeAuditLog(db, {
      userId: admin.id,
      peran: admin.peran,
      aksi: 'Logout Admin',
      entitas: 'Sistem',
      entitasId: admin.id,
      detail: `Pelaku: ${admin.nama} (${admin.email}) — Keluar dari Screna Admin Portal`,
      ip: clientIp(headers),
    });
    return {
      ok: true,
      auditLog: {
        pelaku: admin.nama,
        aksi: 'Logout Admin',
        entitas: 'Sistem',
        waktu,
      },
    };
  });
