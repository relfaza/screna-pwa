import crypto from 'node:crypto';
import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { PgDatabase } from '../db/client';
import type { OtpChallenge } from '../../shared/api';
import type { DoctorVerificationStatus, UserProfile } from '../../shared/types';
import { hashPassword, loadUserProfile, signAuthToken, verifyPassword, writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, conflict, HttpError, requireUser } from '../lib/http';
import {
  checkOtp,
  createOtp,
  findOtp,
  findUserByIdentity,
  lockedError,
  lockRemaining,
  maskEmail,
  normalizeIdentity,
  normalizePhone,
  phoneTaken,
  recordLoginFailure,
  resendError,
  resendWait,
  resetLoginFailures,
  revokeAllSessions,
} from '../services/authService';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?\d{9,15}$/;
const INVALID_PAKAR_CREDENTIALS = 'Email/No. HP atau kata sandi salah';
const RESUBMIT_SECRET =
  (process.env.HEALIO_JWT_SECRET || 'healio-paim-pab-pitipiwpiw-uupdp-secret-2026') + ':pakar-resubmit';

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

function passwordProblem(pw: string): string | null {
  if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
    return 'Kata sandi minimal 8 karakter dan harus mengandung kombinasi huruf serta angka.';
  }
  return null;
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

function parseBirthDate(v: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return null;
  if (d.getUTCFullYear() < 1900 || d.getTime() > Date.now()) return null;
  return d;
}

function validateStrNumber(raw: string): string {
  const cleaned = raw.trim();
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 6 || digits.length > 20 || cleaned.length > 32) {
    throw badRequest('Nomor STR wajib diisi (6–20 digit angka, contoh: 31.1.1.100.4.24.209184).');
  }
  return cleaned;
}

export function signResubmitToken(userId: number): string {
  const exp = Math.floor(Date.now() / 1000) + 30 * 60;
  const payload = Buffer.from(JSON.stringify({ uid: userId, purpose: 'resubmit_str', exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', RESUBMIT_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyResubmitToken(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', RESUBMIT_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: number;
      purpose?: string;
      exp?: number;
    };
    if (parsed.purpose !== 'resubmit_str' || !parsed.uid) return null;
    if (parsed.exp && parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

/** Menambahkan kolom dokumen_str secara aditif & memastikan akun uji Pakar status Ditolak tersedia. */
export async function ensurePakarSetup(db: PgDatabase): Promise<void> {
  await db.exec('ALTER TABLE profil_dokter ADD COLUMN IF NOT EXISTS dokumen_str TEXT;');

  const existing = await db.query<{ id: number }>('SELECT id FROM users WHERE email = $1', ['ratna@screna.id']);
  if (existing.rows.length > 0) return;

  const adminRow = await db.query<{ id: number }>("SELECT id FROM users WHERE peran = 'admin' ORDER BY id LIMIT 1");
  const adminId = adminRow.rows[0]?.id ?? null;

  await db.transaction(async (tx) => {
    const ins = await tx.query<{ id: number }>(
      `INSERT INTO users (nama, email, no_hp, password_hash, peran, tahun_lahir, tanggal_lahir, jenis_kelamin,
                          kelompok_rentan_manual, pengingat_aktif, disclaimer_disetujui, disclaimer_waktu,
                          kebijakan_privasi_waktu, aktif, alasan_nonaktif)
       VALUES ($1, $2, $3, $4, 'dokter', 1986, '1986-05-14', 'P', FALSE, TRUE, TRUE, NOW(), NOW(), FALSE, $5)
       ON CONFLICT (email) DO NOTHING
       RETURNING id`,
      [
        'dr. Ratna Kusuma, Sp.PD',
        'ratna@screna.id',
        '0812000009',
        hashPassword('Healio123!'),
        'Dokumen STR buram dan nomor registrasi tidak terbaca jelas. Mohon unggah ulang dokumen STR terbaru.',
      ]
    );
    const id = ins.rows[0]?.id;
    if (!id) return;

    await tx.query(
      `INSERT INTO profil_dokter (user_id, nomor_str, spesialisasi, instansi, status_verifikasi, catatan_verifikasi, verified_by, verified_at, dokumen_str)
       VALUES ($1, '31.1.1.100.4.24.209184', 'Spesialis Penyakit Dalam', 'RS Mitra Sehat Screna', 'REJECTED', $2, $3, NOW(), 'str-dr-ratna-lama.pdf')
       ON CONFLICT (user_id) DO NOTHING`,
      [
        id,
        'Dokumen STR buram dan nomor registrasi tidak terbaca jelas. Mohon unggah ulang dokumen STR terbaru.',
        adminId,
      ]
    );
  });
}

export const pakarAuthRoutes = ({ db }: AppContext) =>
  new Elysia({ prefix: '/api/pakar/auth' })
    .post(
      '/login',
      async ({ body, headers }): Promise<PakarLoginResponse> => {
        await ensurePakarSetup(db);

        const rawIdentity = body.identitas.trim();
        const formatErr = validateIdentityFormat(rawIdentity);
        if (formatErr) throw badRequest(formatErr);
        if (!body.password) throw badRequest('Kata sandi wajib diisi.');

        const identity = normalizeIdentity(rawIdentity);
        const ip = clientIp(headers);

        const locked = await lockRemaining(db, identity.key);
        if (locked > 0) {
          await writeAuditLog(db, {
            aksi: 'LOGIN_TERKUNCI',
            entitas: 'Sistem',
            detail: `Percobaan login Pakar saat akun terkunci untuk ${identity.value}`,
            ip,
          });
          throw lockedError(locked);
        }

        const row = await findUserByIdentity(db, identity);
        const validPakar = Boolean(row && row.peran === 'dokter' && verifyPassword(body.password, row.password_hash));

        if (!validPakar || !row) {
          await writeAuditLog(db, {
            userId: row?.id ?? null,
            peran: row?.peran ?? null,
            aksi: 'LOGIN_PAKAR_GAGAL',
            entitas: 'Sistem',
            entitasId: row?.id ?? null,
            detail: `Percobaan login Pakar gagal untuk ${identity.value}`,
            ip,
          });
          const lockedNow = await recordLoginFailure(db, identity.key);
          if (lockedNow > 0) throw lockedError(lockedNow);
          throw new HttpError(401, INVALID_PAKAR_CREDENTIALS);
        }

        await resetLoginFailures(db, identity.key);

        const user = (await loadUserProfile(db, row.id))!;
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

        const summary: PakarSummary = {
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
            detail: `${user.nama} mencoba masuk — status STR masih Menunggu Verifikasi`,
            ip,
          });
          return { status: 'PENDING', pakar: summary };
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
            detail: `${user.nama} mencoba masuk — status STR Ditolak`,
            ip,
          });
          return {
            status: 'REJECTED',
            alasanPenolakan,
            resubmitToken: signResubmitToken(user.id),
            pakar: summary,
          };
        }

        if (user.aktif === false) {
          await writeAuditLog(db, {
            userId: user.id,
            peran: user.peran,
            aksi: 'LOGIN_DITOLAK',
            entitas: 'Sistem',
            entitasId: user.id,
            detail: 'Login Pakar ditolak: akun dinonaktifkan oleh Admin',
            ip,
          });
          throw new HttpError(
            403,
            'Akun Pakar Anda telah dinonaktifkan secara permanen. Silakan buat akun baru untuk mendaftar kembali.'
          );
        }

        await writeAuditLog(db, {
          userId: user.id,
          peran: user.peran,
          aksi: 'Login Pakar',
          entitas: 'Sistem',
          entitasId: user.id,
          detail: `Pelaku: ${user.nama} (${user.email}) — Login melalui Screna Pakar Portal`,
          ip,
        });

        const tokenVersi = Number(row.token_versi ?? 0);
        return {
          status: 'VERIFIED',
          token: signAuthToken({ userId: user.id, peran: user.peran, tv: tokenVersi }),
          user,
        };
      },
      {
        body: t.Object({
          identitas: t.String(),
          password: t.String(),
        }),
      }
    )
    .post(
      '/register',
      async ({ body, headers }) => {
        await ensurePakarSetup(db);

        const nama = body.nama.trim();
        const email = body.email.trim().toLowerCase();
        const noHpRaw = body.noHp.trim();
        const spesialisasi = body.spesialisasi.trim();
        const instansi = body.instansi.trim();
        const dokumenStrNama = body.dokumenStrNama.trim();

        if (nama.length < 2 || nama.length > 100) throw badRequest('Nama lengkap wajib diisi (2–100 karakter).');
        if (!EMAIL_RE.test(email)) throw badRequest('Format email tidak valid.');
        const compactHp = noHpRaw.replace(/[\s\-().]/g, '');
        if (!PHONE_RE.test(compactHp)) throw badRequest('Nomor HP tidak valid (9–15 digit angka).');
        if (!parseBirthDate(body.tanggalLahir)) throw badRequest('Tanggal lahir tidak valid.');
        if (body.jenisKelamin !== 'L' && body.jenisKelamin !== 'P') throw badRequest('Pilih jenis kelamin.');

        const pwErr = passwordProblem(body.password);
        if (pwErr) throw badRequest(pwErr);
        if (body.konfirmasiPassword !== body.password) throw badRequest('Konfirmasi kata sandi tidak sama.');

        const nomorStr = validateStrNumber(body.nomorStr);
        if (spesialisasi.length < 2 || spesialisasi.length > 120) throw badRequest('Spesialisasi wajib diisi.');
        if (instansi.length < 2 || instansi.length > 150) throw badRequest('Fasilitas kesehatan wajib diisi.');
        if (!dokumenStrNama) throw badRequest('Dokumen verifikasi STR wajib diunggah.');
        if (!body.setujuKebijakanPrivasi) {
          throw badRequest('Anda wajib menyetujui kebijakan privasi Screna sebelum mendaftar.');
        }

        const dupEmail = await db.query('SELECT 1 FROM users WHERE email = $1', [email]);
        if (dupEmail.rows.length > 0) throw conflict('Email sudah terdaftar. Silakan masuk atau gunakan email lain.');
        if (await phoneTaken(db, compactHp)) throw conflict('Nomor HP sudah digunakan oleh akun lain.');

        const normalizedPhone = normalizePhone(compactHp);
        const birthYear = Number(body.tanggalLahir.slice(0, 4));
        const ip = clientIp(headers);

        const userId = await db.transaction(async (tx) => {
          const ins = await tx.query<{ id: number }>(
            `INSERT INTO users (nama, email, no_hp, password_hash, peran, tahun_lahir, tanggal_lahir, jenis_kelamin,
                                kelompok_rentan_manual, pengingat_aktif, disclaimer_disetujui, disclaimer_waktu,
                                kebijakan_privasi_waktu, aktif)
             VALUES ($1, $2, $3, $4, 'dokter', $5, $6, $7, FALSE, TRUE, TRUE, NOW(), NOW(), TRUE)
             RETURNING id`,
            [nama, email, normalizedPhone, hashPassword(body.password), birthYear, body.tanggalLahir, body.jenisKelamin]
          );
          const id = ins.rows[0].id;
          await tx.query(
            `INSERT INTO profil_dokter (user_id, nomor_str, spesialisasi, instansi, status_verifikasi, dokumen_str)
             VALUES ($1, $2, $3, $4, 'PENDING', $5)`,
            [id, nomorStr, spesialisasi, instansi, dokumenStrNama]
          );
          await writeAuditLog(tx, {
            userId: id,
            peran: 'dokter',
            aksi: 'Registrasi Pakar',
            entitas: nama,
            entitasId: id,
            detail: `Pendaftaran Pakar baru (${email}, STR ${nomorStr}, dokumen ${dokumenStrNama}) — Menunggu Verifikasi Admin`,
            ip,
          });
          return id;
        });

        return {
          ok: true,
          userId,
          statusVerifikasi: 'PENDING' as const,
          message:
            'Registrasi Pakar berhasil. Akun Anda kini berstatus Menunggu Verifikasi STR oleh Admin. Silakan masuk untuk memeriksa status verifikasi.',
        };
      },
      {
        body: t.Object({
          nama: t.String(),
          email: t.String(),
          noHp: t.String(),
          tanggalLahir: t.String(),
          jenisKelamin: t.String(),
          password: t.String(),
          konfirmasiPassword: t.String(),
          nomorStr: t.String(),
          spesialisasi: t.String(),
          instansi: t.String(),
          dokumenStrNama: t.String(),
          setujuKebijakanPrivasi: t.Boolean(),
        }),
      }
    )
    .post(
      '/resubmit-str',
      async ({ body, headers }) => {
        await ensurePakarSetup(db);

        const userId = verifyResubmitToken(body.resubmitToken);
        if (!userId) {
          throw new HttpError(401, 'Sesi unggah ulang STR sudah kedaluwarsa. Silakan masuk kembali untuk mengulang.');
        }

        const nomorStr = validateStrNumber(body.nomorStr);
        const dokumenStrNama = body.dokumenStrNama.trim();
        if (!dokumenStrNama) throw badRequest('Dokumen STR terbaru wajib diunggah.');

        const user = await loadUserProfile(db, userId);
        if (!user || user.peran !== 'dokter') {
          throw new HttpError(404, 'Akun Pakar tidak ditemukan.');
        }

        await db.transaction(async (tx) => {
          await tx.query(
            `UPDATE profil_dokter
             SET nomor_str = $2, dokumen_str = $3, status_verifikasi = 'PENDING', catatan_verifikasi = NULL
             WHERE user_id = $1`,
            [userId, nomorStr, dokumenStrNama]
          );
          await tx.query('UPDATE users SET aktif = TRUE, alasan_nonaktif = NULL WHERE id = $1', [userId]);
          await writeAuditLog(tx, {
            userId,
            peran: 'dokter',
            aksi: 'Unggah Ulang STR',
            entitas: user.nama,
            entitasId: userId,
            detail: `Pakar mengunggah ulang STR (${nomorStr}, file ${dokumenStrNama}); status kembali Menunggu Verifikasi`,
            ip: clientIp(headers),
          });
        });

        const updated = (await loadUserProfile(db, userId))!;
        return {
          ok: true,
          status: 'PENDING' as const,
          pakar: {
            id: updated.id,
            nama: updated.nama,
            email: updated.email,
            noHp: updated.noHp,
            nomorStr: updated.nomorStr ?? nomorStr,
            spesialisasi: updated.spesialisasi ?? null,
            instansi: updated.instansi ?? null,
            statusVerifikasi: 'PENDING' as const,
          },
          message: 'Dokumen STR berhasil diunggah ulang. Akun Anda kini Menunggu Verifikasi STR oleh Admin.',
        };
      },
      {
        body: t.Object({
          resubmitToken: t.String(),
          nomorStr: t.String(),
          dokumenStrNama: t.String(),
        }),
      }
    )
    .post(
      '/forgot-password',
      async ({ body, headers }): Promise<OtpChallenge> => {
        await ensurePakarSetup(db);

        const email = body.email.trim().toLowerCase();
        if (!EMAIL_RE.test(email)) throw badRequest('Masukkan alamat email terdaftar yang valid.');

        const wait = await resendWait(db, 'RESET_SANDI', email);
        if (wait > 0) throw resendError(wait);

        const rowRes = await db.query<{ id: number; peran: string; email: string }>(
          "SELECT id, peran, email FROM users WHERE email = $1 AND peran = 'dokter' LIMIT 1",
          [email]
        );
        const row = rowRes.rows[0] ?? null;

        const otp = await createOtp(db, {
          purpose: 'RESET_SANDI',
          identitas: email,
          userId: row?.id ?? null,
          sendTo: row?.email ?? email,
        });

        await writeAuditLog(db, {
          userId: row?.id ?? null,
          peran: row?.peran ?? null,
          aksi: 'SANDI_LUPA',
          entitas: 'Sistem',
          detail: `Permintaan reset kata sandi Pakar untuk ${email}${row ? '' : ' (tidak terdaftar)'}`,
          ip: clientIp(headers),
        });

        return { ...otp, dikirimKe: maskEmail(email) };
      },
      {
        body: t.Object({
          email: t.String(),
        }),
      }
    )
    .post(
      '/reset-password',
      async ({ body, headers }) => {
        await ensurePakarSetup(db);

        const pwErr = passwordProblem(body.passwordBaru);
        if (pwErr) throw badRequest(pwErr);
        if (body.konfirmasiPassword !== body.passwordBaru) {
          throw badRequest('Konfirmasi kata sandi tidak sama.');
        }

        const otp = await findOtp(db, body.ref, 'RESET_SANDI');
        await checkOtp(db, otp, body.kode);
        const userId = otp.user_id!;

        await db.transaction(async (tx) => {
          await tx.query('UPDATE users SET password_hash = $2, sandi_diubah_pada = NOW() WHERE id = $1', [
            userId,
            hashPassword(body.passwordBaru),
          ]);
          await revokeAllSessions(tx, userId);
          await tx.query('DELETE FROM percobaan_login WHERE kunci = ANY($1)', [
            [`email:${otp.identitas}`, `hp:${otp.identitas}`],
          ]);
          await writeAuditLog(tx, {
            userId,
            peran: 'dokter',
            aksi: 'Reset Kata Sandi Pakar',
            entitas: 'Sistem',
            entitasId: userId,
            detail: 'Kata sandi akun Pakar diperbarui melalui kode reset berbatas waktu',
            ip: clientIp(headers),
          });
        });

        return {
          ok: true,
          message: 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.',
        };
      },
      {
        body: t.Object({
          ref: t.String(),
          kode: t.String(),
          passwordBaru: t.String(),
          konfirmasiPassword: t.String(),
        }),
      }
    )
    .post('/logout', async ({ headers }) => {
      const pakar = await requireUser(db, headers, { roles: ['dokter'] });
      await writeAuditLog(db, {
        userId: pakar.id,
        peran: pakar.peran,
        aksi: 'Logout Pakar',
        entitas: 'Sistem',
        entitasId: pakar.id,
        detail: `Pelaku: ${pakar.nama} (${pakar.email}) — Keluar dari Screna Pakar Portal`,
        ip: clientIp(headers),
      });
      return { ok: true };
    });
