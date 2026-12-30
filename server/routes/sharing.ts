import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { DoctorInboxItem, DoctorShareView, PatientShareItem, ShareInfo } from '../../shared/api';
import type { TriageCode } from '../../shared/types';
import { generateShareToken, writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, HttpError, notFound, parseIntParam, requireUser, toIso } from '../lib/http';
import {
  getSessionRow,
  loadAnswers,
  rebuildResult,
  SHARE_SELECT,
  type ShareRow,
  shareStatus,
  toShareInfo,
  toSummary,
} from '../services/sessionService';
import { createNotification } from '../services/notificationService';

function ageFrom(birthYear: number | null): number | null {
  return birthYear ? new Date().getFullYear() - birthYear : null;
}

async function findShareByToken(db: AppContext['db'], token: string): Promise<ShareRow> {
  const { rows } = await db.query<ShareRow>(`${SHARE_SELECT} WHERE b.token_akses = $1`, [token.trim()]);
  if (!rows[0]) throw notFound('Tautan berbagi tidak ditemukan. Periksa kembali kode yang diberikan pasien.');
  return rows[0];
}

function assertShareUsable(share: ShareRow, doctorId: number): void {
  const status = shareStatus(share);
  if (status === 'DICABUT') throw new HttpError(410, 'Akses ke hasil ini telah dicabut oleh pasien.');
  if (status === 'KEDALUWARSA') throw new HttpError(410, 'Masa berlaku tautan berbagi sudah habis.');
  if (share.dokter_id !== null && share.dokter_id !== doctorId) {
    throw new HttpError(403, 'Hasil ini dibagikan kepada dokter lain.');
  }
}

export const sharingRoutes = ({ db, kb }: AppContext) =>
  new Elysia({ prefix: '/api' })
    // ---------- Pasien ----------
    .post(
      '/shares',
      async ({ body, headers }): Promise<ShareInfo> => {
        const user = await requireUser(db, headers, { roles: ['pasien'] });
        if (!body.consent) throw badRequest('Persetujuan eksplisit diperlukan sebelum membagikan hasil skrining.');
        if (![1, 3, 7].includes(body.durasiHari)) throw badRequest('Durasi akses hanya 1, 3, atau 7 hari.');
        const session = await getSessionRow(db, body.sessionId);
        if (session.user_id !== user.id) throw notFound('Sesi skrining tidak ditemukan.');

        if (body.doctorId !== undefined && body.doctorId !== null) {
          const doc = await db.query(
            `SELECT 1 FROM profil_dokter WHERE user_id = $1 AND status_verifikasi = 'VERIFIED'`,
            [body.doctorId]
          );
          if (!doc.rows.length) throw badRequest('Dokter tujuan tidak ditemukan atau belum terverifikasi.');
        }

        const expiresAt = new Date(Date.now() + body.durasiHari * 86400 * 1000).toISOString();
        const id = await db.transaction(async (tx) => {
          const ins = await tx.query<{ id: number }>(
            `INSERT INTO berbagi_hasil (sesi_id, pasien_id, dokter_id, token_akses, opsi_data, durasi_hari, kedaluwarsa)
             VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7) RETURNING id`,
            [
              body.sessionId,
              user.id,
              body.doctorId ?? null,
              generateShareToken(),
              JSON.stringify(body.options),
              body.durasiHari,
              expiresAt,
            ]
          );
          await writeAuditLog(tx, {
            userId: user.id,
            peran: user.peran,
            aksi: 'BERBAGI_BUAT',
            entitas: 'berbagi_hasil',
            entitasId: ins.rows[0].id,
            detail: `Sesi #${body.sessionId}, ${body.durasiHari} hari, opsi ${JSON.stringify(body.options)}`,
            ip: clientIp(headers),
          });
          return ins.rows[0].id;
        });
        const { rows } = await db.query<ShareRow>(`${SHARE_SELECT} WHERE b.id = $1`, [id]);
        return toShareInfo(rows[0]);
      },
      {
        body: t.Object({
          sessionId: t.Integer(),
          doctorId: t.Optional(t.Union([t.Integer(), t.Null()])),
          options: t.Object({ jawaban: t.Boolean(), jejakAturan: t.Boolean(), konteks: t.Boolean() }),
          durasiHari: t.Integer(),
          consent: t.Boolean(),
        }),
      }
    )
    .get('/shares', async ({ headers }): Promise<PatientShareItem[]> => {
      const user = await requireUser(db, headers, { roles: ['pasien'] });
      const { rows } = await db.query<ShareRow & { keluhan_utama: string; kode_triase: TriageCode; sesi_created: Date }>(
        `SELECT b.*, u.nama AS dokter_nama, s.keluhan_utama, s.kode_triase, s.created_at AS sesi_created
         FROM berbagi_hasil b
         JOIN sesi_skrining s ON s.id = b.sesi_id
         LEFT JOIN users u ON u.id = b.dokter_id
         WHERE b.pasien_id = $1 ORDER BY b.id DESC`,
        [user.id]
      );
      return rows.map((r) => ({
        ...toShareInfo(r),
        keluhanUtama: r.keluhan_utama,
        triageCode: r.kode_triase,
        sessionCreatedAt: toIso(r.sesi_created),
      }));
    })
    .post('/shares/revoke-all', async ({ headers }) => {
      const user = await requireUser(db, headers, { roles: ['pasien'] });
      const res = await db.query(
        `UPDATE berbagi_hasil
         SET dicabut_pada = NOW()
         WHERE pasien_id = $1 AND dicabut_pada IS NULL AND kedaluwarsa > NOW()`,
        [user.id]
      );
      await writeAuditLog(db, {
        userId: user.id,
        peran: user.peran,
        aksi: 'BERBAGI_CABUT_SEMUA',
        entitas: 'berbagi_hasil',
        entitasId: user.id,
        detail: `Pasien mencabut semua izin berbagi aktif (${res.rowCount ?? 0} tautan)`,
        ip: clientIp(headers),
      });
      return { ok: true, revokedCount: res.rowCount ?? 0 };
    })
    .post('/shares/:id/revoke', async ({ headers, params }): Promise<ShareInfo> => {
      const user = await requireUser(db, headers, { roles: ['pasien'] });
      const id = parseIntParam(params.id);
      const { rows } = await db.query<ShareRow>(`${SHARE_SELECT} WHERE b.id = $1 AND b.pasien_id = $2`, [id, user.id]);
      if (!rows[0]) throw notFound('Data berbagi tidak ditemukan.');
      if (!rows[0].dicabut_pada) {
        await db.query('UPDATE berbagi_hasil SET dicabut_pada = NOW() WHERE id = $1', [id]);
        await writeAuditLog(db, {
          userId: user.id,
          peran: user.peran,
          aksi: 'BERBAGI_CABUT',
          entitas: 'berbagi_hasil',
          entitasId: id,
          detail: 'Pasien mencabut akses dokter',
          ip: clientIp(headers),
        });
      }
      const after = await db.query<ShareRow>(`${SHARE_SELECT} WHERE b.id = $1`, [id]);
      return toShareInfo(after.rows[0]);
    })

    // ---------- Dokter ----------
    .get('/doctor/inbox', async ({ headers }): Promise<DoctorInboxItem[]> => {
      const doctor = await requireUser(db, headers, { roles: ['dokter'], verifiedDoctor: true });
      const { rows } = await db.query<
        ShareRow & {
          pasien_nama: string;
          pasien_tahun_lahir: number | null;
          keluhan_utama: string;
          kode_triase: TriageCode;
          triase_nama: string;
          triase_warna: string;
          is_red_flag: boolean;
          dugaan_nama: string | null;
        }
      >(
        `SELECT b.*, NULL AS dokter_nama, up.nama AS pasien_nama, up.tahun_lahir AS pasien_tahun_lahir,
                s.keluhan_utama, s.kode_triase, s.is_red_flag, t.nama AS triase_nama, t.warna_hex AS triase_warna,
                p.nama AS dugaan_nama
         FROM berbagi_hasil b
         JOIN sesi_skrining s ON s.id = b.sesi_id
         JOIN users up ON up.id = b.pasien_id
         JOIN tingkat_triase t ON t.kode = s.kode_triase
         LEFT JOIN penyakit p ON p.kode = s.dugaan_utama
         WHERE b.dokter_id = $1
         ORDER BY (b.dicabut_pada IS NULL AND b.kedaluwarsa > NOW()) DESC, s.kode_triase ASC, b.id DESC`,
        [doctor.id]
      );
      return rows.map((r) => ({
        shareId: r.id,
        token: r.token_akses,
        status: shareStatus(r),
        patientName: r.pasien_nama,
        patientAge: ageFrom(r.pasien_tahun_lahir),
        keluhanUtama: r.keluhan_utama,
        triageCode: r.kode_triase,
        triageName: r.triase_nama,
        triageColor: r.triase_warna,
        isRedFlag: Boolean(r.is_red_flag),
        dugaanUtamaNama: r.dugaan_nama,
        sharedAt: toIso(r.persetujuan_waktu),
        expiresAt: toIso(r.kedaluwarsa),
        openCount: Number(r.jumlah_dibuka ?? 0),
        hasNote: Boolean(r.catatan_dokter),
      }));
    })
    .get('/doctor/shares/:token', async ({ headers, params }): Promise<DoctorShareView> => {
      const doctor = await requireUser(db, headers, { roles: ['dokter'], verifiedDoctor: true });
      const share = await findShareByToken(db, params.token);
      assertShareUsable(share, doctor.id);

      await db.query(
        `UPDATE berbagi_hasil
         SET dokter_id = COALESCE(dokter_id, $2), jumlah_dibuka = jumlah_dibuka + 1, terakhir_dibuka_dokter = NOW()
         WHERE id = $1`,
        [share.id, doctor.id]
      );
      await writeAuditLog(db, {
        userId: doctor.id,
        peran: doctor.peran,
        aksi: 'BERBAGI_DIBUKA',
        entitas: 'berbagi_hasil',
        entitasId: share.id,
        detail: `Dokter membuka hasil skrining sesi #${share.sesi_id}`,
        ip: clientIp(headers),
      });

      const refreshed = (await db.query<ShareRow>(`${SHARE_SELECT} WHERE b.id = $1`, [share.id])).rows[0];
      const info = toShareInfo(refreshed);
      const session = await getSessionRow(db, share.sesi_id);
      const patient = await db.query<{ nama: string; tahun_lahir: number | null }>(
        'SELECT nama, tahun_lahir FROM users WHERE id = $1',
        [share.pasien_id]
      );
      const answers = await loadAnswers(db, share.sesi_id);
      const fullResult = await rebuildResult(db, kb.kb, session, answers);

      // Minimisasi data sesuai pilihan pasien (UU PDP).
      const result = {
        ...fullResult,
        firedRules: info.options.jejakAturan ? fullResult.firedRules : [],
        contextSummary: info.options.konteks
          ? fullResult.contextSummary
          : { durationDays: 0, isVulnerable: false, hasAlarmSigns: false },
      };

      return {
        share: info,
        patient: { nama: patient.rows[0]?.nama ?? 'Pasien', usia: ageFrom(patient.rows[0]?.tahun_lahir ?? null) },
        summary: toSummary(session),
        result,
        answers: info.options.jawaban ? answers : null,
      };
    })
    .post(
      '/doctor/shares/:token/note',
      async ({ headers, params, body }): Promise<ShareInfo> => {
        const doctor = await requireUser(db, headers, { roles: ['dokter'], verifiedDoctor: true });
        const share = await findShareByToken(db, params.token);
        assertShareUsable(share, doctor.id);
        const catatan = body.catatan.trim();
        if (catatan.length < 2 || catatan.length > 2000) throw badRequest('Catatan dokter harus 2-2000 karakter.');
        await db.transaction(async (tx) => {
          await tx.query(
            `UPDATE berbagi_hasil SET catatan_dokter = $2, catatan_dokter_oleh = $3, catatan_waktu = NOW(),
                    dokter_id = COALESCE(dokter_id, $3)
             WHERE id = $1`,
            [share.id, catatan, doctor.id]
          );
          await createNotification(tx, {
            userId: share.pasien_id,
            tipe: 'DOCTOR_NOTE',
            judul: `Catatan baru dari ${doctor.nama}`,
            pesan: catatan.length > 140 ? `${catatan.slice(0, 137)}...` : catatan,
            sessionId: share.sesi_id,
          });
          await writeAuditLog(tx, {
            userId: doctor.id,
            peran: doctor.peran,
            aksi: 'BERBAGI_CATATAN',
            entitas: 'berbagi_hasil',
            entitasId: share.id,
            detail: 'Dokter menambahkan catatan untuk pasien dan notifikasi terkirim',
            ip: clientIp(headers),
          });
        });
        const after = await db.query<ShareRow>(`${SHARE_SELECT} WHERE b.id = $1`, [share.id]);
        return toShareInfo(after.rows[0]);
      },
      { body: t.Object({ catatan: t.String() }) }
    );
