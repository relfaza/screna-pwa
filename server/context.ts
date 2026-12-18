import type { PgDatabase } from './db/client';
import type { KbService } from './services/kbService';

export interface AppContext {
  db: PgDatabase;
  kb: KbService;
  /** Folder hasil `vite build` yang disajikan sebagai SPA (opsional). */
  distDir?: string;
}
