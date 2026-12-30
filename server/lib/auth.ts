import crypto from 'node:crypto';
import type { PgDatabase } from '../db/client';
import type { DoctorVerificationStatus, UserProfile, UserRole } from '../../shared/types';
import { getJwtSecret } from './security';

export function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainPassword), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plainPassword: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const [, salt, keyHex] = storedHash.split('$');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(plainPassword), salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export interface TokenPayload {
  userId: number;
  peran: UserRole;
  /** Versi token akun; token dengan versi lama ditolak setelah kata sandi diganti. */
  tv?: number;
  exp?: number;
}

/** HMAC untuk kode OTP & refresh token: yang tersimpan di database hanya hash-nya. */
export function secretHash(value: string): string {
  return crypto.createHmac('sha256', getJwtSecret()).update(value).digest('hex');
}

export function signAuthToken(payload: { userId: number; peran: UserRole; tv?: number }, expiresInHours = 24): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + expiresInHours * 3600;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyAuthToken(token: string | null | undefined): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function generateShareToken(): string {
  return 'SCR-' + crypto.randomBytes(18).toString('base64url').toUpperCase();
}

interface UserRow {
  id: number;
  nama: string;
  email: string;
  no_hp: string | null;
  peran: UserRole;
  tahun_lahir: number | null;
  kelompok_rentan_manual: boolean;
  pengingat_aktif: boolean;
  disclaimer_disetujui: boolean;
  disclaimer_waktu: Date | string | null;
  tanggal_lahir: Date | string | null;
  jenis_kelamin: string | null;
  riwayat_alergi: string | null;
  wajib_ganti_sandi: boolean;
  nomor_str: string | null;
  spesialisasi: string | null;
  instansi: string | null;
  status_verifikasi: DoctorVerificationStatus | null;
  aktif: boolean;
  token_versi?: number;
}

function mapUserRow(u: UserRow): UserProfile {
  return {
    id: u.id,
    nama: u.nama,
    email: u.email,
    noHp: u.no_hp,
    peran: u.peran,
    tahunLahir: u.tahun_lahir,
    kelompokRentanManual: Boolean(u.kelompok_rentan_manual),
    pengingatAktif: Boolean(u.pengingat_aktif),
    disclaimerDisetujui: Boolean(u.disclaimer_disetujui),
    disclaimerWaktu: u.disclaimer_waktu ? new Date(u.disclaimer_waktu).toISOString() : null,
    tanggalLahir: u.tanggal_lahir ? String(u.tanggal_lahir) : null,
    jenisKelamin: u.jenis_kelamin === 'L' || u.jenis_kelamin === 'P' ? u.jenis_kelamin : null,
    riwayatAlergi: u.riwayat_alergi ?? null,
    wajibGantiSandi: Boolean(u.wajib_ganti_sandi),
    nomorStr: u.nomor_str,
    spesialisasi: u.spesialisasi,
    instansi: u.instansi,
    statusVerifikasi: u.status_verifikasi,
    aktif: u.aktif !== false,
  };
}

export async function extractUserFromHeader(
  authHeader: string | null | undefined,
  db: PgDatabase
): Promise<UserProfile | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice(7).trim();
  const payload = verifyAuthToken(rawToken);
  if (!payload?.userId) return null;
  const { rows } = await db.query<UserRow>(
    `SELECT u.id, u.nama, u.email, u.no_hp, u.peran, u.tahun_lahir,
            u.kelompok_rentan_manual, u.pengingat_aktif, u.disclaimer_disetujui, u.disclaimer_waktu, u.aktif,
            to_char(u.tanggal_lahir, 'YYYY-MM-DD') AS tanggal_lahir, u.jenis_kelamin,
            u.riwayat_alergi, u.wajib_ganti_sandi, u.token_versi,
            pd.nomor_str, pd.spesialisasi, pd.instansi, pd.status_verifikasi
     FROM users u
     LEFT JOIN profil_dokter pd ON pd.user_id = u.id
     WHERE u.id = $1`,
    [payload.userId]
  );
  const u = rows[0];
  if (!u || Number(u.token_versi ?? 0) !== Number(payload.tv ?? 0)) return null;
  // Akun yang dinonaktifkan admin langsung kehilangan akses, termasuk token yang masih berlaku.
  return u.aktif !== false ? mapUserRow(u) : null;
}

export async function loadUserProfile(db: PgDatabase, userId: number): Promise<UserProfile | null> {
  const { rows } = await db.query<UserRow>(
    `SELECT u.id, u.nama, u.email, u.no_hp, u.peran, u.tahun_lahir,
            u.kelompok_rentan_manual, u.pengingat_aktif, u.disclaimer_disetujui, u.disclaimer_waktu, u.aktif,
            to_char(u.tanggal_lahir, 'YYYY-MM-DD') AS tanggal_lahir, u.jenis_kelamin,
            u.riwayat_alergi, u.wajib_ganti_sandi,
            pd.nomor_str, pd.spesialisasi, pd.instansi, pd.status_verifikasi
     FROM users u
     LEFT JOIN profil_dokter pd ON pd.user_id = u.id
     WHERE u.id = $1`,
    [userId]
  );

  const u = rows[0];
  if (!u) return null;
  return mapUserRow(u);
}

export async function writeAuditLog(
  db: PgDatabase,
  entry: {
    userId?: number | null;
    peran?: string | null;
    aksi: string;
    entitas: string;
    entitasId?: string | number | null;
    detail?: string;
    ip?: string;
  }
): Promise<void> {
  await db.query(
    `INSERT INTO log_audit (user_id, peran, aksi, entitas, entitas_id, detail, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      entry.userId ?? null,
      entry.peran ?? null,
      entry.aksi,
      entry.entitas,
      entry.entitasId !== undefined && entry.entitasId !== null ? String(entry.entitasId) : null,
      entry.detail ?? '',
      entry.ip ?? '127.0.0.1',
    ]
  );
}
