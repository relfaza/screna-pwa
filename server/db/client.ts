import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_SQL_PATH = path.join(__dirname, 'schema.pg.sql');

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface PgDatabase {
  readonly mode: 'postgres' | 'pglite';
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: PgDatabase) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export interface CreateDbOptions {
  databaseUrl?: string;
  useMemoryPglite?: boolean;
  pgliteDir?: string;
}

class NodePgAdapter implements PgDatabase {
  public readonly mode = 'postgres' as const;
  constructor(private readonly pool: pg.Pool) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    const res = await this.pool.query(sql, params);
    return {
      rows: res.rows as T[],
      rowCount: res.rowCount ?? res.rows.length,
    };
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async transaction<T>(fn: (tx: PgDatabase) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    const txAdapter: PgDatabase = {
      mode: 'postgres',
      query: async <R>(sql: string, params: unknown[] = []) => {
        const r = await client.query(sql, params);
        return { rows: r.rows as R[], rowCount: r.rowCount ?? r.rows.length };
      },
      exec: async (sql: string) => {
        await client.query(sql);
      },
      transaction: (nestedFn) => nestedFn(txAdapter),
      close: async () => {},
    };

    try {
      await client.query('BEGIN');
      const result = await fn(txAdapter);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

class PGliteAdapter implements PgDatabase {
  public readonly mode = 'pglite' as const;
  constructor(private readonly pglite: PGlite) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    const res = await this.pglite.query<T>(sql, params);
    return {
      rows: res.rows,
      rowCount: res.affectedRows ?? res.rows.length,
    };
  }

  async exec(sql: string): Promise<void> {
    await this.pglite.exec(sql);
  }

  async transaction<T>(fn: (tx: PgDatabase) => Promise<T>): Promise<T> {
    return this.pglite.transaction(async (tx) => {
      const txAdapter: PgDatabase = {
        mode: 'pglite',
        query: async <R>(sql: string, params: unknown[] = []) => {
          const r = await tx.query<R>(sql, params);
          return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
        },
        exec: async (sql: string) => {
          await tx.exec(sql);
        },
        transaction: (nestedFn) => nestedFn(txAdapter),
        close: async () => {},
      };
      return fn(txAdapter);
    });
  }

  async close(): Promise<void> {
    await this.pglite.close();
  }
}

export async function initPostgresDatabase(options: CreateDbOptions = {}): Promise<PgDatabase> {
  const schemaSql = fs.readFileSync(SCHEMA_SQL_PATH, 'utf8');

  if (!options.useMemoryPglite) {
    const dbUrl = options.databaseUrl ?? process.env.DATABASE_URL;
    if (dbUrl) {
      const pool = new pg.Pool({
        connectionString: dbUrl,
        max: 15,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 3_000,
      });
      try {
        await pool.query('SELECT 1');
        const adapter = new NodePgAdapter(pool);
        await adapter.exec(schemaSql);
        console.log('[Screna DB] Terhubung ke server PostgreSQL (DATABASE_URL).');
        return adapter;
      } catch {
        await pool.end().catch(() => {});
        console.log(
          '[Screna DB] Server PostgreSQL pada DATABASE_URL belum aktif, otomatis menggunakan fallback PGlite (embedded PostgreSQL 16).'
        );
      }
    }
  }

  let pglite: PGlite;
  if (options.useMemoryPglite) {
    pglite = new PGlite();
  } else {
    const dataDir =
      options.pgliteDir ??
      process.env.PGLITE_DATA_DIR ??
      path.resolve(__dirname, '../../data/pglite');
    fs.mkdirSync(dataDir, { recursive: true });
    pglite = new PGlite(dataDir);
  }

  const adapter = new PGliteAdapter(pglite);
  await adapter.exec(schemaSql);
  return adapter;
}
