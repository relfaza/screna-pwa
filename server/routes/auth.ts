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
  'Akun ini akun staf (pakar atau admin). Aplikasi Android khusus pasien, silakan masuk lewat portal web Screna.';
const PATIENT_ON_WEB =
  'Akun pasien hanya dapat digunakan di aplikasi Android Screna. Silakan masuk lewat aplikasi Android.';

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
      async (): Promise<AuthResponse> => {
        throw new HttpError(
          403,
          'Pendaftaran mandiri di portal web dinonaktifkan (K3). Akun pakar dibuat oleh Admin, sedangkan pasien mendaftar lewat aplikasi Android Screna.'
        );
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
          throw new HttpError(403, 'Akun Anda dinonaktifkan oleh admin Screna. Hubungi admin untuk mengaktifkannya kembali.');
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
        if (body.aplikasi === 'web' && user.peran === 'pasien') {
          await writeAuditLog(db, {
            userId: user.id,
            peran: user.peran,
            aksi: 'LOGIN_DITOLAK',
            entitas: 'users',
            entitasId: user.id,
            detail: 'Akun pasien mencoba masuk ke portal web staf',
            ip,
          });
          throw new HttpError(403, PATIENT_ON_WEB);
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
        if (nama.length < 2 || nama.length > 100) fields.nama = 'Nama wajib diisi (2-100 karakter).';
        if (!EMAIL_RE.test(email)) fields.email = 'Format email tidak valid.';
        else if ((await db.query('SELECT 1 FROM users WHERE email = $1', [email])).rows.length) {
          fields.email = 'Email sudah digunakan. Silakan masuk atau gunakan email lain.';
        }
        if (noHp) {
          if (!/^\+?\d{9,15}$/.test(noHp.replace(/[\s-]/g, ''))) fields.noHp = 'Nomor HP tidak valid (9-15 digit).';
          else if (await phoneTaken(db, noHp)) fields.noHp = 'Nomor HP sudah digunakan akun lain.';
        }
        if (!parseBirthDate(body.tanggalLahir)) fields.tanggalLahir = 'Tanggal lahir tidak valid.';
        if (body.jenisKelamin !== 'L' && body.jenisKelamin !== 'P') fields.jenisKelamin = 'Pilih jenis kelamin.';
        const pwError = passwordProblem(body.password);
        if (pwError) fields.password = pwError;
        else if (body.konfirmasiPassword !== body.password) fields.konfirmasiPassword = 'Konfirmasi kata sandi tidak sama.';
        if (!body.setujuKebijakanPrivasi || !body.disclaimerDisetujui) {
          fields.persetujuan = 'Centang persetujuan kebijakan privasi dan pernyataan bahwa Screna bukan alat diagnosis.';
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
          throw badRequest('Persetujuan diperlukan untuk memakai Screna.');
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
        if (nama.length < 2 || nama.length > 100) throw badRequest('Nama wajib diisi (2-100 karakter).');
        const rawNoHp = body.noHp !== undefined ? body.noHp?.trim() || null : user.noHp;
        let noHp = rawNoHp;
        if (body.noHp !== undefined && rawNoHp) {
          if (!/^\+?\d{9,15}$/.test(rawNoHp.replace(/[\s-]/g, ''))) {
            throw badRequest('Nomor HP tidak valid (9-15 digit).');
          }
          noHp = normalizePhone(rawNoHp);
          const currentNormalized = user.noHp ? normalizePhone(user.noHp) : null;
          if (noHp !== currentNormalized && (await phoneTaken(db, noHp, user.id))) {
            throw conflict('Nomor HP sudah digunakan akun lain.');
          }
        }
        let tanggalLahir = user.tanggalLahir ?? null;
        let tahunLahir =
          body.tahunLahir !== undefined ? validateBirthYear(body.tahunLahir ?? undefined) : user.tahunLahir;
        if (body.tanggalLahir !== undefined) {
          const rawDate = body.tanggalLahir?.trim() || null;
          if (rawDate !== null) {
            if (!parseBirthDate(rawDate)) throw badRequest('Tanggal lahir tidak valid (YYYY-MM-DD).');
            tanggalLahir = rawDate;
            tahunLahir = Number(rawDate.slice(0, 4));
          } else {
            tanggalLahir = null;
          }
        }
        let jenisKelamin: 'L' | 'P' | null = user.jenisKelamin ?? null;
        if (body.jenisKelamin !== undefined) {
          const g = body.jenisKelamin?.trim().toUpperCase() || null;
          if (g !== null && g !== 'L' && g !== 'P') throw badRequest('Jenis kelamin harus L atau P.');
          jenisKelamin = g;
        }
        const riwayatAlergi =
          body.riwayatAlergi !== undefined
            ? body.riwayatAlergi?.trim().slice(0, 400) || null
            : user.riwayatAlergi ?? null;

        let spesialisasiUpdate: string | null = null;
        let instansiUpdate: string | null = null;
        if (user.peran === 'dokter') {
          if (body.spesialisasi !== undefined && body.spesialisasi !== null) {
            const sp = body.spesialisasi.trim();
            if (sp.length < 2 || sp.length > 100) {
              throw badRequest('Spesialisasi harus diisi antara 2 sampai 100 karakter.');
            }
            spesialisasiUpdate = sp;
          }
          if (body.instansi !== undefined && body.instansi !== null) {
            const inst = body.instansi.trim();
            if (inst.length < 2 || inst.length > 120) {
              throw badRequest('Instansi atau fasilitas kesehatan harus diisi antara 2 sampai 120 karakter.');
            }
            instansiUpdate = inst;
          }
        }

        await db.query(
          `UPDATE users
           SET nama = $2, no_hp = $3, tahun_lahir = $4, tanggal_lahir = $5, jenis_kelamin = $6,
               kelompok_rentan_manual = $7, pengingat_aktif = $8, riwayat_alergi = $9
           WHERE id = $1`,
          [
            user.id,
            nama,
            noHp,
            tahunLahir,
            tanggalLahir,
            jenisKelamin,
            body.kelompokRentanManual ?? user.kelompokRentanManual,
            body.pengingatAktif ?? user.pengingatAktif,
            riwayatAlergi,
          ]
        );
        if (user.peran === 'dokter' && (spesialisasiUpdate !== null || instansiUpdate !== null)) {
          await db.query(
            `UPDATE profil_dokter
             SET spesialisasi = COALESCE($2, spesialisasi),
                 instansi = COALESCE($3, instansi)
             WHERE user_id = $1`,
            [user.id, spesialisasiUpdate, instansiUpdate]
          );
        }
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
          noHp: t.Optional(t.Union([t.String(), t.Null()])),
          tanggalLahir: t.Optional(t.Union([t.String(), t.Null()])),
          jenisKelamin: t.Optional(t.Union([t.String(), t.Null()])),
          tahunLahir: t.Optional(t.Union([t.Integer(), t.Null()])),
          kelompokRentanManual: t.Optional(t.Boolean()),
          pengingatAktif: t.Optional(t.Boolean()),
          riwayatAlergi: t.Optional(t.Union([t.String(), t.Null()])),
          spesialisasi: t.Optional(t.Union([t.String(), t.Null()])),
          instansi: t.Optional(t.Union([t.String(), t.Null()])),
        }),
      }
    )
    .patch(
      '/users/me/password',
      async ({ body, headers }) => {
        const user = await requireUser(db, headers);
        const pwErr = passwordProblem(body.passwordBaru);
        if (pwErr) throw badRequest(pwErr, { fields: { passwordBaru: pwErr } });
        if (body.konfirmasiPassword !== body.passwordBaru) {
          const msg = 'Konfirmasi kata sandi tidak sama.';
          throw badRequest(msg, { fields: { konfirmasiPassword: msg } });
        }
        if (body.passwordLama === body.passwordBaru) {
          throw badRequest('Kata sandi baru harus berbeda dari kata sandi saat ini.');
        }
        const cur = await db.query<{ password_hash: string; token_versi: number }>(
          'SELECT password_hash, token_versi FROM users WHERE id = $1',
          [user.id]
        );
        if (!cur.rows[0] || !verifyPassword(body.passwordLama, cur.rows[0].password_hash)) {
          throw new HttpError(400, 'Kata sandi saat ini salah.');
        }
        const nextVersion = await db.transaction(async (tx) => {
          await tx.query(
            `UPDATE users
             SET password_hash = $2, sandi_diubah_pada = NOW(), wajib_ganti_sandi = FALSE
             WHERE id = $1`,
            [user.id, hashPassword(body.passwordBaru)]
          );
          await revokeAllSessions(tx, user.id);
          const vRes = await tx.query<{ token_versi: number }>(
            'SELECT token_versi FROM users WHERE id = $1',
            [user.id]
          );
          await writeAuditLog(tx, {
            userId: user.id,
            peran: user.peran,
            aksi: 'SANDI_UBAH',
            entitas: 'users',
            entitasId: user.id,
            detail: 'Pengguna mengubah kata sandi sendiri; sesi lama dicabut',
            ip: clientIp(headers),
          });
          return Number(vRes.rows[0]?.token_versi ?? Number(cur.rows[0].token_versi ?? 0) + 1);
        });
        const updatedUser = (await loadUserProfile(db, user.id))!;
        if (user.peran === 'pasien') {
          const mobileTokens = await issueMobileTokens(db, {
            id: user.id,
            peran: user.peran,
            tokenVersi: nextVersion,
          });
          return { ok: true, ...mobileTokens, user: updatedUser };
        }
        const freshToken = signAuthToken({ userId: user.id, peran: user.peran, tv: nextVersion });
        return { ok: true, token: freshToken, user: updatedUser };
      },
      {
        body: t.Object({
          passwordLama: t.String(),
          passwordBaru: t.String(),
          konfirmasiPassword: t.String(),
        }),
      }
    )
    .delete(
      '/users/me',
      async ({ body, headers }) => {
        const user = await requireUser(db, headers, { roles: ['pasien'] });
        const cur = await db.query<{ password_hash: string }>(
          'SELECT password_hash FROM users WHERE id = $1',
          [user.id]
        );
        if (!cur.rows[0] || !verifyPassword(body.password, cur.rows[0].password_hash)) {
          throw new HttpError(400, 'Kata sandi konfirmasi salah.');
        }
        await db.transaction(async (tx) => {
          await writeAuditLog(tx, {
            userId: null,
            peran: user.peran,
            aksi: 'AKUN_HAPUS',
            entitas: 'users',
            entitasId: user.id,
            detail: `Pasien menghapus akun sendiri (${user.email}) beserta seluruh riwayat skrining (UU PDP)`,
            ip: clientIp(headers),
          });
          await tx.query('DELETE FROM users WHERE id = $1', [user.id]);
        });
        return { ok: true };
      },
      { body: t.Object({ password: t.String() }) }
    );
