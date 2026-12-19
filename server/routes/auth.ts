import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { AuthResponse, OtpChallenge } from '../../shared/api';
import { hashPassword, loadUserProfile, signAuthToken, verifyPassword, writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, conflict, HttpError, requireUser } from '../lib/http';
import {
  checkOtp,
  createOtp,
  findOtp,
  findUserByIdentity,
  issueMobileTokens,
  lockedError,
  lockRemaining,
  maskEmail,
  normalizeIdentity,
  normalizePhone,
  phoneTaken,
  recordLoginFailure,
  resendError,
  resendOtp,
  resendWait,
  resetLoginFailures,
  revokeAllSessions,
  revokeRefreshToken,
  rotateRefreshToken,
  SESSION_ENDED,
} from '../services/authService';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GENERIC_LOGIN_ERROR = 'Email/nomor HP atau kata sandi salah.';
const STAFF_ON_ANDROID =
  'Akun ini akun staf (pakar atau admin). Aplikasi Android khusus pasien — silakan masuk lewat portal web Healio.';

function passwordProblem(pw: string): string | null {
  return pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)
    ? 'Kata sandi minimal 8 karakter dan mengandung huruf serta angka.'
    : null;
}

function validatePassword(pw: string): void {
  const problem = passwordProblem(pw);
  if (problem) throw badRequest(problem);
}

/** Tanggal lahir YYYY-MM-DD yang benar-benar ada, tidak di masa depan, dan tidak sebelum 1900. */
function parseBirthDate(v: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return null;
  if (d.getUTCFullYear() < 1900 || d.getTime() > Date.now()) return null;
  return d;
}

function validateBirthYear(y: number | undefined): number | null {
  if (y === undefined || y === null) return null;
  const now = new Date().getFullYear();
  if (!Number.isInteger(y) || y < 1900 || y > now) throw badRequest('Tahun lahir tidak valid.');
  return y;
}

export const authRoutes = ({ db }: AppContext) =>
  new Elysia({ prefix: '/api' })
    .post(
      '/auth/register',
      async ({ body, headers }): Promise<AuthResponse> => {
        const nama = body.nama.trim();
        const email = body.email.trim().toLowerCase();
        if (nama.length < 2 || nama.length > 100) throw badRequest('Nama wajib diisi (2–100 karakter).');
        if (!EMAIL_RE.test(email)) throw badRequest('Format email tidak valid.');
        validatePassword(body.password);
        if (!body.disclaimerDisetujui) {
          throw badRequest('Anda perlu menyetujui pernyataan bahwa Healio bukan alat diagnosis sebelum mendaftar.');
        }
        if (body.peran === 'pasien') {
          throw badRequest('Pendaftaran pasien dilakukan di aplikasi Android Healio dengan verifikasi kode OTP.');
        }
        const tahunLahir = validateBirthYear(body.tahunLahir);
        const noHp = body.noHp?.trim() || null;
        if (noHp && !/^\+?\d{9,15}$/.test(noHp)) throw badRequest('Nomor HP tidak valid (9–15 digit).');

        let nomorStr: string | null = null;
        if (body.peran === 'dokter') {
          nomorStr = (body.nomorStr ?? '').replace(/\s/g, '');
          if (!/^\d{6,20}$/.test(nomorStr)) {
            throw badRequest('Nomor STR wajib diisi untuk akun dokter (6–20 digit angka).');
          }
        }

        const dup = await db.query('SELECT 1 FROM users WHERE email = $1', [email]);
        if (dup.rows.length) throw conflict('Email sudah terdaftar. Silakan masuk.');

        const userId = await db.transaction(async (tx) => {
          const ins = await tx.query<{ id: number }>(
            `INSERT INTO users (nama, email, no_hp, password_hash, peran, tahun_lahir, kelompok_rentan_manual,
                                pengingat_aktif, disclaimer_disetujui, disclaimer_waktu)
             VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, TRUE, NOW()) RETURNING id`,
            [nama, email, noHp, hashPassword(body.password), body.peran, tahunLahir, Boolean(body.kelompokRentanManual)]
          );
          const id = ins.rows[0].id;
          if (body.peran === 'dokter') {
            await tx.query(
              `INSERT INTO profil_dokter (user_id, nomor_str, spesialisasi, instansi, status_verifikasi)
               VALUES ($1, $2, $3, $4, 'PENDING')`,
              [id, nomorStr, body.spesialisasi?.trim() || 'Dokter Umum', body.instansi?.trim() || 'Puskesmas / Klinik']
            );
          }
          await writeAuditLog(tx, {
            userId: id,
            peran: body.peran,
            aksi: 'REGISTRASI',
            entitas: 'users',
            entitasId: id,
            detail: body.peran === 'dokter' ? 'Registrasi dokter — menunggu verifikasi STR' : 'Registrasi pasien',
            ip: clientIp(headers),
          });
          return id;
        });

        const user = (await loadUserProfile(db, userId))!;
        return { token: signAuthToken({ userId, peran: user.peran }), user };
      },
      {
        body: t.Object({
          nama: t.String(),
          email: t.String(),
          password: t.String(),
          noHp: t.Optional(t.String()),
          peran: t.Union([t.Literal('pasien'), t.Literal('dokter')]),
          tahunLahir: t.Optional(t.Integer()),
          kelompokRentanManual: t.Optional(t.Boolean()),
          disclaimerDisetujui: t.Boolean(),
          nomorStr: t.Optional(t.String()),
          spesialisasi: t.Optional(t.String()),
          instansi: t.Optional(t.String()),
        }),
      }
    )
    .post(
      '/auth/login',
      async ({ body, headers }): Promise<AuthResponse> => {
        const android = body.aplikasi === 'android';
        const raw = (body.identitas ?? body.email ?? '').trim();
        if (!raw || !body.password) throw badRequest('Email/nomor HP dan kata sandi wajib diisi.');
        const identity = normalizeIdentity(raw);
        const ip = clientIp(headers);

        const locked = await lockRemaining(db, identity.key);
        if (locked > 0) {
          await writeAuditLog(db, {
            aksi: 'LOGIN_TERKUNCI',
            entitas: 'users',
            detail: `Percobaan masuk saat terkunci untuk ${identity.value}`,
            ip,
          });
          throw lockedError(locked);
        }

        const row = await findUserByIdentity(db, identity);
        if (!row || !verifyPassword(body.password, row.password_hash)) {
          await writeAuditLog(db, {
            userId: row?.id ?? null,
            peran: row?.peran ?? null,
            aksi: 'LOGIN_GAGAL',
            entitas: 'users',
            entitasId: row?.id ?? null,
            detail: `Percobaan masuk gagal untuk ${identity.value}${android ? ' (Android)' : ''}`,
            ip,
          });
          const lockedNow = await recordLoginFailure(db, identity.key);
          if (lockedNow > 0) throw lockedError(lockedNow);
          throw new HttpError(401, GENERIC_LOGIN_ERROR);
        }
        const user = (await loadUserProfile(db, row.id))!;
        if (user.aktif === false) {
          await writeAuditLog(db, {
            userId: user.id,
            peran: user.peran,
            aksi: 'LOGIN_DITOLAK',
            entitas: 'users',
            entitasId: user.id,
            detail: 'Masuk ditolak: akun dinonaktifkan',
            ip,
          });
          // Aplikasi pasien memakai pesan generik (sesuai alur masuk Android); web staf diberi tahu alasannya.
          if (android) throw new HttpError(401, GENERIC_LOGIN_ERROR);
          throw new HttpError(403, 'Akun Anda dinonaktifkan oleh admin Healio. Hubungi admin untuk mengaktifkannya kembali.');
        }
        await resetLoginFailures(db, identity.key);
        if (android && user.peran !== 'pasien') {
          await writeAuditLog(db, {
            userId: user.id,
            peran: user.peran,
            aksi: 'LOGIN_DITOLAK',
            entitas: 'users',
            entitasId: user.id,
            detail: 'Akun staf mencoba masuk ke aplikasi Android',
            ip,
          });
          throw new HttpError(403, STAFF_ON_ANDROID);
        }
        await writeAuditLog(db, {
          userId: user.id,
          peran: user.peran,
          aksi: 'LOGIN',
          entitas: 'users',
          entitasId: user.id,
          detail: android ? 'Masuk berhasil (Android): token akses & refresh token diterbitkan' : 'Masuk berhasil',
          ip,
        });
        const tokenVersi = Number(row.token_versi ?? 0);
        if (android) {
          const tokens = await issueMobileTokens(db, { id: user.id, peran: user.peran, tokenVersi });
          return { ...tokens, user };
        }
        return { token: signAuthToken({ userId: user.id, peran: user.peran, tv: tokenVersi }), user };
      },
      {
        body: t.Object({
          email: t.Optional(t.String()),
          identitas: t.Optional(t.String()),
          password: t.String(),
          aplikasi: t.Optional(t.Union([t.Literal('android'), t.Literal('web')])),
        }),
      }
    )
    // ---------- Sesi aplikasi Android: rotasi & pencabutan refresh token ----------
    .post(
      '/auth/refresh',
      async ({ body, headers }): Promise<AuthResponse> => {
        const rotated = await rotateRefreshToken(db, body.refreshToken);
        if (!rotated) throw new HttpError(401, SESSION_ENDED);
        if ('reuseDetectedFor' in rotated) {
          await writeAuditLog(db, {
            userId: rotated.reuseDetectedFor,
            aksi: 'SESI_DICABUT',
            entitas: 'sesi_refresh',
            detail: 'Refresh token lama dipakai ulang: semua sesi akun dicabut',
            ip: clientIp(headers),
          });
          throw new HttpError(401, SESSION_ENDED);
        }
        const user = (await loadUserProfile(db, rotated.userId))!;
        return { ...rotated.tokens, user };
      },
      { body: t.Object({ refreshToken: t.String() }) }
    )
    .post(
      '/auth/logout',
      async ({ body, headers }) => {
        const userId = await revokeRefreshToken(db, body.refreshToken);
        if (userId) {
          await writeAuditLog(db, {
            userId,
            aksi: 'LOGOUT',
            entitas: 'sesi_refresh',
            detail: 'Keluar dari aplikasi Android',
            ip: clientIp(headers),
          });
        }
        return { ok: true };
      },
      { body: t.Object({ refreshToken: t.String() }) }
    )
    // ---------- Pendaftaran pasien (Android) dengan verifikasi OTP ----------
    .post(
      '/auth/register/start',
      async ({ body, headers }): Promise<OtpChallenge> => {
        const fields: Record<string, string> = {};
        const nama = body.nama.trim();
        const email = body.email.trim().toLowerCase();
        const noHp = body.noHp?.trim() ? body.noHp.trim() : null;
        if (nama.length < 2 || nama.length > 100) fields.nama = 'Nama wajib diisi (2–100 karakter).';
        if (!EMAIL_RE.test(email)) fields.email = 'Format email tidak valid.';
        else if ((await db.query('SELECT 1 FROM users WHERE email = $1', [email])).rows.length) {
          fields.email = 'Email sudah digunakan. Silakan masuk atau gunakan email lain.';
        }
        if (noHp) {
          if (!/^\+?\d{9,15}$/.test(noHp.replace(/[\s-]/g, ''))) fields.noHp = 'Nomor HP tidak valid (9–15 digit).';
          else if (await phoneTaken(db, noHp)) fields.noHp = 'Nomor HP sudah digunakan akun lain.';
        }
        if (!parseBirthDate(body.tanggalLahir)) fields.tanggalLahir = 'Tanggal lahir tidak valid.';
        if (body.jenisKelamin !== 'L' && body.jenisKelamin !== 'P') fields.jenisKelamin = 'Pilih jenis kelamin.';
        const pwError = passwordProblem(body.password);
        if (pwError) fields.password = pwError;
        else if (body.konfirmasiPassword !== body.password) fields.konfirmasiPassword = 'Konfirmasi kata sandi tidak sama.';
        if (!body.setujuKebijakanPrivasi || !body.disclaimerDisetujui) {
          fields.persetujuan = 'Centang persetujuan kebijakan privasi dan pernyataan bahwa Healio bukan alat diagnosis.';
        }
        if (Object.keys(fields).length) throw badRequest('Periksa kembali data pendaftaran.', { fields });

        const wait = await resendWait(db, 'DAFTAR', email);
        if (wait > 0) throw resendError(wait);
        const otp = await createOtp(db, {
          purpose: 'DAFTAR',
          identitas: email,
          userId: null,
          sendTo: email,
          data: {
            nama,
            email,
            noHp: noHp ? normalizePhone(noHp) : null,
            tanggalLahir: body.tanggalLahir,
            jenisKelamin: body.jenisKelamin,
            passwordHash: hashPassword(body.password),
            kelompokRentanManual: Boolean(body.kelompokRentanManual),
          },
        });
        await writeAuditLog(db, {
          aksi: 'OTP_DAFTAR_KIRIM',
          entitas: 'kode_otp',
          detail: `Kode verifikasi pendaftaran dikirim ke ${otp.dikirimKe}`,
          ip: clientIp(headers),
        });
        return otp;
      },
      {
        body: t.Object({
          nama: t.String(),
          email: t.String(),
          noHp: t.Optional(t.String()),
          tanggalLahir: t.String(),
          jenisKelamin: t.String(),
          password: t.String(),
          konfirmasiPassword: t.String(),
          kelompokRentanManual: t.Optional(t.Boolean()),
          setujuKebijakanPrivasi: t.Boolean(),
          disclaimerDisetujui: t.Boolean(),
        }),
      }
    )
    .post(
      '/auth/register/verify',
      async ({ body, headers }): Promise<AuthResponse> => {
        const otp = await findOtp(db, body.ref, 'DAFTAR');
        await checkOtp(db, otp, body.kode);
        const d = otp.data as {
          nama: string;
          email: string;
          noHp: string | null;
          tanggalLahir: string;
          jenisKelamin: 'L' | 'P';
          passwordHash: string;
          kelompokRentanManual: boolean;
        };
        if ((await db.query('SELECT 1 FROM users WHERE email = $1', [d.email])).rows.length) {
          throw conflict('Email sudah digunakan. Silakan masuk.');
        }
        const userId = await db.transaction(async (tx) => {
          const ins = await tx.query<{ id: number }>(
            `INSERT INTO users (nama, email, no_hp, password_hash, peran, tahun_lahir, tanggal_lahir, jenis_kelamin,
                                kelompok_rentan_manual, pengingat_aktif, disclaimer_disetujui, disclaimer_waktu,
                                kebijakan_privasi_waktu)
             VALUES ($1, $2, $3, $4, 'pasien', $5, $6, $7, $8, TRUE, TRUE, NOW(), NOW()) RETURNING id`,
            [
              d.nama,
              d.email,
              d.noHp,
              d.passwordHash,
              Number(d.tanggalLahir.slice(0, 4)),
              d.tanggalLahir,
              d.jenisKelamin,
              Boolean(d.kelompokRentanManual),
            ]
          );
          const id = ins.rows[0].id;
          await writeAuditLog(tx, {
            userId: id,
            peran: 'pasien',
            aksi: 'REGISTRASI',
            entitas: 'users',
            entitasId: id,
            detail: 'Registrasi pasien (Android) terverifikasi OTP email; persetujuan kebijakan privasi & disclaimer dicatat (UU PDP)',
            ip: clientIp(headers),
          });
          return id;
        });
        const user = (await loadUserProfile(db, userId))!;
        const tokens = await issueMobileTokens(db, { id: userId, peran: 'pasien', tokenVersi: 0 });
        return { ...tokens, user };
      },
      { body: t.Object({ ref: t.String(), kode: t.String() }) }
    )
    .post('/auth/otp/resend', async ({ body }): Promise<OtpChallenge> => resendOtp(db, body.ref), {
      body: t.Object({ ref: t.String() }),
    })
    // ---------- Lupa kata sandi ----------
    .post(
      '/auth/password/forgot',
      async ({ body, headers }): Promise<OtpChallenge> => {
        const raw = body.identitas.trim();
        if (!raw) throw badRequest('Isi email atau nomor HP akun Anda.');
        const identity = normalizeIdentity(raw);
        const wait = await resendWait(db, 'RESET_SANDI', identity.value);
        if (wait > 0) throw resendError(wait);
        const row = await findUserByIdentity(db, identity);
        const email = row
          ? (await db.query<{ email: string }>('SELECT email FROM users WHERE id = $1', [row.id])).rows[0].email
          : null;
        // Respons sama untuk akun terdaftar maupun tidak, agar keberadaan akun tidak bocor.
        const otp = await createOtp(db, {
          purpose: 'RESET_SANDI',
          identitas: identity.value,
          userId: row?.id ?? null,
          sendTo: email ?? identity.value,
        });
        await writeAuditLog(db, {
          userId: row?.id ?? null,
          peran: row?.peran ?? null,
          aksi: 'SANDI_LUPA',
          entitas: 'kode_otp',
          detail: `Permintaan atur ulang kata sandi untuk ${identity.value}${row ? '' : ' (tidak terdaftar)'}`,
          ip: clientIp(headers),
        });
        return { ...otp, dikirimKe: email ? maskEmail(email) : otp.dikirimKe };
      },
      { body: t.Object({ identitas: t.String() }) }
    )
    .post(
      '/auth/password/reset',
      async ({ body, headers }) => {
        const pwError = passwordProblem(body.passwordBaru);
        if (pwError) throw badRequest(pwError, { fields: { passwordBaru: pwError } });
        if (body.konfirmasiPassword !== body.passwordBaru) {
          const msg = 'Konfirmasi kata sandi tidak sama.';
          throw badRequest(msg, { fields: { konfirmasiPassword: msg } });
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
            aksi: 'SANDI_RESET',
            entitas: 'users',
            entitasId: userId,
            detail: 'Kata sandi diatur ulang lewat OTP; semua sesi lama dicabut',
            ip: clientIp(headers),
          });
        });
        return { ok: true };
      },
      {
        body: t.Object({ ref: t.String(), kode: t.String(), passwordBaru: t.String(), konfirmasiPassword: t.String() }),
      }
    )
    .get('/auth/me', async ({ headers }) => requireUser(db, headers))
    // Persetujuan pernyataan "bukan alat diagnosis" dari aplikasi Android, dicatat dengan waktu & log audit.
    .post(
      '/users/me/consent',
      async ({ body, headers }) => {
        const user = await requireUser(db, headers);
        if (!body.disclaimerDisetujui) {
          throw badRequest('Persetujuan diperlukan untuk memakai Healio.');
        }
        if (!user.disclaimerDisetujui) {
          await db.transaction(async (tx) => {
            await tx.query('UPDATE users SET disclaimer_disetujui = TRUE, disclaimer_waktu = NOW() WHERE id = $1', [user.id]);
            await writeAuditLog(tx, {
              userId: user.id,
              peran: user.peran,
              aksi: 'PERSETUJUAN_DISCLAIMER',
              entitas: 'users',
              entitasId: user.id,
              detail: `Menyetujui pernyataan bukan alat diagnosis${body.sumber ? ` (${body.sumber.slice(0, 40)})` : ''}`,
              ip: clientIp(headers),
            });
          });
        }
        return (await loadUserProfile(db, user.id))!;
      },
      { body: t.Object({ disclaimerDisetujui: t.Boolean(), sumber: t.Optional(t.String()) }) }
    )
    .patch(
      '/users/me',
      async ({ body, headers }) => {
        const user = await requireUser(db, headers);
        const nama = body.nama !== undefined ? body.nama.trim() : user.nama;
        if (nama.length < 2 || nama.length > 100) throw badRequest('Nama wajib diisi (2–100 karakter).');
        const noHp = body.noHp !== undefined ? body.noHp.trim() || null : user.noHp;
        if (noHp && !/^\+?\d{9,15}$/.test(noHp)) throw badRequest('Nomor HP tidak valid (9–15 digit).');
        const tahunLahir = body.tahunLahir !== undefined ? validateBirthYear(body.tahunLahir ?? undefined) : user.tahunLahir;
        await db.query(
          `UPDATE users SET nama = $2, no_hp = $3, tahun_lahir = $4, kelompok_rentan_manual = $5, pengingat_aktif = $6
           WHERE id = $1`,
          [
            user.id,
            nama,
            noHp,
            tahunLahir,
            body.kelompokRentanManual ?? user.kelompokRentanManual,
            body.pengingatAktif ?? user.pengingatAktif,
          ]
        );
        await writeAuditLog(db, {
          userId: user.id,
          peran: user.peran,
          aksi: 'PROFIL_UBAH',
          entitas: 'users',
          entitasId: user.id,
          detail: `Kolom diubah: ${Object.keys(body).join(', ') || '-'}`,
          ip: clientIp(headers),
        });
        return (await loadUserProfile(db, user.id))!;
      },
      {
        body: t.Object({
          nama: t.Optional(t.String()),
          noHp: t.Optional(t.String()),
          tahunLahir: t.Optional(t.Union([t.Integer(), t.Null()])),
          kelompokRentanManual: t.Optional(t.Boolean()),
          pengingatAktif: t.Optional(t.Boolean()),
        }),
      }
    );
