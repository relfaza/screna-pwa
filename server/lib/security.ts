/**
 * Konfigurasi keamanan produksi Screna (JWT secret, CORS allowlist, dan header HTTP aman).
 */

export const DEV_FALLBACK_JWT_SECRET = 'screna-dev-local-only-not-for-production-2026';

const FORBIDDEN_PROD_SECRETS = new Set([
  DEV_FALLBACK_JWT_SECRET,
  'screna-paim-pab-pitipiwpiw-uupdp-secret-2026',
  'healio-paim-pab-pitipiwpiw-uupdp-secret-2026',
  'change-me',
  'secret',
]);

export function isProductionEnv(): boolean {
  return (process.env.NODE_ENV ?? '').trim().toLowerCase() === 'production';
}

function configuredJwtSecret(): string {
  return (process.env.SCRENA_JWT_SECRET || process.env.HEALIO_JWT_SECRET || '').trim();
}

export function getJwtSecret(): string {
  const configured = configuredJwtSecret();
  if (configured.length > 0) return configured;
  if (isProductionEnv()) {
    throw new Error(
      'SCRENA_JWT_SECRET wajib diatur di lingkungan produksi (minimal 32 karakter acak).'
    );
  }
  return DEV_FALLBACK_JWT_SECRET;
}

export function assertProductionSecurityConfig(): { warnings: string[] } {
  const warnings: string[] = [];
  if (!isProductionEnv()) {
    if (!configuredJwtSecret()) {
      warnings.push(
        'SCRENA_JWT_SECRET belum diatur; memakai kunci pengembangan sementara (hanya untuk lokal).'
      );
    }
    return { warnings };
  }

  const secret = configuredJwtSecret();
  if (!secret) {
    throw new Error(
      'Konfigurasi produksi tidak aman: SCRENA_JWT_SECRET wajib diisi (minimal 32 karakter acak).'
    );
  }
  if (secret.length < 32) {
    throw new Error(
      'Konfigurasi produksi tidak aman: SCRENA_JWT_SECRET terlalu pendek (minimal 32 karakter).'
    );
  }
  const lowered = secret.toLowerCase();
  if (FORBIDDEN_PROD_SECRETS.has(lowered) || lowered.includes('change-me') || lowered.includes('pitipiwpiw')) {
    throw new Error(
      'Konfigurasi produksi tidak aman: SCRENA_JWT_SECRET masih memakai nilai bawaan/contoh.'
    );
  }

  const origins = (process.env.SCRENA_CORS_ORIGINS ?? '').trim();
  if (!origins) {
    warnings.push(
      'SCRENA_CORS_ORIGINS belum diisi; hanya permintaan same-origin (tanpa header Origin) yang diizinkan di produksi.'
    );
  }

  return { warnings };
}

function parseCorsAllowlist(): Set<string> {
  const raw = (process.env.SCRENA_CORS_ORIGINS ?? '').trim();
  const out = new Set<string>();
  if (!raw) return out;
  for (const part of raw.split(',')) {
    const clean = part.trim().replace(/\/+$/, '');
    if (clean) out.add(clean);
  }
  return out;
}

function isLocalDevOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    return (
      (u.protocol === 'http:' || u.protocol === 'https:') &&
      (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '10.0.2.2')
    );
  } catch {
    return false;
  }
}

export function resolveCorsOrigin(origin: string | null | undefined): string | null {
  if (!origin) return null;
  const clean = origin.trim().replace(/\/+$/, '');
  if (!clean) return null;

  const allowlist = parseCorsAllowlist();
  if (allowlist.has('*') && !isProductionEnv()) return clean;
  if (allowlist.has(clean)) return clean;
  if (!isProductionEnv() && isLocalDevOrigin(clean)) return clean;
  return null;
}

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "img-src 'self' data: blob:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "script-src 'self'",
  "connect-src 'self'",
].join('; ');

export function applySecurityHeaders(
  pathname: string,
  setHeaders: Record<string, string | number | undefined>
): void {
  setHeaders['x-content-type-options'] = 'nosniff';
  setHeaders['x-frame-options'] = 'DENY';
  setHeaders['referrer-policy'] = 'strict-origin-when-cross-origin';
  setHeaders['permissions-policy'] = 'camera=(), microphone=(), geolocation=(), payment=()';
  setHeaders['content-security-policy'] = CONTENT_SECURITY_POLICY;
  setHeaders['cross-origin-opener-policy'] = 'same-origin';
  setHeaders['cross-origin-resource-policy'] = 'same-site';

  if (isProductionEnv()) {
    setHeaders['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
  }

  if (
    pathname.startsWith('/api/') &&
    pathname !== '/api/health' &&
    !pathname.startsWith('/api/kb')
  ) {
    setHeaders['cache-control'] = 'no-store';
  }
}
