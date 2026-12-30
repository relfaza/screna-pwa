import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { AuthResponse } from '../../shared/api';
import type { DoctorVerificationStatus } from '../../shared/types';
import { loadUserProfile, signAuthToken, verifyPassword, writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, HttpError, requireUser } from '../lib/http';
import { ensurePakarSetup, signResubmitToken, type PakarSummary } from './pakarAuth';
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

export type AdminAuthResponse =
  | (AuthResponse & {
      status: 'VERIFIED';
      auditLog: AdminLoginAuditSummary;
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

function validateIdentityFormat(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Email atau nomor HP wajib diisi.';
  if (/[A-Za-z@]/.test(value)) {
    return EMAIL_RE.test(value) ? null : 'Format email tidak valid.';
  }
  const compact = value.replace(/[\s\-().]/g, '');
  return PHONE_RE.test(compact) ? null : 'Format nomor HP tidak valid (9-15 digit angka).';
}

export const adminAuthRoutes = ({ db }: AppContext) =>
  new Elysia({ prefix: '/api/admin/auth' }).post(
    '/login',
    async ({ body, headers }): Promise<AdminAuthResponse> => {
      await ensurePakarSetup(db);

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
      if (row && row.peran === 'pasien' && verifyPassword(body.password, row.password_hash)) {
        await writeAuditLog(db, {
          userId: row.id,
          peran: row.peran,
          aksi: 'LOGIN_DITOLAK',
          entitas: 'Sistem',
          entitasId: row.id,
          detail: 'Akun pasien mencoba masuk ke portal web staf Screna',
          ip,
        });
        throw new HttpError(
          403,
          'Portal ini khusus Admin dan Ahli Pakar. Pasien silakan masuk menggunakan aplikasi Android Screna.'
        );
      }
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

      await resetLoginFailures(db, identity.key);

      const user = (await loadUserProfile(db, row.id))!;

      // Pengecekan status verifikasi STR khusus untuk akun Pakar (dokter)
      if (user.peran === 'dokter') {
        const docMeta = await db.query<{
          status_verifikasi: DoctorVerificationStatus;
          catatan_verifikasi: string | null;
          alasan_nonaktif: string | null;
        }>(
          `SELECT pd.status_verifikasi, pd.catatan_verifikasi, u.alasan_nonaktif
           FROM users u LEFT JOIN profil_dokter pd ON pd.user_id = u.id
           WHERE u.id = $1`,
          [row.id]
        );
        const meta = docMeta.rows[0];
        const statusVerifikasi: DoctorVerificationStatus = meta?.status_verifikasi ?? user.statusVerifikasi ?? 'PENDING';
        const pakar: PakarSummary = {
          id: user.id,
          nama: user.nama,
          email: user.email,
          noHp: user.noHp,
          nomorStr: user.nomorStr ?? null,
          spesialisasi: user.spesialisasi ?? null,
          instansi: user.instansi ?? null,
          statusVerifikasi,
        };

        if (statusVerifikasi === 'PENDING') {
          await writeAuditLog(db, {
            userId: user.id,
            peran: user.peran,
            aksi: 'Login Pakar (Menunggu Verifikasi)',
            entitas: 'Sistem',
            entitasId: user.id,
            detail: `${user.nama} mencoba masuk, status STR masih Menunggu Verifikasi`,
            ip,
          });
          return { status: 'PENDING', pakar };
        }

        if (statusVerifikasi === 'REJECTED') {
          const alasanPenolakan =
            meta?.catatan_verifikasi?.trim() ||
            meta?.alasan_nonaktif?.trim() ||
            'Verifikasi STR ditolak oleh Admin. Silakan unggah ulang dokumen STR Anda.';
          await writeAuditLog(db, {
            userId: user.id,
            peran: user.peran,
            aksi: 'Login Pakar (STR Ditolak)',
            entitas: 'Sistem',
            entitasId: user.id,
            detail: `${user.nama} mencoba masuk, status STR Ditolak`,
            ip,
          });
          return {
            status: 'REJECTED',
            alasanPenolakan,
            resubmitToken: signResubmitToken(user.id),
            pakar,
          };
        }
      }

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
        throw new HttpError(403, 'Akun Anda sedang dinonaktifkan. Silakan hubungi Admin.');
      }

      const waktu = new Date().toISOString();
      const aksi: 'Login Admin' | 'Login Pakar' = user.peran === 'admin' ? 'Login Admin' : 'Login Pakar';
      await writeAuditLog(db, {
        userId: user.id,
        peran: user.peran,
        aksi,
        entitas: 'Sistem',
        entitasId: user.id,
        detail: `Pelaku: ${user.nama} (${user.email}), Login melalui Screna Portal`,
        ip,
      });

      const tokenVersi = Number(row.token_versi ?? 0);
      return {
        status: 'VERIFIED',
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
      detail: `Pelaku: ${admin.nama} (${admin.email}), Keluar dari Screna Admin Portal`,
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
