import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { DoctorListItem, SessionSummary } from '../../shared/api';
import { COMPLAINT_CATEGORIES, complaintLabel } from '../../shared/complaints';
import { SUPPLEMENTAL_RED_FLAGS } from '../../shared/forwardChainingEngine';
import {
  buildHybridInputFromPayload,
  HybridScreeningEvaluator,
  type HybridScreeningResult,
} from '../../shared/hybridScreeningEvaluator';
import type { KnowledgeBase, ScreeningResult } from '../../shared/types';
import { saveScreeningSessionWithResult } from '../db/seed';
import { writeAuditLog } from '../lib/auth';
import { badRequest, clientIp, HttpError, parseIntParam, requireUser } from '../lib/http';
import { getSessionRow, loadSessionDetail, SESSION_SELECT, type SessionRow, toSummary } from '../services/sessionService';

const inferBody = {
  answers: t.Record(t.String(), t.Boolean()),
  durationDays: t.Number(),
  isVulnerable: t.Boolean(),
  hasAlarmSigns: t.Boolean(),
};

/** Hanya kode gejala yang dikenal basis pengetahuan (termasuk suplemen red flag G21-G23) yang diteruskan ke mesin inferensi. */
function sanitizeAnswers(kb: KnowledgeBase, answers: Record<string, boolean>): Record<string, boolean> {
  const known = new Set(kb.symptoms.map((s) => s.code));
  for (const supCode of Object.keys(SUPPLEMENTAL_RED_FLAGS)) known.add(supCode);
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(answers)) {
    const code = k.trim().toUpperCase();
    if (known.has(code) && typeof v === 'boolean') out[code] = v;
  }
  return out;
}

function sanitizeDuration(d: number): number {
  if (!Number.isFinite(d) || d < 0 || d > 365) throw badRequest('Durasi gejala harus 0-365 hari.');
  return Math.round(d);
}

export const screeningRoutes = ({ db, kb }: AppContext) =>
  new Elysia({ prefix: '/api' })
    // Inferensi tanpa menyimpan (tamu / tanpa persetujuan penyimpanan data).
    .post(
      '/screening/infer',
      ({ body }): ScreeningResult =>
        kb.engine.infer({
          answers: sanitizeAnswers(kb.kb, body.answers),
          durationDays: sanitizeDuration(body.durationDays),
          isVulnerable: body.isVulnerable,
          hasAlarmSigns: body.hasAlarmSigns,
        }),
      { body: t.Object(inferBody) }
    )
    // Inferensi hybrid + Certainty Factor tanpa menyimpan (paritas dengan Android).
    .post(
      '/screening/infer-hybrid',
      ({ body }): HybridScreeningResult => {
        const answers = sanitizeAnswers(kb.kb, body.answers);
        const evaluator = new HybridScreeningEvaluator(kb.kb);
        return evaluator.evaluate(
          buildHybridInputFromPayload({
            answers,
            durationDays: sanitizeDuration(body.durationDays),
            isVulnerable: body.isVulnerable,
            hasAlarmSigns: body.hasAlarmSigns,
            hasDrugRiskFactor: body.hasDrugRiskFactor,
            clinicalMetadata: body.clinicalMetadata ?? null,
          })
        );
      },
      {
        body: t.Object({
          ...inferBody,
          hasDrugRiskFactor: t.Optional(t.Boolean()),
          clinicalMetadata: t.Optional(
            t.Object({
              subjectType: t.Optional(t.Union([t.Literal('SELF'), t.Literal('FAMILY')])),
              subjectLabel: t.Optional(t.String({ maxLength: 80 })),
              subjectAge: t.Optional(t.Union([t.Number(), t.Null()])),
              subjectGender: t.Optional(t.Union([t.Literal('L'), t.Literal('P'), t.Null()])),
              hasDrugRiskFactor: t.Optional(t.Boolean()),
              triggers: t.Optional(t.Array(t.String({ maxLength: 60 }), { maxItems: 20 })),
              rawAnswers: t.Optional(
                t.Record(
                  t.String(),
                  t.Object({
                    label: t.String({ maxLength: 120 }),
                    cfUser: t.Number(),
                  })
                )
              ),
              cfFinal: t.Optional(t.Union([t.Number(), t.Null()])),
              suspectedCf: t.Optional(
                t.Array(
                  t.Object({
                    code: t.String({ maxLength: 20 }),
                    name: t.String({ maxLength: 120 }),
                    cf: t.Number(),
                  }),
                  { maxItems: 10 }
                )
              ),
              skippedAfterRedFlag: t.Optional(t.Boolean()),
            })
          ),
        }),
      }
    )
    .post(
      '/screenings',
      async ({ body, headers }) => {
        const user = await requireUser(db, headers, { roles: ['pasien'] });
        if (!body.consent) {
          throw badRequest('Persetujuan penyimpanan data diperlukan untuk menyimpan hasil ke riwayat.');
        }
        if (!COMPLAINT_CATEGORIES.some((c) => c.code === body.complaintCategory)) {
          throw badRequest('Kategori keluhan utama tidak dikenal.');
        }
        const answers = sanitizeAnswers(kb.kb, body.answers);
        if (Object.keys(answers).length === 0) throw badRequest('Jawaban skrining kosong.');

        // Idempotensi sinkronisasi offline (T23): bila clientUuid sudah pernah tersimpan, kembalikan sesi lama.
        const clientUuid = body.clientUuid?.trim() || null;
        if (clientUuid) {
          const existing = await db.query<{ id: number }>(
            'SELECT id FROM sesi_skrining WHERE user_id = $1 AND client_uuid = $2 LIMIT 1',
            [user.id, clientUuid]
          );
          if (existing.rows[0]) {
            const detail = await loadSessionDetail(db, kb.kb, existing.rows[0].id, user.pengingatAktif);
            return { id: detail.summary.id, result: detail.result };
          }
        }

        const { sessionId, result } = await db.transaction(async (tx) => {
          const saved = await saveScreeningSessionWithResult(tx, kb.engine, {
            userId: user.id,
            chiefComplaint: complaintLabel(body.complaintCategory),
            durationDays: sanitizeDuration(body.durationDays),
            isVulnerable: body.isVulnerable,
            hasAlarmSigns: body.hasAlarmSigns,
            durationSeconds: Math.max(1, Math.min(3600, Math.round(body.durationSeconds ?? 60))),
            answers,
            clientUuid,
            painLocation: body.painLocation ?? null,
            lastMealTime: body.lastMealTime ?? null,
            secondaryComplaint: body.secondaryComplaintCategory
              ? complaintLabel(body.secondaryComplaintCategory)
              : null,
            clinicalMetadata: body.clinicalMetadata ?? null,
            hasDrugRiskFactor: body.clinicalMetadata?.hasDrugRiskFactor,
            kb: kb.kb,
          });
          await writeAuditLog(tx, {
            userId: user.id,
            peran: user.peran,
            aksi: 'SKRINING_SIMPAN',
            entitas: 'sesi_skrining',
            entitasId: saved.sessionId,
            detail: `Triase ${saved.result.triageCode}, versi ${saved.result.kbVersion}`,
            ip: clientIp(headers),
          });
          return saved;
        });
        return { id: sessionId, result };
      },
      {
        body: t.Object({
          ...inferBody,
          complaintCategory: t.String(),
          durationSeconds: t.Optional(t.Number()),
          consent: t.Boolean(),
          clientUuid: t.Optional(t.String()),
          painLocation: t.Optional(t.String()),
          lastMealTime: t.Optional(t.String()),
          secondaryComplaintCategory: t.Optional(t.String()),
          clinicalMetadata: t.Optional(
            t.Object({
              subjectType: t.Optional(t.Union([t.Literal('SELF'), t.Literal('FAMILY')])),
              subjectLabel: t.Optional(t.String({ maxLength: 80 })),
              subjectAge: t.Optional(t.Union([t.Number(), t.Null()])),
              subjectGender: t.Optional(t.Union([t.Literal('L'), t.Literal('P'), t.Null()])),
              hasDrugRiskFactor: t.Optional(t.Boolean()),
              triggers: t.Optional(t.Array(t.String({ maxLength: 60 }), { maxItems: 20 })),
              rawAnswers: t.Optional(
                t.Record(
                  t.String(),
                  t.Object({
                    label: t.String({ maxLength: 120 }),
                    cfUser: t.Number(),
                  })
                )
              ),
              cfFinal: t.Optional(t.Union([t.Number(), t.Null()])),
              suspectedCf: t.Optional(
                t.Array(
                  t.Object({
                    code: t.String({ maxLength: 20 }),
                    name: t.String({ maxLength: 120 }),
                    cf: t.Number(),
                  }),
                  { maxItems: 10 }
                )
              ),
              skippedAfterRedFlag: t.Optional(t.Boolean()),
            })
          ),
        }),
      }
    )
    .get('/screenings', async ({ headers }): Promise<SessionSummary[]> => {
      const user = await requireUser(db, headers, { roles: ['pasien'] });
      const { rows } = await db.query<SessionRow>(
        `${SESSION_SELECT} WHERE s.user_id = $1 ORDER BY s.created_at DESC, s.id DESC`,
        [user.id]
      );
      return rows.map((r) => toSummary(r, user.pengingatAktif));
    })
    .get('/screenings/:id', async ({ headers, params }) => {
      const user = await requireUser(db, headers, { roles: ['pasien'] });
      const id = parseIntParam(params.id);
      const row = await getSessionRow(db, id);
      if (row.user_id !== user.id) throw new HttpError(404, 'Sesi skrining tidak ditemukan.');
      return loadSessionDetail(db, kb.kb, id, user.pengingatAktif);
    })
    .delete('/screenings/:id', async ({ headers, params }) => {
      const user = await requireUser(db, headers, { roles: ['pasien'] });
      const id = parseIntParam(params.id);
      const row = await getSessionRow(db, id);
      if (row.user_id !== user.id) throw new HttpError(404, 'Sesi skrining tidak ditemukan.');
      await db.transaction(async (tx) => {
        await tx.query('DELETE FROM sesi_skrining WHERE id = $1', [id]);
        await writeAuditLog(tx, {
          userId: user.id,
          peran: user.peran,
          aksi: 'SKRINING_HAPUS',
          entitas: 'sesi_skrining',
          entitasId: id,
          detail: 'Pasien menghapus data skrining beserta jawaban, jejak inferensi, dan tautan berbagi',
          ip: clientIp(headers),
        });
      });
      return { ok: true };
    })
    .get('/doctors', async ({ headers }): Promise<DoctorListItem[]> => {
      await requireUser(db, headers);
      const { rows } = await db.query<{ id: number; nama: string; spesialisasi: string; instansi: string }>(
        `SELECT u.id, u.nama, pd.spesialisasi, pd.instansi
         FROM users u JOIN profil_dokter pd ON pd.user_id = u.id
         WHERE pd.status_verifikasi = 'VERIFIED' ORDER BY u.nama`
      );
      return rows;
    });
