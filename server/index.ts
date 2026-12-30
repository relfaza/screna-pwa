import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initPostgresDatabase } from './db/client';
import { migrateLegacyDemoAccounts, seedDatabaseIfEmpty } from './db/seed';
import { ensurePakarSetup } from './routes/pakarAuth';
import { KbService } from './services/kbService';
import { createApp } from './app';
import { serveWithNode } from './lib/nodeServer';
import { assertProductionSecurityConfig } from './lib/security';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const bun = (globalThis as { Bun?: unknown }).Bun;

// Bun memuat .env otomatis; di Node kita muat manual (Node >= 20.12).
const envFile = path.join(ROOT, '.env');
if (!bun && fs.existsSync(envFile) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envFile);
}

const securityCheck = assertProductionSecurityConfig();
for (const warning of securityCheck.warnings) {
  console.warn(`[Screna API] Peringatan keamanan: ${warning}`);
}

const PORT = Number(process.env.PORT) || 3000;

const db = await initPostgresDatabase();
await seedDatabaseIfEmpty(db);
await ensurePakarSetup(db);
await migrateLegacyDemoAccounts(db);
const kb = new KbService(db);
await kb.reload();

const app = createApp({ db, kb, distDir: path.join(ROOT, 'dist') });

if (bun) {
  app.listen({ port: PORT, hostname: '0.0.0.0' });
} else {
  serveWithNode((req) => app.handle(req), PORT);
}

console.log(
  `[Screna API] Siap di http://localhost:${PORT} - runtime ${bun ? 'Bun' : 'Node.js'}, ` +
    `database ${db.mode === 'postgres' ? 'PostgreSQL' : 'PGlite (fallback)'}, basis pengetahuan v${kb.kb.version}`
);

const shutdown = async () => {
  await db.close().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
