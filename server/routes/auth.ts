import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { AuthResponse } from '../../shared/api';
import { hashPassword, loadUserProfile, signAuthToken, verifyPassword, writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, conflict, HttpError, requireUser } from '../lib/http';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePassword(pw: string): void {
  if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
    throw badRequest('Kata sandi minimal 8 karakter dan mengandung huruf serta angka.');
  }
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
                                pengingat_aktif, disclaimer_disetujui)
             VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, TRUE) RETURNING id`,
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
        const email = body.email.trim().toLowerCase();
        const { rows } = await db.query<{ id: number; password_hash: string; peran: string }>(
          'SELECT id, password_hash, peran FROM users WHERE email = $1',
          [email]
        );
        const row = rows[0];
        if (!row || !verifyPassword(body.password, row.password_hash)) {
          await writeAuditLog(db, {
            userId: row?.id ?? null,
            peran: row?.peran ?? null,
            aksi: 'LOGIN_GAGAL',
            entitas: 'users',
            entitasId: row?.id ?? null,
            detail: `Percobaan masuk gagal untuk ${email}`,
            ip: clientIp(headers),
          });
          throw new HttpError(401, 'Email atau kata sandi salah.');
        }
        const user = (await loadUserProfile(db, row.id))!;
        await writeAuditLog(db, {
          userId: user.id,
          peran: user.peran,
          aksi: 'LOGIN',
          entitas: 'users',
          entitasId: user.id,
          detail: 'Masuk berhasil',
          ip: clientIp(headers),
        });
        return { token: signAuthToken({ userId: user.id, peran: user.peran }), user };
      },
      { body: t.Object({ email: t.String(), password: t.String() }) }
    )
    .get('/auth/me', async ({ headers }) => requireUser(db, headers))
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
