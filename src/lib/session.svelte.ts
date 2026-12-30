import type { UserProfile } from '../../shared/types';

const TOKEN_KEY = 'screna.token';
const LEGACY_TOKEN_KEY = 'healio.token';

function readInitialToken(): string | null {
  return localStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(LEGACY_TOKEN_KEY);
}

export const session = $state<{ token: string | null; user: UserProfile | null; ready: boolean }>({
  token: readInitialToken(),
  user: null,
  ready: false,
});

export function setAuth(token: string, user: UserProfile): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.removeItem(LEGACY_TOKEN_KEY);
  session.token = token;
  session.user = user;
}

export function setUser(user: UserProfile): void {
  session.user = user;
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(LEGACY_TOKEN_KEY);
  session.token = null;
  session.user = null;
}

/** Web Screna khusus staf: Admin dan Ahli Pakar (dokter). Pasien memakai aplikasi Android. */
export function isStaff(user: UserProfile | null): boolean {
  return user?.peran === 'admin' || user?.peran === 'dokter';
}

export const PATIENT_ON_WEB_MESSAGE =
  'Akun pasien digunakan di aplikasi Android Screna. Portal web ini khusus Admin dan Ahli Pakar.';

/** Beranda sesuai peran setelah masuk. */
export function homeFor(user: UserProfile | null): string {
  if (user?.peran === 'admin') return '/admin/dasbor';
  if (user?.peran === 'dokter') return '/pakar/dasbor';
  return '/';
}
