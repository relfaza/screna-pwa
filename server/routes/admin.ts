import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { AdminDoctorItem, AdminStats, AdminUserItem, AuditEntry } from '../../shared/api';
import type { DoctorVerificationStatus, UserRole } from '../../shared/types';
import { writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, notFound, parseIntParam, requireUser, toIso, toIsoOrNull } from '../lib/http';

export const adminRoutes = ({ db, kb }: AppContext) =>
  new Elysia({ prefix: '/api/admin' })
    .get('/stats', async ({ headers }): Promise<AdminStats> => {
      await requireUser(db, headers, { roles: ['admin'] });
      const roles = await db.query<{ peran: string; n: number }>(
        'SELECT peran, COUNT(*)::int AS n FROM users GROUP BY peran'
      );
      const pending = await db.query<{ n: number }>(
        `SELECT COUNT(*)::int AS n FROM profil_dokter WHERE status_verifikasi = 'PENDING'`
      );
      const totals = await db.query<{ total: number; red: number; avg: number | null }>(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE is_red_flag)::int AS red,
                COALESCE(ROUND(AVG(durasi_detik)), 0)::int AS avg
         FROM sesi_skrining`
      );
      const triage = await db.query<{ kode_triase: string; n: number }>(
        'SELECT kode_triase, COUNT(*)::int AS n FROM sesi_skrining GROUP BY kode_triase'
      );
      const diseases = await db.query<{ kode: string; nama: string; n: number }>(
        `SELECT p.kode, p.nama, COUNT(s.id)::int AS n
         FROM penyakit p LEFT JOIN sesi_skrining s ON s.dugaan_utama = p.kode
         GROUP BY p.kode, p.nama ORDER BY p.kode`
      );
      const shares = await db.query<{ n: number }>(
        `SELECT COUNT(*)::int AS n FROM berbagi_hasil WHERE dicabut_pada IS NULL AND kedaluwarsa > NOW()`
      );
      const roleCount = (r: string) => roles.rows.find((x) => x.peran === r)?.n ?? 0;
      return {
        users: { pasien: roleCount('pasien'), dokter: roleCount('dokter'), admin: roleCount('admin') },
        pendingDoctors: pending.rows[0].n,
        totalScreenings: totals.rows[0].total,
        redFlagScreenings: totals.rows[0].red,
        triageDistribution: Object.fromEntries(
          ['T1', 'T2', 'T3'].map((c) => [c, triage.rows.find((x) => x.kode_triase === c)?.n ?? 0])
        ),
        diseaseDistribution: diseases.rows.map((d) => ({ code: d.kode, name: d.nama, count: d.n })),
        averageDurationSeconds: Number(totals.rows[0].avg ?? 0),
        activeShares: shares.rows[0].n,
        publishedKbVersion: kb.kb.version,
        dbMode: db.mode,
      };
    })
    .get('/doctors', async ({ headers }): Promise<AdminDoctorItem[]> => {
      await requireUser(db, headers, { roles: ['admin'] });
      const { rows } = await db.query<{
        user_id: number;
        nama: string;
        email: string;
        no_hp: string | null;
        nomor_str: string;
        spesialisasi: string;
        instansi: string;
        status_verifikasi: DoctorVerificationStatus;
        catatan_verifikasi: string | null;
        created_at: Date;
        verified_at: Date | null;
      }>(
        `SELECT pd.user_id, u.nama, u.email, u.no_hp, pd.nomor_str, pd.spesialisasi, pd.instansi,
                pd.status_verifikasi, pd.catatan_verifikasi, u.created_at, pd.verified_at
         FROM profil_dokter pd JOIN users u ON u.id = pd.user_id
         ORDER BY CASE pd.status_verifikasi WHEN 'PENDING' THEN 0 WHEN 'VERIFIED' THEN 1 ELSE 2 END, u.created_at DESC`
      );
      return rows.map((r) => ({
        userId: r.user_id,
        nama: r.nama,
        email: r.email,
        noHp: r.no_hp,
        nomorStr: r.nomor_str,
        spesialisasi: r.spesialisasi,
        instansi: r.instansi,
        status: r.status_verifikasi,
        catatan: r.catatan_verifikasi,
        registeredAt: toIso(r.created_at),
        verifiedAt: toIsoOrNull(r.verified_at),
      }));
    })
    .post(
      '/doctors/:userId/verify',
      async ({ headers, params, body }) => {
        const admin = await requireUser(db, headers, { roles: ['admin'] });
        const userId = parseIntParam(params.userId, 'ID dokter');
        const catatan = body.catatan?.trim() || null;
        if (body.status === 'REJECTED' && !catatan) {
          throw badRequest('Alasan penolakan wajib diisi agar dokter dapat memperbaiki data STR.');
        }
        const upd = await db.query(
          `UPDATE profil_dokter SET status_verifikasi = $2, catatan_verifikasi = $3, verified_by = $4, verified_at = NOW()
           WHERE user_id = $1`,
          [userId, body.status, catatan, admin.id]
        );
        if (!upd.rowCount) throw notFound('Profil dokter tidak ditemukan.');
        await writeAuditLog(db, {
          userId: admin.id,
          peran: admin.peran,
          aksi: body.status === 'VERIFIED' ? 'DOKTER_VERIFIKASI' : 'DOKTER_TOLAK',
          entitas: 'profil_dokter',
          entitasId: userId,
          detail: catatan ?? 'STR terverifikasi',
          ip: clientIp(headers),
        });
        return { ok: true, status: body.status };
      },
      {
        body: t.Object({
          status: t.Union([t.Literal('VERIFIED'), t.Literal('REJECTED')]),
          catatan: t.Optional(t.String()),
        }),
      }
    )
    // ---------- Kelola akun ----------
    .get('/users', async ({ headers, query }): Promise<AdminUserItem[]> => {
      await requireUser(db, headers, { roles: ['admin'] });
      const peran = ['pasien', 'dokter', 'admin'].includes(String(query.peran)) ? String(query.peran) : null;
      const q = typeof query.q === 'string' && query.q.trim() ? `%${query.q.trim().toLowerCase()}%` : null;
      const { rows } = await db.query<{
        id: number;
        nama: string;
        email: string;
        peran: UserRole;
        aktif: boolean;
        alasan_nonaktif: string | null;
        status_verifikasi: DoctorVerificationStatus | null;
        created_at: Date | string;
        jumlah_skrining: number;
      }>(
        `SELECT u.id, u.nama, u.email, u.peran, u.aktif, u.alasan_nonaktif, pd.status_verifikasi, u.created_at,
                (SELECT COUNT(*)::int FROM sesi_skrining s WHERE s.user_id = u.id) AS jumlah_skrining
         FROM users u LEFT JOIN profil_dokter pd ON pd.user_id = u.id
         WHERE ($1::text IS NULL OR u.peran = $1)
           AND ($2::text IS NULL OR LOWER(u.nama) LIKE $2 OR LOWER(u.email) LIKE $2)
         ORDER BY u.created_at DESC, u.id DESC
         LIMIT 500`,
        [peran, q]
      );
      return rows.map((r) => ({
        id: r.id,
        nama: r.nama,
        email: r.email,
        peran: r.peran,
        aktif: r.aktif !== false,
        alasanNonaktif: r.alasan_nonaktif,
        statusVerifikasi: r.status_verifikasi,
        createdAt: toIso(r.created_at),
        jumlahSkrining: Number(r.jumlah_skrining),
      }));
    })
    .post(
      '/users/:userId/status',
      async ({ headers, params, body }) => {
        const admin = await requireUser(db, headers, { roles: ['admin'] });
        const userId = parseIntParam(params.userId, 'ID akun');
        if (userId === admin.id) throw badRequest('Anda tidak dapat menonaktifkan akun Anda sendiri.');
        const target = await db.query<{ peran: UserRole; nama: string }>('SELECT peran, nama FROM users WHERE id = $1', [userId]);
        if (!target.rows[0]) throw notFound('Akun tidak ditemukan.');
        if (target.rows[0].peran === 'admin') throw badRequest('Akun admin lain tidak dapat diubah dari dasbor.');
        const alasan = body.alasan?.trim() || null;
        if (!body.aktif && !alasan) throw badRequest('Alasan penonaktifan wajib diisi.');
        await db.query('UPDATE users SET aktif = $2, alasan_nonaktif = $3 WHERE id = $1', [
          userId,
          body.aktif,
          body.aktif ? null : alasan,
        ]);
        await writeAuditLog(db, {
          userId: admin.id,
          peran: admin.peran,
          aksi: body.aktif ? 'AKUN_AKTIFKAN' : 'AKUN_NONAKTIFKAN',
          entitas: 'users',
          entitasId: userId,
          detail: `${target.rows[0].nama} (${target.rows[0].peran})${alasan && !body.aktif ? `: ${alasan}` : ''}`,
          ip: clientIp(headers),
        });
        return { ok: true, aktif: body.aktif };
      },
      { body: t.Object({ aktif: t.Boolean(), alasan: t.Optional(t.String({ maxLength: 300 })) }) }
    )
    .get('/audit', async ({ headers, query }): Promise<AuditEntry[]> => {
      await requireUser(db, headers, { roles: ['admin'] });
      const limit = Math.max(1, Math.min(500, Number(query.limit) || 100));
      const aksi = typeof query.aksi === 'string' && query.aksi.trim() ? query.aksi.trim().toUpperCase() : null;
      const { rows } = await db.query<{
        id: number;
        waktu: Date;
        nama: string | null;
        peran: string | null;
        aksi: string;
        entitas: string;
        entitas_id: string | null;
        detail: string | null;
        ip_address: string | null;
      }>(
        `SELECT l.id, l.waktu, u.nama, l.peran, l.aksi, l.entitas, l.entitas_id, l.detail, l.ip_address
         FROM log_audit l LEFT JOIN users u ON u.id = l.user_id
         WHERE ($1::text IS NULL OR l.aksi LIKE $1 || '%')
         ORDER BY l.id DESC LIMIT $2`,
        [aksi, limit]
      );
      return rows.map((r) => ({
        id: r.id,
        waktu: toIso(r.waktu),
        userName: r.nama,
        peran: r.peran,
        aksi: r.aksi,
        entitas: r.entitas,
        entitasId: r.entitas_id,
        detail: r.detail,
        ip: r.ip_address,
      }));
    });
