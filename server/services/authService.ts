import crypto from 'node:crypto';
import type { PgDatabase } from '../db/client';
import type { OtpChallenge } from '../../shared/api';
import type { UserRole } from '../../shared/types';
import { secretHash, signAuthToken } from '../lib/auth';
import { HttpError } from '../lib/http';

/*
 * Alur masuk/daftar pasien Android: identitas email/nomor HP, pembatasan percobaan masuk,
 * token akses + refresh token berotasi, dan kode OTP (pendaftaran & atur ulang kata sandi).
 */

export const ACCESS_TOKEN_MINUTES = 30;
export const REFRESH_TOKEN_DAYS = 30;
export const MAX_LOGIN_FAILURES = 5;
export const LOGIN_WINDOW_MINUTES = 15;
export const LOCKOUT_MINUTES = 15;
export const OTP_MINUTES = 10;
export const OTP_RESEND_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;

/** Kode OTP ikut dikirim di respons hanya selama pengembangan (belum ada layanan email/SMS). */
export function otpDevMode(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.SCRENA_OTP_DEV !== '0' &&
    process.env.HEALIO_OTP_DEV !== '0'
  );
}

// ---------------------------------------------------------------- identitas

export type Identity = { kind: 'email'; value: string; key: string } | { kind: 'hp'; value: string; key: string };

/** Nomor HP Indonesia dinormalkan ke awalan 0 (mis. +62 813… → 0813…). */
export function normalizePhone(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('62')) d = '0' + d.slice(2);
  else if (d.startsWith('8')) d = '0' + d;
  return d;
}

export function normalizeIdentity(raw: string): Identity {
  const v = raw.trim();
  if (v.includes('@')) {
    const email = v.toLowerCase();
    return { kind: 'email', value: email, key: `email:${email}` };
  }
  const hp = normalizePhone(v);
  return { kind: 'hp', value: hp, key: `hp:${hp}` };
}

/** SQL yang menormalkan kolom no_hp sama seperti [normalizePhone]. */
const PHONE_SQL = `CASE
    WHEN regexp_replace(no_hp, '\\D', '', 'g') LIKE '62%' THEN '0' || substr(regexp_replace(no_hp, '\\D', '', 'g'), 3)
    WHEN regexp_replace(no_hp, '\\D', '', 'g') LIKE '8%' THEN '0' || regexp_replace(no_hp, '\\D', '', 'g')
    ELSE regexp_replace(no_hp, '\\D', '', 'g') END`;

export interface CredentialRow {
  id: number;
  password_hash: string;
  peran: UserRole;
  token_versi: number;
}

export async function findUserByIdentity(db: PgDatabase, identity: Identity): Promise<CredentialRow | null> {
  const where = identity.kind === 'email' ? 'email = $1' : `no_hp IS NOT NULL AND ${PHONE_SQL} = $1`;
  const { rows } = await db.query<CredentialRow>(
    `SELECT id, password_hash, peran, token_versi FROM users WHERE ${where} ORDER BY id LIMIT 1`,
    [identity.value]
  );
  return rows[0] ?? null;
}

export async function phoneTaken(
  db: PgDatabase,
  phone: string,
  excludeUserId?: number
): Promise<boolean> {
  const normalized = normalizePhone(phone);
  if (excludeUserId !== undefined) {
    const { rows } = await db.query(
      `SELECT 1 FROM users WHERE no_hp IS NOT NULL AND ${PHONE_SQL} = $1 AND id <> $2`,
      [normalized, excludeUserId]
    );
    return rows.length > 0;
  }
  const { rows } = await db.query(`SELECT 1 FROM users WHERE no_hp IS NOT NULL AND ${PHONE_SQL} = $1`, [normalized]);
  return rows.length > 0;
}

export function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  if (!domain) return email;
  return `${name.slice(0, 1)}${'*'.repeat(Math.max(2, name.length - 1))}@${domain}`;
}

// ---------------------------------------------------------------- pembatasan percobaan masuk

function lockMessage(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Terlalu banyak percobaan masuk yang gagal. Demi keamanan, coba lagi dalam ${minutes} menit.`;
}

export function lockedError(seconds: number): HttpError {
  return new HttpError(429, lockMessage(seconds), { retryAfterSeconds: seconds });
}

/** Sisa detik penguncian untuk identitas ini (0 bila tidak terkunci). */
export async function lockRemaining(db: PgDatabase, key: string): Promise<number> {
  const { rows } = await db.query<{ sisa: number | null }>(
    `SELECT CEIL(EXTRACT(EPOCH FROM (terkunci_sampai - NOW())))::int AS sisa
     FROM percobaan_login WHERE kunci = $1 AND terkunci_sampai > NOW()`,
    [key]
  );
  return rows[0]?.sisa ?? 0;
}

/** Mencatat satu kegagalan; mengembalikan lama penguncian (detik) bila batas tercapai. */
export async function recordLoginFailure(db: PgDatabase, key: string): Promise<number> {
  const { rows } = await db.query<{ gagal: number }>(
    `INSERT INTO percobaan_login (kunci, gagal, jendela_mulai) VALUES ($1, 1, NOW())
     ON CONFLICT (kunci) DO UPDATE SET
       gagal = CASE WHEN percobaan_login.jendela_mulai < NOW() - make_interval(mins => $2)
                      OR percobaan_login.terkunci_sampai IS NOT NULL
                    THEN 1 ELSE percobaan_login.gagal + 1 END,
       jendela_mulai = CASE WHEN percobaan_login.jendela_mulai < NOW() - make_interval(mins => $2)
                              OR percobaan_login.terkunci_sampai IS NOT NULL
                            THEN NOW() ELSE percobaan_login.jendela_mulai END,
       terkunci_sampai = NULL
     RETURNING gagal`,
    [key, LOGIN_WINDOW_MINUTES]
  );
  if ((rows[0]?.gagal ?? 0) >= MAX_LOGIN_FAILURES) {
    await db.query(
      `UPDATE percobaan_login SET terkunci_sampai = NOW() + make_interval(mins => $2) WHERE kunci = $1`,
      [key, LOCKOUT_MINUTES]
    );
    return LOCKOUT_MINUTES * 60;
  }
  return 0;
}

export async function resetLoginFailures(db: PgDatabase, key: string): Promise<void> {
  await db.query('DELETE FROM percobaan_login WHERE kunci = $1', [key]);
}

// ---------------------------------------------------------------- token akses + refresh token

export interface MobileTokens {
  token: string;
  refreshToken: string;
  accessExpiresIn: number;
}

function newRefreshToken(): string {
  return 'hrt_' + crypto.randomBytes(32).toString('base64url');
}

/** Menerbitkan pasangan token untuk aplikasi Android dan menyimpan hash refresh token. */
export async function issueMobileTokens(
  db: PgDatabase,
  user: { id: number; peran: UserRole; tokenVersi: number }
): Promise<MobileTokens> {
  const refreshToken = newRefreshToken();
  await db.query(
    `INSERT INTO sesi_refresh (user_id, token_hash, aplikasi, kedaluwarsa)
     VALUES ($1, $2, 'android', NOW() + make_interval(days => $3))`,
    [user.id, secretHash(refreshToken), REFRESH_TOKEN_DAYS]
  );
  return {
    token: signAuthToken({ userId: user.id, peran: user.peran, tv: user.tokenVersi }, ACCESS_TOKEN_MINUTES / 60),
    refreshToken,
    accessExpiresIn: ACCESS_TOKEN_MINUTES * 60,
  };
}

interface RefreshRow {
  id: number;
  user_id: number;
  kedaluwarsa: Date;
  dicabut_pada: Date | null;
  diganti_oleh: number | null;
}

export const SESSION_ENDED = 'Sesi Anda berakhir. Silakan masuk kembali.';

/**
 * Rotasi refresh token: token lama dicabut dan diganti yang baru. Bila token yang sudah diganti dipakai lagi
 * (indikasi pencurian), semua sesi akun itu dicabut.
 */
export async function rotateRefreshToken(
  db: PgDatabase,
  refreshToken: string
): Promise<{ userId: number; tokens: MobileTokens } | { reuseDetectedFor: number } | null> {
  const { rows } = await db.query<RefreshRow>(
    'SELECT id, user_id, kedaluwarsa, dicabut_pada, diganti_oleh FROM sesi_refresh WHERE token_hash = $1',
    [secretHash(refreshToken)]
  );
  const row = rows[0];
  if (!row) return null;
  if (row.dicabut_pada) {
    if (row.diganti_oleh) {
      await revokeAllSessions(db, row.user_id);
      return { reuseDetectedFor: row.user_id };
    }
    return null;
  }
  if (new Date(row.kedaluwarsa).getTime() <= Date.now()) return null;

  const user = await db.query<{ id: number; peran: UserRole; token_versi: number; aktif: boolean }>(
    'SELECT id, peran, token_versi, aktif FROM users WHERE id = $1',
    [row.user_id]
  );
  const u = user.rows[0];
  if (!u || u.aktif === false || u.peran !== 'pasien') {
    await db.query('UPDATE sesi_refresh SET dicabut_pada = NOW() WHERE id = $1', [row.id]);
    return null;
  }
  return db.transaction(async (tx) => {
    const tokens = await issueMobileTokens(tx, { id: u.id, peran: u.peran, tokenVersi: Number(u.token_versi ?? 0) });
    const created = await tx.query<{ id: number }>('SELECT id FROM sesi_refresh WHERE token_hash = $1', [
      secretHash(tokens.refreshToken),
    ]);
    await tx.query('UPDATE sesi_refresh SET dicabut_pada = NOW(), diganti_oleh = $2 WHERE id = $1', [
      row.id,
      created.rows[0].id,
    ]);
    return { userId: u.id, tokens };
  });
}

export async function revokeRefreshToken(db: PgDatabase, refreshToken: string): Promise<number | null> {
  const { rows } = await db.query<{ user_id: number }>(
    `UPDATE sesi_refresh SET dicabut_pada = COALESCE(dicabut_pada, NOW()) WHERE token_hash = $1 RETURNING user_id`,
    [secretHash(refreshToken)]
  );
  return rows[0]?.user_id ?? null;
}

/** Mencabut semua refresh token dan membuat semua token akses lama tidak berlaku. */
export async function revokeAllSessions(db: PgDatabase, userId: number): Promise<void> {
  await db.query('UPDATE sesi_refresh SET dicabut_pada = NOW() WHERE user_id = $1 AND dicabut_pada IS NULL', [userId]);
  await db.query('UPDATE users SET token_versi = token_versi + 1 WHERE id = $1', [userId]);
}

// ---------------------------------------------------------------- OTP

export type OtpPurpose = 'DAFTAR' | 'RESET_SANDI';

export interface OtpRow {
  id: number;
  ref: string;
  tujuan: OtpPurpose;
  identitas: string;
  user_id: number | null;
  data: Record<string, unknown> | null;
  kode_hash: string;
  kedaluwarsa: Date;
  percobaan: number;
  dikirim_pada: Date;
  dipakai_pada: Date | null;
}

function newOtpCode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

const otpHash = (ref: string, kode: string) => secretHash(`otp:${ref}:${kode}`);

/** "Mengirim" OTP. Belum ada layanan email/SMS: pada mode pengembangan kode dicatat di log server. */
function deliverOtp(purpose: OtpPurpose, to: string, kode: string): void {
  if (
    otpDevMode() &&
    process.env.SCRENA_OTP_LOG !== '0' &&
    process.env.HEALIO_OTP_LOG !== '0'
  ) {
    console.info(`[OTP ${purpose}] ${to}: ${kode} (berlaku ${OTP_MINUTES} menit)`);
  }
}

function challenge(row: { ref: string; kedaluwarsa: Date }, sentTo: string, kode: string): OtpChallenge {
  return {
    ref: row.ref,
    dikirimKe: sentTo.includes('@') ? maskEmail(sentTo) : sentTo.replace(/\d(?=\d{3})/g, '*'),
    kedaluwarsa: new Date(row.kedaluwarsa).toISOString(),
    kirimUlangDetik: OTP_RESEND_SECONDS,
    ...(otpDevMode() ? { kodeUji: kode } : {}),
  };
}

export async function createOtp(
  db: PgDatabase,
  input: { purpose: OtpPurpose; identitas: string; userId: number | null; data?: Record<string, unknown>; sendTo: string }
): Promise<OtpChallenge> {
  const ref = crypto.randomBytes(18).toString('base64url');
  const kode = newOtpCode();
  // Kode lama untuk identitas & tujuan yang sama tidak berlaku lagi.
  await db.query(
    `UPDATE kode_otp SET dipakai_pada = NOW() WHERE tujuan = $1 AND identitas = $2 AND dipakai_pada IS NULL`,
    [input.purpose, input.identitas]
  );
  const { rows } = await db.query<{ ref: string; kedaluwarsa: Date }>(
    `INSERT INTO kode_otp (ref, tujuan, identitas, user_id, data, kode_hash, kedaluwarsa)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, NOW() + make_interval(mins => $7))
     RETURNING ref, kedaluwarsa`,
    [ref, input.purpose, input.identitas, input.userId, input.data ? JSON.stringify(input.data) : null, otpHash(ref, kode), OTP_MINUTES]
  );
  deliverOtp(input.purpose, input.sendTo, kode);
  return challenge(rows[0], input.sendTo, kode);
}

/** Sisa detik jeda kirim ulang untuk identitas & tujuan ini. */
export async function resendWait(db: PgDatabase, purpose: OtpPurpose, identitas: string): Promise<number> {
  const { rows } = await db.query<{ sisa: number }>(
    `SELECT CEIL($3 - EXTRACT(EPOCH FROM (NOW() - MAX(dikirim_pada))))::int AS sisa
     FROM kode_otp WHERE tujuan = $1 AND identitas = $2`,
    [purpose, identitas, OTP_RESEND_SECONDS]
  );
  return Math.max(0, rows[0]?.sisa ?? 0);
}

export function resendError(seconds: number): HttpError {
  return new HttpError(429, `Tunggu ${seconds} detik sebelum meminta kode baru.`, { retryAfterSeconds: seconds });
}

export async function findOtp(db: PgDatabase, ref: string, purpose: OtpPurpose): Promise<OtpRow> {
  const { rows } = await db.query<OtpRow>('SELECT * FROM kode_otp WHERE ref = $1 AND tujuan = $2', [ref, purpose]);
  const row = rows[0];
  if (!row || row.dipakai_pada) {
    throw new HttpError(410, 'Kode verifikasi tidak berlaku lagi. Minta kode baru.');
  }
  return row;
}

/** Kirim ulang: kode baru untuk permintaan yang sama, dengan jeda [OTP_RESEND_SECONDS]. */
export async function resendOtp(db: PgDatabase, ref: string): Promise<OtpChallenge> {
  const { rows } = await db.query<OtpRow>('SELECT * FROM kode_otp WHERE ref = $1', [ref]);
  const row = rows[0];
  if (!row || row.dipakai_pada) throw new HttpError(410, 'Permintaan kode tidak ditemukan. Ulangi dari awal.');
  const wait = await resendWait(db, row.tujuan, row.identitas);
  if (wait > 0) throw resendError(wait);
  const kode = newOtpCode();
  const updated = await db.query<{ ref: string; kedaluwarsa: Date }>(
    `UPDATE kode_otp SET kode_hash = $2, kedaluwarsa = NOW() + make_interval(mins => $3), percobaan = 0, dikirim_pada = NOW()
     WHERE id = $1 RETURNING ref, kedaluwarsa`,
    [row.id, otpHash(row.ref, kode), OTP_MINUTES]
  );
  const sendTo = typeof row.data?.email === 'string' ? (row.data.email as string) : row.identitas;
  deliverOtp(row.tujuan, sendTo, kode);
  return challenge(updated.rows[0], sendTo, kode);
}

/** Memeriksa kode; salah → hitung percobaan, kedaluwarsa → 410, terlalu sering salah → wajib kirim ulang. */
export async function checkOtp(db: PgDatabase, row: OtpRow, kode: string): Promise<void> {
  if (new Date(row.kedaluwarsa).getTime() <= Date.now()) {
    throw new HttpError(410, 'Kode verifikasi sudah kedaluwarsa. Kirim ulang kode.');
  }
  if (row.percobaan >= OTP_MAX_ATTEMPTS) {
    throw new HttpError(429, 'Terlalu banyak kode salah. Kirim ulang kode untuk mencoba lagi.');
  }
  const given = otpHash(row.ref, kode.trim());
  // Permintaan atur ulang untuk identitas tak terdaftar (user_id null) dibuat agar respons tidak membocorkan
  // keberadaan akun; kodenya tidak pernah dianggap benar.
  const ok =
    /^\d{6}$/.test(kode.trim()) &&
    crypto.timingSafeEqual(Buffer.from(given), Buffer.from(row.kode_hash)) &&
    !(row.tujuan === 'RESET_SANDI' && row.user_id === null);
  if (!ok) {
    await db.query('UPDATE kode_otp SET percobaan = percobaan + 1 WHERE id = $1', [row.id]);
    const left = OTP_MAX_ATTEMPTS - row.percobaan - 1;
    throw new HttpError(
      400,
      left > 0 ? `Kode verifikasi salah. Sisa ${left} percobaan.` : 'Kode verifikasi salah. Kirim ulang kode untuk mencoba lagi.'
    );
  }
  await db.query('UPDATE kode_otp SET dipakai_pada = NOW() WHERE id = $1', [row.id]);
}
