import { Elysia } from 'elysia';
import { cors } from '@elysiajs/cors';
import type { AppContext } from './context';
import { clientIp, HttpError } from './lib/http';
import { checkRequestRateLimit } from './lib/rateLimit';
import { applySecurityHeaders, resolveCorsOrigin } from './lib/security';
import { serveStatic } from './lib/static';
import { authRoutes } from './routes/auth';
import { homeRoutes } from './routes/home';
import { screeningRoutes } from './routes/screening';
import { sharingRoutes } from './routes/sharing';
import { adminRoutes } from './routes/admin';
import { adminAuthRoutes } from './routes/adminAuth';
import { adminOverviewRoutes } from './routes/adminOverview';
import { adminPatientsRoutes, adminUsersRoutes } from './routes/adminUsers';
import { adminAuditLogRoutes } from './routes/adminAuditLog';
import { pakarAuthRoutes } from './routes/pakarAuth';
import { pakarOverviewRoutes } from './routes/pakarOverview';
import { pakarSummariesRoutes } from './routes/pakarSummaries';
import { kbRoutes } from './routes/kb';

const isBun = typeof (globalThis as { Bun?: unknown }).Bun !== 'undefined';

/** Membangun aplikasi Elysia tanpa listen, dipakai server (Bun/Node) maupun pengujian (app.handle). */
export function createApp(ctx: AppContext) {
  return new Elysia()
    .use(
      cors({
        origin: (request) => {
          const origin = request.headers.get('origin');
          return Boolean(resolveCorsOrigin(origin));
        },
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
      })
    )
    .onBeforeHandle({ as: 'global' }, ({ request, headers, set }) => {
      const pathname = new URL(request.url).pathname;
      const decision = checkRequestRateLimit(pathname, request.method, clientIp(headers));
      if (decision && !decision.allowed) {
        set.status = 429;
        set.headers['retry-after'] = String(decision.retryAfterSeconds);
        applySecurityHeaders(pathname, set.headers);
        return {
          error: 'Terlalu banyak permintaan dalam waktu singkat. Silakan tunggu sebentar lalu coba lagi.',
          detail: { retryAfterSeconds: decision.retryAfterSeconds },
        };
      }
    })
    .onAfterHandle({ as: 'global' }, ({ request, set }) => {
      const pathname = new URL(request.url).pathname;
      applySecurityHeaders(pathname, set.headers);
    })
    .onError({ as: 'global' }, ({ code, error, request, set }) => {
      const pathname = (() => {
        try {
          return new URL(request.url).pathname;
        } catch {
          return '/api/';
        }
      })();
      applySecurityHeaders(pathname, set.headers);
      if (error instanceof HttpError) {
        set.status = error.status;
        return error.detail === undefined ? { error: error.message } : { error: error.message, detail: error.detail };
      }
      if (code === 'VALIDATION') {
        set.status = 422;
        return { error: 'Data yang dikirim tidak lengkap atau formatnya tidak sesuai.' };
      }
      if (code === 'PARSE') {
        set.status = 400;
        return { error: 'Format permintaan tidak dapat dibaca (JSON tidak valid).' };
      }
      if (code === 'NOT_FOUND') {
        set.status = 404;
        return { error: 'Endpoint tidak ditemukan.' };
      }
      console.error('[Screna API] Galat tak terduga:', error);
      set.status = 500;
      return { error: 'Terjadi kesalahan pada server. Silakan coba lagi.' };
    })
    .get('/api/health', () => ({
      status: 'ok',
      service: 'screna-api',
      runtime: isBun ? 'bun' : 'node',
      db: ctx.db.mode,
      kbVersion: ctx.kb.kb.version,
      time: new Date().toISOString(),
    }))
    .use(kbRoutes(ctx))
    .use(authRoutes(ctx))
    .use(homeRoutes(ctx))
    .use(screeningRoutes(ctx))
    .use(sharingRoutes(ctx))
    .use(adminRoutes(ctx))
    .use(adminAuthRoutes(ctx))
    .use(adminOverviewRoutes(ctx))
    .use(adminUsersRoutes(ctx))
    .use(adminPatientsRoutes(ctx))
    .use(adminAuditLogRoutes(ctx))
    .use(pakarAuthRoutes(ctx))
    .use(pakarOverviewRoutes(ctx))
    .use(pakarSummariesRoutes(ctx))
    .get('/api/*', ({ set }) => {
      set.status = 404;
      return { error: 'Endpoint tidak ditemukan.' };
    })
    .get('/*', ({ request }) =>
      serveStatic(ctx.distDir, new URL(request.url).pathname, request.headers.get('if-none-match'))
    );
}

export type HealioApp = ReturnType<typeof createApp>;
