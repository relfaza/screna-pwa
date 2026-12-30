import { Elysia, t } from 'elysia';
import type { AppContext } from '../context';
import type {
  ContextFactCreateRequest,
  ContextFactUpdateRequest,
  DiseaseUpdateRequest,
  EducationGuideUpsertRequest,
  PathwayUpdateRequest,
  RuleUpsertRequest,
  SymptomUpsertRequest,
  TriageUpdateRequest,
} from '../../shared/api';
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
  cfPakar: t.Optional(t.Union([t.Number(), t.Null()])),
});

const textList = t.Array(t.String({ maxLength: 700 }), { maxItems: 25 });

const symptomOptionSchema = t.Object({
  id: t.String({ maxLength: 40 }),
  label: t.String({ maxLength: 120 }),
  subtitle: t.Optional(t.Union([t.String({ maxLength: 200 }), t.Null()])),
  cfUser: t.Number(),
  isHighFever: t.Optional(t.Boolean()),
});

const symptomSchema = t.Object({
  question: t.String({ maxLength: 300 }),
  label: t.String({ maxLength: 120 }),
  explanation: t.String({ maxLength: 1000 }),
  isRedFlag: t.Boolean(),
  painRegion: t.Union([t.String(), t.Null()]),
  complaintCategories: t.Array(t.String(), { maxItems: 4 }),
  answerType: t.Optional(t.Union([t.String({ maxLength: 30 }), t.Null()])),
  promptHint: t.Optional(t.Union([t.String({ maxLength: 240 }), t.Null()])),
  options: t.Optional(t.Union([t.Array(symptomOptionSchema, { maxItems: 10 }), t.Null()])),
  questionsByPathway: t.Optional(t.Union([t.Record(t.String(), t.String({ maxLength: 300 })), t.Null()])),
  femaleReproductiveOnly: t.Optional(t.Union([t.Boolean(), t.Null()])),
});

const pathwaySchema = t.Object({
  label: t.Optional(t.String({ maxLength: 80 })),
  redFlagPriorityOrder: t.Optional(t.Array(t.String({ maxLength: 10 }), { maxItems: 20 })),
  durationChips: t.Optional(
    t.Array(t.Object({ label: t.String({ maxLength: 40 }), value: t.Integer() }), { maxItems: 6 })
  ),
  riskItemCodes: t.Optional(t.Array(t.String({ maxLength: 40 }), { maxItems: 10 })),
  steps: t.Array(
    t.Object({
      symptomCode: t.String({ maxLength: 10 }),
      showIf: t.Optional(
        t.Union([
          t.Object({
            symptomCode: t.Optional(t.Union([t.String({ maxLength: 10 }), t.Null()])),
            minCf: t.Optional(t.Number()),
            whenNegative: t.Optional(t.Boolean()),
            painLocations: t.Optional(t.Array(t.String({ maxLength: 30 }), { maxItems: 6 })),
          }),
          t.Null(),
        ])
      ),
      isCrossSafety: t.Optional(t.Boolean()),
    }),
    { maxItems: 25 }
  ),
});

const diseaseSchema = t.Object({
  name: t.String({ maxLength: 120 }),
  shortDescription: t.String({ maxLength: 700 }),
  triageRange: t.String({ maxLength: 60 }),
  relatedSymptoms: t.Array(t.String(), { maxItems: 40 }),
  educationDo: textList,
  educationAvoid: textList,
  educationSeeDoctor: textList,
  overview: t.Optional(t.String({ maxLength: 3000 })),
  typicalSymptoms: t.Optional(textList),
  causesAndTriggers: t.Optional(textList),
  emergencySigns: t.Optional(textList),
  mythsVsFacts: t.Optional(
    t.Array(t.Object({ myth: t.String({ maxLength: 400 }), fact: t.String({ maxLength: 650 }) }), { maxItems: 12 })
  ),
  references: t.Optional(textList),
});

const educationGuideSchema = t.Object({
  category: t.String({ maxLength: 30 }),
  badgeLabel: t.String({ maxLength: 60 }),
  title: t.String({ maxLength: 180 }),
  shortDescription: t.String({ maxLength: 700 }),
  overview: t.Optional(t.Union([t.String({ maxLength: 3000 }), t.Null()])),
  readMinutes: t.Number(),
  sections: t.Array(
    t.Object({
      heading: t.String({ maxLength: 180 }),
      summary: t.Optional(t.Union([t.String({ maxLength: 700 }), t.Null()])),
      points: textList,
    }),
    { maxItems: 12 }
  ),
  mythsVsFacts: t.Optional(
    t.Array(t.Object({ myth: t.String({ maxLength: 400 }), fact: t.String({ maxLength: 650 }) }), { maxItems: 12 })
  ),
  references: t.Optional(textList),
});

const triageSchema = t.Object({
  name: t.String({ maxLength: 80 }),
  timeframe: t.String({ maxLength: 120 }),
  recommendation: t.String({ maxLength: 600 }),
  reminderHours: t.Union([t.Integer(), t.Null()]),
  dontList: textList,
});

const contextFactSchema = t.Object({
  label: t.String({ maxLength: 120 }),
  description: t.Optional(t.String({ maxLength: 600 })),
  quickChips: t.Optional(
    t.Array(t.Object({ label: t.String({ maxLength: 40 }), value: t.Integer() }), { maxItems: 6 })
  ),
});

const contextFactCreateSchema = t.Object({
  label: t.String({ minLength: 3, maxLength: 120 }),
  description: t.Optional(t.String({ maxLength: 600 })),
});

/** Pakar = dokter dengan STR terverifikasi. Hanya pakar yang menyusun & mengubah isi klinis. */
const PAKAR = { roles: ['dokter' as const], verifiedDoctor: true };
const PAKAR_ATAU_ADMIN = { roles: ['admin' as const, 'dokter' as const], verifiedDoctor: true };

export const kbRoutes = ({ db, kb }: AppContext) =>
  new Elysia()
    // ---------- Publik: basis pengetahuan aktif (dipakai web & sinkronisasi offline Android) ----------
    .get('/api/kb', ({ headers, set }) => {
      set.headers['etag'] = kb.etag;
      set.headers['cache-control'] = 'public, max-age=30, must-revalidate';
      if (headers['if-none-match'] === kb.etag) {
        set.status = 304;
        return '';
      }
      return kb.kb;
    })
    .get('/kb/knowledge_base.json', ({ headers, set }) => {
      set.headers['etag'] = kb.etag;
      set.headers['cache-control'] = 'public, max-age=30, must-revalidate';
      if (headers['if-none-match'] === kb.etag) {
        set.status = 304;
        return '';
      }
      return kb.kb;
    })
    .get('/kb/version.json', ({ headers, set }) => {
      set.headers['etag'] = kb.versionEtag;
      set.headers['cache-control'] = 'public, max-age=30, must-revalidate';
      if (headers['if-none-match'] === kb.versionEtag) {
        set.status = 304;
        return '';
      }
      return {
        version: kb.kb.version,
        updatedAt: kb.kb.updatedAt,
        status: kb.kb.status ?? 'PUBLISHED',
        rulesCount: kb.kb.rules.length,
      };
    })

    // ---------- Tata kelola versi ----------
    // Pakar: buat & ubah draf, uji regresi, validasi draf yang tidak ia ubah (empat mata).
    // Admin: lihat, uji regresi, dan publikasikan versi VALIDATED. Admin tidak mengubah isi klinis.
    .group('/api/kb-admin', (app) =>
      app
        .get('/versions', async ({ headers }) => {
          await requireUser(db, headers, PAKAR_ATAU_ADMIN);
          return kb.listVersions();
        })
        .post(
          '/versions',
          async ({ headers, body }) => {
            const pakar = await requireUser(db, headers, PAKAR);
            return kb.createDraft(pakar, body?.catatan);
          },
          { body: t.Optional(t.Object({ catatan: t.Optional(t.String()) })) }
        )
        .get('/versions/:v', async ({ headers, params }) => {
          await requireUser(db, headers, PAKAR_ATAU_ADMIN);
          return kb.getVersion(parseIntParam(params.v, 'Versi'));
        })
        .post(
          '/versions/:v/rules',
          async ({ headers, params, body }) => {
            const actor = await requireUser(db, headers, PAKAR);
            return kb.upsertRule(parseIntParam(params.v, 'Versi'), actor, body as RuleUpsertRequest);
          },
          { body: ruleSchema }
        )
        .put(
          '/versions/:v/rules/:code',
          async ({ headers, params, body }) => {
            const actor = await requireUser(db, headers, PAKAR);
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
          const actor = await requireUser(db, headers, PAKAR);
          return kb.deleteRule(parseIntParam(params.v, 'Versi'), actor, params.code.toUpperCase());
        })
        .put(
          '/versions/:v/symptoms/:code',
          async ({ headers, params, body }) => {
            const actor = await requireUser(db, headers, PAKAR);
            return kb.upsertSymptom(parseIntParam(params.v, 'Versi'), actor, params.code, body as SymptomUpsertRequest);
          },
          { body: symptomSchema }
        )
        .put(
          '/versions/:v/diseases/:code',
          async ({ headers, params, body }) => {
            const actor = await requireUser(db, headers, PAKAR);
            return kb.updateDisease(parseIntParam(params.v, 'Versi'), actor, params.code, body as DiseaseUpdateRequest);
          },
          { body: diseaseSchema }
        )
        .put(
          '/versions/:v/triage/:code',
          async ({ headers, params, body }) => {
            const actor = await requireUser(db, headers, PAKAR);
            return kb.updateTriage(parseIntParam(params.v, 'Versi'), actor, params.code, body as TriageUpdateRequest);
          },
          { body: triageSchema }
        )
        .post(
          '/versions/:v/context-facts',
          async ({ headers, params, body }) => {
            const actor = await requireUser(db, headers, PAKAR);
            return kb.createContextFact(
              parseIntParam(params.v, 'Versi'),
              actor,
              body as ContextFactCreateRequest
            );
          },
          { body: contextFactCreateSchema }
        )
        .put(
          '/versions/:v/context-facts/:code',
          async ({ headers, params, body }) => {
            const actor = await requireUser(db, headers, PAKAR);
            return kb.updateContextFact(
              parseIntParam(params.v, 'Versi'),
              actor,
              params.code,
              body as ContextFactUpdateRequest
            );
          },
          { body: contextFactSchema }
        )
        .put(
          '/versions/:v/education-guides/:code',
          async ({ headers, params, body }) => {
            const actor = await requireUser(db, headers, PAKAR);
            return kb.upsertEducationGuide(
              parseIntParam(params.v, 'Versi'),
              actor,
              params.code,
              body as EducationGuideUpsertRequest
            );
          },
          { body: educationGuideSchema }
        )
        .delete('/versions/:v/education-guides/:code', async ({ headers, params }) => {
          const actor = await requireUser(db, headers, PAKAR);
          return kb.deleteEducationGuide(parseIntParam(params.v, 'Versi'), actor, params.code);
        })
        .put(
          '/versions/:v/pathways/:code',
          async ({ headers, params, body }) => {
            const actor = await requireUser(db, headers, PAKAR);
            return kb.updatePathway(parseIntParam(params.v, 'Versi'), actor, params.code, body as PathwayUpdateRequest);
          },
          { body: pathwaySchema }
        )
        .post('/versions/:v/sync-mobile-preset', async ({ headers, params }) => {
          const actor = await requireUser(db, headers, PAKAR);
          return kb.syncMobilePreset(parseIntParam(params.v, 'Versi'), actor);
        })
        .post('/versions/:v/regression', async ({ headers, params }) => {
          const actor = await requireUser(db, headers, PAKAR_ATAU_ADMIN);
          return kb.runRegression(parseIntParam(params.v, 'Versi'), actor);
        })
        .post('/versions/:v/validate', async ({ headers, params }) => {
          const doctor = await requireUser(db, headers, PAKAR);
          return kb.validate(parseIntParam(params.v, 'Versi'), doctor);
        })
        .post(
          '/versions/:v/reject',
          async ({ headers, params, body }) => {
            const admin = await requireUser(db, headers, { roles: ['admin'] });
            return kb.requestRevision(parseIntParam(params.v, 'Versi'), admin, body.alasan);
          },
          { body: t.Object({ alasan: t.String({ minLength: 5, maxLength: 600 }) }) }
        )
        .post('/versions/:v/publish', async ({ headers, params }) => {
          const admin = await requireUser(db, headers, { roles: ['admin'] });
          return kb.publish(parseIntParam(params.v, 'Versi'), admin);
        })
    );
