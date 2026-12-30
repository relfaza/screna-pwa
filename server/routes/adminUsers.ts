import crypto from 'node:crypto';
import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { DoctorVerificationStatus } from '../../shared/types';
import { hashPassword, writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, conflict, notFound, parseIntParam, requireUser, toIso } from '../lib/http';
import { revokeAllSessions } from '../services/authService';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function generateTempPassword(): string {
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `Screna${suffix}9`;
}

function validateTempPassword(pw: string): void {
  if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
    throw badRequest('Kata sandi sementara minimal 8 karakter dan mengandung huruf serta angka.');
  }
}

export type AdminStaffAccountStatus = 'Tertunda' | 'Aktif' | 'Nonaktif';

export interface AdminStaffItem {
  id: number;
  nama: string;
  email: string;
  peran: 'dokter' | 'admin';
  nomorStr: string | null;
  spesialisasi: string | null;
  instansi: string | null;
  statusVerifikasi: DoctorVerificationStatus | null;
  catatanVerifikasi: string | null;
  aktif: boolean;
  alasanNonaktif: string | null;
  statusAkun: AdminStaffAccountStatus;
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

interface StaffRow {
  id: number;
  nama: string;
  email: string;
  peran: 'dokter' | 'admin';
  aktif: boolean;
  alasan_nonaktif: string | null;
  created_at: Date | string;
  nomor_str: string | null;
  spesialisasi: string | null;
  instansi: string | null;
  status_verifikasi: DoctorVerificationStatus | null;
  catatan_verifikasi: string | null;
}

function deriveAccountStatus(row: {
  peran: 'dokter' | 'admin';
  aktif: boolean;
  status_verifikasi: DoctorVerificationStatus | null;
}): AdminStaffAccountStatus {
  if (row.aktif === false) return 'Nonaktif';
  if (row.peran === 'dokter' && row.status_verifikasi === 'PENDING') return 'Tertunda';
  if (row.peran === 'dokter' && row.status_verifikasi === 'REJECTED') return 'Nonaktif';
  return 'Aktif';
}

function mapStaffRow(r: StaffRow, currentAdminId: number): AdminStaffItem {
  const aktif = r.aktif !== false;
  return {
    id: r.id,
    nama: r.nama,
    email: r.email,
    peran: r.peran,
    nomorStr: r.nomor_str,
    spesialisasi: r.spesialisasi,
    instansi: r.instansi,
    statusVerifikasi: r.status_verifikasi,
    catatanVerifikasi: r.catatan_verifikasi,
    aktif,
    alasanNonaktif: r.alasan_nonaktif,
    statusAkun: deriveAccountStatus({ peran: r.peran, aktif, status_verifikasi: r.status_verifikasi }),
    isSelf: r.id === currentAdminId,
    createdAt: toIso(r.created_at),
  };
}

async function loadStaffItem(db: AppContext['db'], userId: number, currentAdminId: number): Promise<AdminStaffItem | null> {
  const { rows } = await db.query<StaffRow>(
    `SELECT u.id, u.nama, u.email, u.peran, u.aktif, u.alasan_nonaktif, u.created_at,
            pd.nomor_str, pd.spesialisasi, pd.instansi, pd.status_verifikasi, pd.catatan_verifikasi
     FROM users u
     LEFT JOIN profil_dokter pd ON pd.user_id = u.id
     WHERE u.id = $1 AND u.peran IN ('dokter', 'admin')`,
    [userId]
  );
  return rows[0] ? mapStaffRow(rows[0], currentAdminId) : null;
}

export const adminUsersRoutes = ({ db }: AppContext) =>
  new Elysia({ prefix: '/api/admin/staff' })
    .get('/', async ({ headers, query }): Promise<AdminStaffListResponse> => {
      const admin = await requireUser(db, headers, { roles: ['admin'] });

      const roleParam = typeof query.peran === 'string' ? query.peran.trim().toLowerCase() : 'semua';
      const roleFilter = roleParam === 'dokter' || roleParam === 'pakar' ? 'dokter' : roleParam === 'admin' ? 'admin' : null;
      const q = typeof query.q === 'string' && query.q.trim() ? `%${query.q.trim().toLowerCase()}%` : null;
      const sortDesc = String(query.sort ?? 'nama_asc').toLowerCase() === 'nama_desc';
      const pageSize = Math.max(1, Math.min(50, Number(query.pageSize) || 5));
      const requestedPage = Math.max(1, Number(query.page) || 1);

      const whereSql = `
        u.peran IN ('dokter', 'admin')
        AND ($1::text IS NULL OR u.peran = $1)
        AND ($2::text IS NULL
             OR LOWER(u.nama) LIKE $2
             OR LOWER(u.email) LIKE $2
             OR LOWER(COALESCE(pd.nomor_str, '')) LIKE $2)
      `;

      const countRes = await db.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM users u
         LEFT JOIN profil_dokter pd ON pd.user_id = u.id
         WHERE ${whereSql}`,
        [roleFilter, q]
      );
      const total = countRes.rows[0]?.total ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const page = Math.min(requestedPage, totalPages);
      const offset = (page - 1) * pageSize;

      const orderSql = sortDesc ? 'LOWER(u.nama) DESC, u.id DESC' : 'LOWER(u.nama) ASC, u.id ASC';

      const { rows } = await db.query<StaffRow>(
        `SELECT u.id, u.nama, u.email, u.peran, u.aktif, u.alasan_nonaktif, u.created_at,
                pd.nomor_str, pd.spesialisasi, pd.instansi, pd.status_verifikasi, pd.catatan_verifikasi
         FROM users u
         LEFT JOIN profil_dokter pd ON pd.user_id = u.id
         WHERE ${whereSql}
         ORDER BY ${orderSql}
         LIMIT $3 OFFSET $4`,
        [roleFilter, q, pageSize, offset]
      );

      return {
        items: rows.map((r) => mapStaffRow(r, admin.id)),
        total,
        page,
        pageSize,
        totalPages,
      };
    })
    .post(
      '/',
      async ({ headers, body }) => {
        const admin = await requireUser(db, headers, { roles: ['admin'] });
        const nama = body.nama.trim();
        const email = body.email.trim().toLowerCase();
        const noHp = body.noHp?.trim() || null;
        const nomorStr = body.nomorStr.trim();
        const spesialisasi = body.spesialisasi?.trim() || 'Dokter Umum';
        const instansi = body.instansi?.trim() || 'Puskesmas / Klinik';
        const tempPassword = body.passwordSementara?.trim() || generateTempPassword();

        if (nama.length < 2 || nama.length > 100) throw badRequest('Nama lengkap wajib diisi (2-100 karakter).');
        if (!EMAIL_RE.test(email)) throw badRequest('Format email tidak valid.');
        if (noHp && !/^\+?\d{9,15}$/.test(noHp.replace(/[\s-]/g, ''))) {
          throw badRequest('Nomor HP tidak valid (9-15 digit).');
        }
        const strDigits = nomorStr.replace(/\D/g, '');
        if (strDigits.length < 6 || strDigits.length > 20) {
          throw badRequest('Nomor STR wajib diisi (6-20 digit angka).');
        }
        validateTempPassword(tempPassword);

        const dup = await db.query('SELECT 1 FROM users WHERE email = $1', [email]);
        if (dup.rows.length > 0) throw conflict('Email sudah terdaftar. Gunakan email lain.');

        const initialStatus: DoctorVerificationStatus = body.statusVerifikasi === 'PENDING' ? 'PENDING' : 'VERIFIED';

        const userId = await db.transaction(async (tx) => {
          const ins = await tx.query<{ id: number }>(
            `INSERT INTO users (nama, email, no_hp, password_hash, peran, kelompok_rentan_manual,
                                pengingat_aktif, disclaimer_disetujui, disclaimer_waktu, aktif, wajib_ganti_sandi)
             VALUES ($1, $2, $3, $4, 'dokter', FALSE, TRUE, TRUE, NOW(), TRUE, TRUE)
             RETURNING id`,
            [nama, email, noHp, hashPassword(tempPassword)]
          );
          const id = ins.rows[0].id;
          await tx.query(
            `INSERT INTO profil_dokter (user_id, nomor_str, spesialisasi, instansi, status_verifikasi, verified_by, verified_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              id,
              nomorStr,
              spesialisasi,
              instansi,
              initialStatus,
              initialStatus === 'VERIFIED' ? admin.id : null,
              initialStatus === 'VERIFIED' ? new Date().toISOString() : null,
            ]
          );
          await writeAuditLog(tx, {
            userId: admin.id,
            peran: admin.peran,
            aksi: 'Membuat Akun Pakar',
            entitas: nama,
            entitasId: id,
            detail: `Pelaku: ${admin.nama}. Akun Pakar ${nama} (${email}, STR ${nomorStr}, status ${initialStatus}) dibuat oleh Admin dengan wajib ganti sandi awal`,
            ip: clientIp(headers),
          });
          return id;
        });

        const item = (await loadStaffItem(db, userId, admin.id))!;
        return {
          ok: true,
          item,
          temporaryPassword: tempPassword,
          message: `Akun Pakar ${item.nama} berhasil dibuat. Serahkan email dan kata sandi sementara secara langsung.`,
        };
      },
      {
        body: t.Object({
          nama: t.String(),
          email: t.String(),
          noHp: t.Optional(t.String()),
          nomorStr: t.String(),
          spesialisasi: t.Optional(t.String()),
          instansi: t.Optional(t.String()),
          passwordSementara: t.Optional(t.String()),
          statusVerifikasi: t.Optional(t.Union([t.Literal('VERIFIED'), t.Literal('PENDING')])),
        }),
      }
    )
    .post(
      '/:userId/reset-password',
      async ({ headers, params, body }) => {
        const admin = await requireUser(db, headers, { roles: ['admin'] });
        const userId = parseIntParam(params.userId, 'ID pengguna');
        if (userId === admin.id) {
          throw badRequest('Gunakan menu ganti kata sandi untuk akun Anda sendiri.');
        }
        const target = await loadStaffItem(db, userId, admin.id);
        if (!target) throw notFound('Akun staf tidak ditemukan.');

        const tempPassword = body?.passwordSementara?.trim() || generateTempPassword();
        validateTempPassword(tempPassword);

        await db.transaction(async (tx) => {
          await tx.query(
            `UPDATE users
             SET password_hash = $2, wajib_ganti_sandi = TRUE, sandi_diubah_pada = NOW()
             WHERE id = $1`,
            [userId, hashPassword(tempPassword)]
          );
          await revokeAllSessions(tx, userId);
          await tx.query('DELETE FROM percobaan_login WHERE kunci = $1', [`email:${target.email.toLowerCase()}`]);
          await writeAuditLog(tx, {
            userId: admin.id,
            peran: admin.peran,
            aksi: 'Mereset Kata Sandi Staf',
            entitas: target.nama,
            entitasId: userId,
            detail: `Pelaku: ${admin.nama}. Kata sandi sementara diterbitkan ulang untuk ${target.nama} (${target.email}) dan sesi lama dicabut`,
            ip: clientIp(headers),
          });
        });

        const updated = (await loadStaffItem(db, userId, admin.id))!;
        return {
          ok: true,
          item: updated,
          temporaryPassword: tempPassword,
          message: `Kata sandi ${updated.nama} berhasil direset. Staf wajib mengganti sandi saat login berikutnya.`,
        };
      },
      {
        body: t.Optional(
          t.Object({
            passwordSementara: t.Optional(t.String()),
          })
        ),
      }
    )
    .post('/:userId/approve-str', async ({ headers, params }) => {
      const admin = await requireUser(db, headers, { roles: ['admin'] });
      const userId = parseIntParam(params.userId, 'ID pengguna');
      const target = await loadStaffItem(db, userId, admin.id);
      if (!target || target.peran !== 'dokter') {
        throw notFound('Akun dokter Pakar tidak ditemukan.');
      }

      await db.transaction(async (tx) => {
        const upd = await tx.query(
          `UPDATE profil_dokter
           SET status_verifikasi = 'VERIFIED', catatan_verifikasi = NULL, verified_by = $2, verified_at = NOW()
           WHERE user_id = $1`,
          [userId, admin.id]
        );
        if (!upd.rowCount) throw notFound('Profil STR dokter Pakar tidak ditemukan.');

        await tx.query('UPDATE users SET aktif = TRUE, alasan_nonaktif = NULL WHERE id = $1', [userId]);

        await writeAuditLog(tx, {
          userId: admin.id,
          peran: admin.peran,
          aksi: 'Menyetujui Verifikasi STR',
          entitas: target.nama,
          entitasId: userId,
          detail: `Pelaku: ${admin.nama}. STR ${target.nomorStr ?? '-'} disetujui untuk ${target.nama} (${target.email})`,
          ip: clientIp(headers),
        });
      });

      const updated = (await loadStaffItem(db, userId, admin.id))!;
      return {
        ok: true,
        item: updated,
        message: `Verifikasi STR ${updated.nama} disetujui dan akun diaktifkan.`,
      };
    })
    .post(
      '/:userId/reject-str',
      async ({ headers, params, body }) => {
        const admin = await requireUser(db, headers, { roles: ['admin'] });
        const userId = parseIntParam(params.userId, 'ID pengguna');
        const target = await loadStaffItem(db, userId, admin.id);
        if (!target || target.peran !== 'dokter') {
          throw notFound('Akun dokter Pakar tidak ditemukan.');
        }

        const reason = body.alasan?.trim() || 'Verifikasi STR ditolak oleh Admin';

        await db.transaction(async (tx) => {
          const upd = await tx.query(
            `UPDATE profil_dokter
             SET status_verifikasi = 'REJECTED', catatan_verifikasi = $2, verified_by = $3, verified_at = NOW()
             WHERE user_id = $1`,
            [userId, reason, admin.id]
          );
          if (!upd.rowCount) throw notFound('Profil STR dokter Pakar tidak ditemukan.');

          await tx.query(
            'UPDATE users SET aktif = FALSE, alasan_nonaktif = $2, token_versi = token_versi + 1 WHERE id = $1',
            [userId, reason]
          );

          await writeAuditLog(tx, {
            userId: admin.id,
            peran: admin.peran,
            aksi: 'Menolak Verifikasi STR',
            entitas: target.nama,
            entitasId: userId,
            detail: `Pelaku: ${admin.nama}. Menolak STR ${target.nomorStr ?? '-'} untuk ${target.nama}: ${reason}`,
            ip: clientIp(headers),
          });
        });

        const updated = (await loadStaffItem(db, userId, admin.id))!;
        return {
          ok: true,
          item: updated,
          message: `Verifikasi STR ${updated.nama} ditolak dan akun dinonaktifkan.`,
        };
      },
      {
        body: t.Object({
          alasan: t.Optional(t.String({ maxLength: 300 })),
        }),
      }
    )
    .post(
      '/:userId/deactivate',
      async ({ headers, params, body }) => {
        const admin = await requireUser(db, headers, { roles: ['admin'] });
        const userId = parseIntParam(params.userId, 'ID pengguna');
        if (userId === admin.id) {
          throw badRequest('Anda tidak dapat menonaktifkan akun Anda sendiri.');
        }

        const target = await loadStaffItem(db, userId, admin.id);
        if (!target) throw notFound('Akun staf tidak ditemukan.');

        const reason = body.alasan?.trim() || 'Dinonaktifkan oleh Admin';

        await db.transaction(async (tx) => {
          await tx.query(
            'UPDATE users SET aktif = FALSE, alasan_nonaktif = $2, token_versi = token_versi + 1 WHERE id = $1',
            [userId, reason]
          );

          await writeAuditLog(tx, {
            userId: admin.id,
            peran: admin.peran,
            aksi: 'Menonaktifkan Akun',
            entitas: target.nama,
            entitasId: userId,
            detail: `Pelaku: ${admin.nama}. Menonaktifkan akun ${target.nama} (${target.peran === 'dokter' ? 'Pakar' : 'Admin'}): ${reason}`,
            ip: clientIp(headers),
          });
        });

        const updated = (await loadStaffItem(db, userId, admin.id))!;
        return {
          ok: true,
          item: updated,
          message: `Akun ${updated.nama} berhasil dinonaktifkan.`,
        };
      },
      {
        body: t.Object({
          alasan: t.Optional(t.String({ maxLength: 300 })),
        }),
      }
    )
    .post('/:userId/activate', async ({ headers, params }) => {
      const admin = await requireUser(db, headers, { roles: ['admin'] });
      const userId = parseIntParam(params.userId, 'ID pengguna');

      const target = await loadStaffItem(db, userId, admin.id);
      if (!target) throw notFound('Akun staf tidak ditemukan.');

      if (target.peran === 'dokter' && target.statusVerifikasi === 'REJECTED') {
        throw badRequest(
          'Akun dengan status STR Ditolak tidak dapat diaktifkan langsung sebelum Pakar mengunggah ulang dan STR diverifikasi.'
        );
      }

      await db.transaction(async (tx) => {
        // Status verifikasi STR pada profil_dokter dipertahankan sebagaimana sebelumnya.
        await tx.query('UPDATE users SET aktif = TRUE, alasan_nonaktif = NULL WHERE id = $1', [userId]);

        await writeAuditLog(tx, {
          userId: admin.id,
          peran: admin.peran,
          aksi: 'Mengaktifkan Kembali Akun',
          entitas: target.nama,
          entitasId: userId,
          detail: `Pelaku: ${admin.nama}. Mengaktifkan kembali akun ${target.nama} (${target.peran === 'dokter' ? 'Pakar' : 'Admin'})`,
          ip: clientIp(headers),
        });
      });

      const updated = (await loadStaffItem(db, userId, admin.id))!;
      return {
        ok: true,
        item: updated,
        message: `Akun ${updated.nama} berhasil diaktifkan kembali.`,
      };
    })
    .delete('/:userId', async ({ headers, params }) => {
      const admin = await requireUser(db, headers, { roles: ['admin'] });
      const userId = parseIntParam(params.userId, 'ID pengguna');

      if (userId === admin.id) {
        throw badRequest('Anda tidak dapat menghapus akun Anda sendiri.');
      }

      const target = await loadStaffItem(db, userId, admin.id);
      if (!target) throw notFound('Akun staf tidak ditemukan.');

      if (target.peran !== 'dokter') {
        throw badRequest('Hanya akun Pakar yang dapat dihapus.');
      }

      if (target.aktif !== false) {
        throw badRequest('Akun Pakar hanya dapat dihapus setelah dinonaktifkan terlebih dahulu.');
      }

      await db.transaction(async (tx) => {
        // Lepas referensi opsional pada tabel aturan/versi KB/catatan agar penghapusan akun Pakar aman.
        await tx.query('UPDATE versi_kb SET dibuat_oleh = NULL WHERE dibuat_oleh = $1', [userId]);
        await tx.query('UPDATE versi_kb SET divalidasi_dokter_id = NULL WHERE divalidasi_dokter_id = $1', [userId]);
        await tx.query('UPDATE versi_kb SET published_by = NULL WHERE published_by = $1', [userId]);
        await tx.query('UPDATE aturan SET diusulkan_oleh = NULL WHERE diusulkan_oleh = $1', [userId]);
        await tx.query('UPDATE aturan SET divalidasi_oleh = NULL WHERE divalidasi_oleh = $1', [userId]);
        await tx.query('UPDATE berbagi_hasil SET catatan_dokter_oleh = NULL WHERE catatan_dokter_oleh = $1', [userId]);
        await tx.query('UPDATE profil_dokter SET verified_by = NULL WHERE verified_by = $1', [userId]);

        await tx.query("DELETE FROM users WHERE id = $1 AND peran = 'dokter'", [userId]);

        await writeAuditLog(tx, {
          userId: admin.id,
          peran: admin.peran,
          aksi: 'Menghapus Akun Pakar',
          entitas: target.nama,
          entitasId: userId,
          detail: `Pelaku: ${admin.nama}. Menghapus akun Pakar ${target.nama} (${target.email}) yang berstatus Nonaktif`,
          ip: clientIp(headers),
        });
      });

      return {
        ok: true,
        message: `Akun Pakar ${target.nama} berhasil dihapus.`,
      };
    });
