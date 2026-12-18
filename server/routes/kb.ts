import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type { RuleUpsertRequest } from '../../shared/api';
import { parseIntParam, requireUser } from '../lib/http';

const premiseSchema = t.Object({
  clauseGroup: t.Integer(),
  factCode: t.String(),
  operator: t.String(),
  value: t.String(),
});

const ruleSchema = t.Object({
  type: t.Union([t.Literal('RED_FLAG'), t.Literal('DIAGNOSIS'), t.Literal('TRIAGE'), t.Literal('DEFAULT')]),
  priority: t.Integer(),
  expression: t.Optional(t.String()),
  conclusion: t.String(),
  conclusionLabel: t.String(),
  explanation: t.String(),
  premises: t.Array(premiseSchema),
});

export const kbRoutes = ({ db, kb }: AppContext) =>
  new Elysia()
    // ---------- Publik: basis pengetahuan aktif (dipakai web & sinkronisasi offline Android) ----------
    .get('/api/kb', () => kb.kb)
    .get('/kb/knowledge_base.json', () => kb.kb)
    .get('/kb/version.json', () => ({
      version: kb.kb.version,
      updatedAt: kb.kb.updatedAt,
      status: kb.kb.status ?? 'PUBLISHED',
      rulesCount: kb.kb.rules.length,
    }))

    // ---------- Tata kelola versi (admin & dokter terverifikasi) ----------
    .group('/api/kb-admin', (app) =>
      app
        .get('/versions', async ({ headers }) => {
          await requireUser(db, headers, { roles: ['admin', 'dokter'], verifiedDoctor: true });
          return kb.listVersions();
        })
        .post(
          '/versions',
          async ({ headers, body }) => {
            const admin = await requireUser(db, headers, { roles: ['admin'] });
            return kb.createDraft(admin, body?.catatan);
          },
          { body: t.Optional(t.Object({ catatan: t.Optional(t.String()) })) }
        )
        .get('/versions/:v', async ({ headers, params }) => {
          await requireUser(db, headers, { roles: ['admin', 'dokter'], verifiedDoctor: true });
          return kb.getVersion(parseIntParam(params.v, 'Versi'));
        })
        .post(
          '/versions/:v/rules',
          async ({ headers, params, body }) => {
            const actor = await requireUser(db, headers, { roles: ['admin', 'dokter'], verifiedDoctor: true });
            return kb.upsertRule(parseIntParam(params.v, 'Versi'), actor, body as RuleUpsertRequest);
          },
          { body: ruleSchema }
        )
        .put(
          '/versions/:v/rules/:code',
          async ({ headers, params, body }) => {
            const actor = await requireUser(db, headers, { roles: ['admin', 'dokter'], verifiedDoctor: true });
            return kb.upsertRule(
              parseIntParam(params.v, 'Versi'),
              actor,
              body as RuleUpsertRequest,
              params.code.toUpperCase()
            );
          },
          { body: ruleSchema }
        )
        .delete('/versions/:v/rules/:code', async ({ headers, params }) => {
          const actor = await requireUser(db, headers, { roles: ['admin', 'dokter'], verifiedDoctor: true });
          return kb.deleteRule(parseIntParam(params.v, 'Versi'), actor, params.code.toUpperCase());
        })
        .post('/versions/:v/regression', async ({ headers, params }) => {
          const actor = await requireUser(db, headers, { roles: ['admin', 'dokter'], verifiedDoctor: true });
          return kb.runRegression(parseIntParam(params.v, 'Versi'), actor);
        })
        .post('/versions/:v/validate', async ({ headers, params }) => {
          const doctor = await requireUser(db, headers, { roles: ['dokter'], verifiedDoctor: true });
          return kb.validate(parseIntParam(params.v, 'Versi'), doctor);
        })
        .post('/versions/:v/publish', async ({ headers, params }) => {
          const admin = await requireUser(db, headers, { roles: ['admin'] });
          return kb.publish(parseIntParam(params.v, 'Versi'), admin);
        })
    );
