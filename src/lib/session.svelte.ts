import type { UserProfile } from '../../shared/types';

const TOKEN_KEY = 'healio.token';

export const session = $state<{ token: string | null; user: UserProfile | null; ready: boolean }>({
  token: localStorage.getItem(TOKEN_KEY),
  user: null,
  ready: false,
});

export function setAuth(token: string, user: UserProfile): void {
  localStorage.setItem(TOKEN_KEY, token);
  session.token = token;
  session.user = user;
}

export function setUser(user: UserProfile): void {
  session.user = user;
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  session.token = null;
  session.user = null;
}

/** Web Healio khusus staf: admin dan pakar (dokter). Pasien memakai aplikasi Android. */
export function isStaff(user: UserProfile | null): boolean {
  return user?.peran === 'admin' || user?.peran === 'dokter';
}

export const PATIENT_ON_WEB_MESSAGE =
  'Akun pasien dipakai di aplikasi Android Healio. Web ini khusus admin dan pakar (dokter).';

/** Beranda sesuai peran setelah masuk. */
export function homeFor(user: UserProfile | null): string {
  if (user?.peran === 'admin') return '/admin';
  if (user?.peran === 'dokter') return '/kb';
  return '/';
}
