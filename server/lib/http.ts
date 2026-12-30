import type { PgDatabase } from '../db/client';
import type { UserProfile, UserRole } from '../../shared/types';
import { extractUserFromHeader } from './auth';

/** Galat HTTP terkontrol; dipetakan ke respons JSON { error } oleh onError global. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly detail?: unknown
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const badRequest = (msg: string, detail?: unknown) => new HttpError(400, msg, detail);
export const notFound = (msg = 'Data tidak ditemukan.') => new HttpError(404, msg);
export const conflict = (msg: string, detail?: unknown) => new HttpError(409, msg, detail);

export interface AuthOptions {
  roles?: UserRole[];
  /** Dokter wajib sudah diverifikasi admin (STR tervalidasi). */
  verifiedDoctor?: boolean;
}

export async function requireUser(
  db: PgDatabase,
  headers: Record<string, string | undefined>,
  opts: AuthOptions = {}
): Promise<UserProfile> {
  const user = await extractUserFromHeader(headers.authorization, db);
  if (!user) throw new HttpError(401, 'Sesi Anda berakhir atau belum masuk. Silakan masuk kembali.');
  if (opts.roles && !opts.roles.includes(user.peran)) {
    throw new HttpError(403, 'Anda tidak memiliki akses ke fitur ini.');
  }
  if (opts.verifiedDoctor && user.peran === 'dokter' && user.statusVerifikasi !== 'VERIFIED') {
    throw new HttpError(
      403,
      'Akun dokter Anda belum diverifikasi admin. Fitur klinis aktif setelah STR terverifikasi.'
    );
  }
  return user;
}

export async function optionalUser(
  db: PgDatabase,
  headers: Record<string, string | undefined>
): Promise<UserProfile | null> {
  return extractUserFromHeader(headers.authorization, db);
}

/** IP klien untuk log audit. Header x-forwarded-for hanya dipercaya bila SCRENA_TRUST_PROXY=1/true. */
export function clientIp(headers: Record<string, string | undefined>): string {
  const trustProxy = (process.env.SCRENA_TRUST_PROXY ?? '').trim().toLowerCase();
  if (trustProxy === '1' || trustProxy === 'true') {
    const fwd = headers['x-forwarded-for'];
    if (fwd) return fwd.split(',')[0].trim();
  }
  return headers['x-real-ip'] ?? 'lokal';
}

export function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (v === null || v === undefined) return '';
  return new Date(String(v)).toISOString();
}

export function toIsoOrNull(v: unknown): string | null {
  return v === null || v === undefined ? null : toIso(v);
}

export function parseIntParam(raw: string, label = 'ID'): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw badRequest(`${label} tidak valid.`);
  return n;
}
