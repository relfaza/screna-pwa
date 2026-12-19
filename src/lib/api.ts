import type { UserProfile } from '../../shared/types';
import { clearAuth, isStaff, session, setUser } from './session.svelte';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (session.token) headers.authorization = `Bearer ${session.token}`;

  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError(0, 'Tidak dapat terhubung ke server Healio. Periksa koneksi atau pastikan API berjalan.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && session.token) clearAuth();
    throw new ApiError(res.status, (data && data.error) || `Permintaan gagal (${res.status}).`);
  }
  return data as T;
}

export const api = {
  get: <T>(url: string) => request<T>('GET', url),
  post: <T>(url: string, body?: unknown) => request<T>('POST', url, body ?? {}),
  put: <T>(url: string, body: unknown) => request<T>('PUT', url, body),
  patch: <T>(url: string, body: unknown) => request<T>('PATCH', url, body),
  del: <T>(url: string) => request<T>('DELETE', url),
};

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Terjadi kesalahan tak terduga.';
}

/** Memulihkan sesi dari token tersimpan. */
export async function bootstrapSession(): Promise<void> {
  if (session.token) {
    try {
      const me = await api.get<UserProfile>('/api/auth/me');
      // Token pasien (mis. sisa sesi lama) tidak dipakai di web staf.
      if (isStaff(me)) setUser(me);
      else clearAuth();
    } catch {
      clearAuth();
    }
  }
  session.ready = true;
}
