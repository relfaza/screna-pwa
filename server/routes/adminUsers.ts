import crypto from 'node:crypto';
import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { DoctorVerificationStatus } from '../../shared/types';
import { hashPassword, writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, conflict, notFound, parseIntParam, requireUser, toIso, toIsoOrNull } from '../lib/http';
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

interface StaffRow {
  id: number;
  nama: string;
  email: string;
  no_hp: string | null;
  peran: 'dokter' | 'admin';
  aktif: boolean;
  wajib_ganti_sandi: boolean;
  alasan_nonaktif: string | null;
  created_at: Date | string;
  nomor_str: string | null;
  spesialisasi: string | null;
  instansi: string | null;
  status_verifikasi: DoctorVerificationStatus | null;
  catatan_verifikasi: string | null;
  versi_disusun: number;
  validasi_selesai: number;
  terakhir_aktif: Date | string | null;
}

interface PatientRow {
  id: number;
  nama: string;
  email: string;
  no_hp: string | null;
  tanggal_lahir: Date | string | null;
  tahun_lahir: number | null;
  jenis_kelamin: string | null;
  kelompok_rentan_manual: boolean;
  punya_alergi: boolean;
  disclaimer_disetujui: boolean;
  kebijakan_privasi_waktu: Date | string | null;
  aktif: boolean;
  alasan_nonaktif: string | null;
  jumlah_skrining: number;
  skrining_terakhir: Date | string | null;
  created_at: Date | string;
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
    noHp: r.no_hp,
    peran: r.peran,
    nomorStr: r.nomor_str,
    spesialisasi: r.spesialisasi,
    instansi: r.instansi,
    statusVerifikasi: r.status_verifikasi,
    catatanVerifikasi: r.catatan_verifikasi,
    aktif,
    wajibGantiSandi: Boolean(r.wajib_ganti_sandi),
    alasanNonaktif: r.alasan_nonaktif,
    statusAkun: deriveAccountStatus({ peran: r.peran, aktif, status_verifikasi: r.status_verifikasi }),
    versiDisusun: Number(r.versi_disusun ?? 0),
    validasiSelesai: Number(r.validasi_selesai ?? 0),
    terakhirAktif: toIsoOrNull(r.terakhir_aktif),
    isSelf: r.id === currentAdminId,
    createdAt: toIso(r.created_at),
  };
}

function deriveAgeGroup(tanggalLahir: Date | string | null, tahunLahir: number | null): string {
  const nowYear = new Date().getFullYear();
  let age: number | null = null;
  if (tanggalLahir) {
    const raw = typeof tanggalLahir === 'string' ? tanggalLahir : tanggalLahir.toISOString();
    const y = Number(raw.slice(0, 4));
    if (Number.isFinite(y) && y >= 1900 && y <= nowYear) age = Math.max(0, nowYear - y);
  } else if (tahunLahir && Number.isFinite(tahunLahir) && tahunLahir >= 1900 && tahunLahir <= nowYear) {
    age = Math.max(0, nowYear - tahunLahir);
  }
  if (age === null) return 'Belum diisi';
  if (age < 5) return 'Balita';
  if (age <= 17) return 'Anak & Remaja';
  if (age <= 35) return 'Dewasa Muda';
  if (age <= 59) return 'Dewasa';
  return 'Lansia (60+)';
}

function formatGenderLabel(raw: string | null): string | null {
  if (!raw) return null;
  const g = raw.trim().toUpperCase();
  if (g === 'L' || g === 'LAKI-LAKI') return 'Laki-laki';
  if (g === 'P' || g === 'PEREMPUAN') return 'Perempuan';
  return null;
}

const STAFF_SELECT_SQL = `
  SELECT u.id, u.nama, u.email, u.no_hp, u.peran, u.aktif, u.wajib_ganti_sandi, u.alasan_nonaktif, u.created_at,
         pd.nomor_str, pd.spesialisasi, pd.instansi, pd.status_verifikasi, pd.catatan_verifikasi,
         (SELECT COUNT(*)::int FROM kontributor_versi kv WHERE kv.user_id = u.id) AS versi_disusun,
         (SELECT COUNT(*)::int FROM versi_kb v WHERE v.divalidasi_dokter_id = u.id) AS validasi_selesai,
         (SELECT MAX(waktu) FROM log_audit l WHERE l.user_id = u.id) AS terakhir_aktif
  FROM users u
  LEFT JOIN profil_dokter pd ON pd.user_id = u.id
`;

async function loadStaffItem(db: AppContext['db'], userId: number, currentAdminId: number): Promise<AdminStaffItem | null> {
  const { rows } = await db.query<StaffRow>(
    `${STAFF_SELECT_SQL}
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
      const statusParam = typeof query.status === 'string' ? query.status.trim().toLowerCase() : 'semua';
      const statusFilter =
        statusParam === 'pending' || statusParam === 'aktif' || statusParam === 'nonaktif' ? statusParam : null;
      const q = typeof query.q === 'string' && query.q.trim() ? `%${query.q.trim().toLowerCase()}%` : null;
      const sortDesc = String(query.sort ?? 'nama_asc').toLowerCase() === 'nama_desc';
      const pageSize = Math.max(1, Math.min(50, Number(query.pageSize) || 8));
      const requestedPage = Math.max(1, Number(query.page) || 1);

      const whereSql = `
        u.peran IN ('dokter', 'admin')
        AND ($1::text IS NULL OR u.peran = $1)
        AND ($2::text IS NULL
             OR LOWER(u.nama) LIKE $2
             OR LOWER(u.email) LIKE $2
             OR LOWER(COALESCE(pd.nomor_str, '')) LIKE $2
             OR LOWER(COALESCE(pd.spesialisasi, '')) LIKE $2
             OR LOWER(COALESCE(pd.instansi, '')) LIKE $2)
        AND ($3::text IS NULL
             OR ($3 = 'pending' AND u.peran = 'dokter' AND u.aktif = TRUE AND pd.status_verifikasi = 'PENDING')
             OR ($3 = 'aktif' AND u.aktif = TRUE AND (u.peran = 'admin' OR pd.status_verifikasi = 'VERIFIED'))
             OR ($3 = 'nonaktif' AND (u.aktif = FALSE OR (u.peran = 'dokter' AND pd.status_verifikasi = 'REJECTED'))))
      `;

      const countRes = await db.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM users u
         LEFT JOIN profil_dokter pd ON pd.user_id = u.id
         WHERE ${whereSql}`,
        [roleFilter, q, statusFilter]
      );
      const total = countRes.rows[0]?.total ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const page = Math.min(requestedPage, totalPages);
      const offset = (page - 1) * pageSize;

      const orderSql = sortDesc ? 'LOWER(u.nama) DESC, u.id DESC' : 'LOWER(u.nama) ASC, u.id ASC';

      const { rows } = await db.query<StaffRow>(
        `${STAFF_SELECT_SQL}
         WHERE ${whereSql}
         ORDER BY ${orderSql}
         LIMIT $4 OFFSET $5`,
        [roleFilter, q, statusFilter, pageSize, offset]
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
            detail: `Pelaku: ${admin.nama}. Akun Pakar ${nama} (${email}, STR ${nomorStr}, status ${initialStatus === 'VERIFIED' ? 'Terverifikasi' : 'Menunggu Verifikasi'}) dibuat oleh Admin dengan wajib ganti sandi awal`,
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
    })
    .patch(
      '/:userId',
      async ({ headers, params, body }) => {
        const admin = await requireUser(db, headers, { roles: ['admin'] });
        const userId = parseIntParam(params.userId, 'ID pengguna');
        const target = await loadStaffItem(db, userId, admin.id);
        if (!target) throw notFound('Akun staf tidak ditemukan.');

        const nama = body.nama !== undefined ? body.nama.trim() : target.nama;
        const noHp = body.noHp !== undefined ? (body.noHp?.trim() || null) : target.noHp;
        if (nama.length < 2 || nama.length > 100) {
          throw badRequest('Nama lengkap wajib diisi (2-100 karakter).');
        }
        if (noHp && !/^\+?\d{9,15}$/.test(noHp.replace(/[\s-]/g, ''))) {
          throw badRequest('Nomor HP tidak valid (9-15 digit).');
        }

        const nomorStr = body.nomorStr !== undefined ? body.nomorStr.trim() : (target.nomorStr ?? '');
        const spesialisasi =
          body.spesialisasi !== undefined ? (body.spesialisasi.trim() || 'Dokter Umum') : (target.spesialisasi ?? 'Dokter Umum');
        const instansi =
          body.instansi !== undefined ? (body.instansi.trim() || 'Puskesmas / Klinik') : (target.instansi ?? 'Puskesmas / Klinik');

        if (target.peran === 'dokter') {
          const strDigits = nomorStr.replace(/\D/g, '');
          if (strDigits.length < 6 || strDigits.length > 20) {
            throw badRequest('Nomor STR wajib diisi (6-20 digit angka).');
          }
        }

        await db.transaction(async (tx) => {
          await tx.query('UPDATE users SET nama = $2, no_hp = $3 WHERE id = $1', [userId, nama, noHp]);
          if (target.peran === 'dokter') {
            await tx.query(
              `UPDATE profil_dokter
               SET nomor_str = $2, spesialisasi = $3, instansi = $4
               WHERE user_id = $1`,
              [userId, nomorStr, spesialisasi, instansi]
            );
          }
          await writeAuditLog(tx, {
            userId: admin.id,
            peran: admin.peran,
            aksi: target.peran === 'dokter' ? 'Memperbarui Data Dokter' : 'Memperbarui Data Staf',
            entitas: nama,
            entitasId: userId,
            detail:
              target.peran === 'dokter'
                ? `Pelaku: ${admin.nama}. Data ${nama} diperbarui (${spesialisasi}, ${instansi}, STR ${nomorStr})`
                : `Pelaku: ${admin.nama}. Data akun ${nama} diperbarui`,
            ip: clientIp(headers),
          });
        });

        const updated = (await loadStaffItem(db, userId, admin.id))!;
        return {
          ok: true,
          item: updated,
          message: `Data ${updated.nama} berhasil diperbarui.`,
        };
      },
      {
        body: t.Object({
          nama: t.Optional(t.String()),
          noHp: t.Optional(t.Union([t.String(), t.Null()])),
          nomorStr: t.Optional(t.String()),
          spesialisasi: t.Optional(t.String()),
          instansi: t.Optional(t.String()),
        }),
      }
    );

/**
 * Pengelolaan akun pengguna aplikasi Android (khusus metadata akun non-medis sesuai UU PDP).
 * Tidak pernah mengembalikan isi jawaban gejala, dugaan penyakit, ataupun hasil triase individu pasien.
 */
export const adminPatientsRoutes = ({ db }: AppContext) =>
  new Elysia({ prefix: '/api/admin/patients' })
    .get('/', async ({ headers, query }): Promise<AdminPatientListResponse> => {
      await requireUser(db, headers, { roles: ['admin'] });

      const statusParam = typeof query.status === 'string' ? query.status.trim().toLowerCase() : 'semua';
      const aktifFilter = statusParam === 'aktif' ? true : statusParam === 'nonaktif' ? false : null;
      const q = typeof query.q === 'string' && query.q.trim() ? `%${query.q.trim().toLowerCase()}%` : null;
      const sortParam = typeof query.sort === 'string' ? query.sort.trim().toLowerCase() : 'terbaru';
      const pageSize = Math.max(1, Math.min(50, Number(query.pageSize) || 8));
      const requestedPage = Math.max(1, Number(query.page) || 1);

      const whereSql = `
        u.peran = 'pasien'
        AND ($1::boolean IS NULL OR u.aktif = $1)
        AND ($2::text IS NULL OR LOWER(u.nama) LIKE $2 OR LOWER(u.email) LIKE $2)
      `;

      const orderSql =
        sortParam === 'nama_asc'
          ? 'LOWER(u.nama) ASC, u.id ASC'
          : sortParam === 'skrining_desc'
            ? 'jumlah_skrining DESC, u.created_at DESC, u.id DESC'
            : 'u.created_at DESC, u.id DESC';

      const [summaryRes, countRes] = await Promise.all([
        db.query<{
          total: number;
          aktif: number;
          nonaktif: number;
          baru_7: number;
          patuh_privasi: number;
        }>(
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE aktif = TRUE)::int AS aktif,
                  COUNT(*) FILTER (WHERE aktif = FALSE)::int AS nonaktif,
                  COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS baru_7,
                  COUNT(*) FILTER (WHERE disclaimer_disetujui = TRUE AND kebijakan_privasi_waktu IS NOT NULL)::int AS patuh_privasi
           FROM users
           WHERE peran = 'pasien'`
        ),
        db.query<{ total: number }>(
          `SELECT COUNT(*)::int AS total
           FROM users u
           WHERE ${whereSql}`,
          [aktifFilter, q]
        ),
      ]);

      const total = countRes.rows[0]?.total ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const page = Math.min(requestedPage, totalPages);
      const offset = (page - 1) * pageSize;

      const { rows } = await db.query<PatientRow>(
        `SELECT u.id, u.nama, u.email, u.no_hp, u.tanggal_lahir, u.tahun_lahir, u.jenis_kelamin,
                u.kelompok_rentan_manual,
                (COALESCE(TRIM(u.riwayat_alergi), '') <> '') AS punya_alergi,
                u.disclaimer_disetujui, u.kebijakan_privasi_waktu,
                u.aktif, u.alasan_nonaktif, u.created_at,
                (SELECT COUNT(*)::int FROM sesi_skrining s WHERE s.user_id = u.id) AS jumlah_skrining,
                (SELECT MAX(s.created_at) FROM sesi_skrining s WHERE s.user_id = u.id) AS skrining_terakhir
         FROM users u
         WHERE ${whereSql}
         ORDER BY ${orderSql}
         LIMIT $3 OFFSET $4`,
        [aktifFilter, q, pageSize, offset]
      );

      const sRow = summaryRes.rows[0] ?? { total: 0, aktif: 0, nonaktif: 0, baru_7: 0, patuh_privasi: 0 };

      return {
        items: rows.map((r) => ({
          id: r.id,
          nama: r.nama,
          email: r.email,
          noHp: r.no_hp,
          jenisKelamin: formatGenderLabel(r.jenis_kelamin),
          kelompokUsia: deriveAgeGroup(r.tanggal_lahir, r.tahun_lahir),
          kelompokRentanManual: Boolean(r.kelompok_rentan_manual),
          punyaRiwayatAlergi: Boolean(r.punya_alergi),
          disclaimerDisetujui: Boolean(r.disclaimer_disetujui),
          kebijakanPrivasiDisetujui: r.kebijakan_privasi_waktu !== null,
          aktif: r.aktif !== false,
          alasanNonaktif: r.alasan_nonaktif,
          jumlahSkrining: Number(r.jumlah_skrining ?? 0),
          skriningTerakhirPada: toIsoOrNull(r.skrining_terakhir),
          createdAt: toIso(r.created_at),
        })),
        total,
        page,
        pageSize,
        totalPages,
        ringkasan: {
          totalPasien: sRow.total,
          aktif: sRow.aktif,
          nonaktif: sRow.nonaktif,
          baru7Hari: sRow.baru_7,
          patuhPrivasi: sRow.patuh_privasi,
        },
      };
    })
    .post(
      '/:userId/status',
      async ({ headers, params, body }) => {
        const admin = await requireUser(db, headers, { roles: ['admin'] });
        const userId = parseIntParam(params.userId, 'ID pengguna');
        const targetRes = await db.query<{ id: number; nama: string; email: string; peran: string }>(
          'SELECT id, nama, email, peran FROM users WHERE id = $1',
          [userId]
        );
        const target = targetRes.rows[0];
        if (!target || target.peran !== 'pasien') {
          throw notFound('Akun pengguna aplikasi Android tidak ditemukan.');
        }

        const reason = body.alasan?.trim() || null;
        if (!body.aktif && !reason) {
          throw badRequest('Alasan penonaktifan akun wajib diisi.');
        }

        await db.transaction(async (tx) => {
          await tx.query(
            'UPDATE users SET aktif = $2, alasan_nonaktif = $3 WHERE id = $1',
            [userId, body.aktif, body.aktif ? null : reason]
          );
          if (!body.aktif) {
            await revokeAllSessions(tx, userId);
          }
          await writeAuditLog(tx, {
            userId: admin.id,
            peran: admin.peran,
            aksi: body.aktif ? 'Mengaktifkan Kembali Akun Pasien' : 'Menonaktifkan Akun Pasien',
            entitas: target.nama,
            entitasId: userId,
            detail: body.aktif
              ? `Pelaku: ${admin.nama}. Mengaktifkan kembali akun pengguna Android ${target.nama} (${target.email})`
              : `Pelaku: ${admin.nama}. Menonaktifkan akun pengguna Android ${target.nama} (${target.email}): ${reason}`,
            ip: clientIp(headers),
          });
        });

        return {
          ok: true,
          aktif: body.aktif,
          message: body.aktif
            ? `Akun ${target.nama} berhasil diaktifkan kembali.`
            : `Akun ${target.nama} berhasil dinonaktifkan dan sesi aktifnya dicabut.`,
        };
      },
      {
        body: t.Object({
          aktif: t.Boolean(),
          alasan: t.Optional(t.String({ maxLength: 300 })),
        }),
      }
    );
