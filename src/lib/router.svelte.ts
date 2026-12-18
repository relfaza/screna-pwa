/** Router hash sederhana (#/riwayat/12) — tanpa dependensi, cocok untuk SPA yang disajikan Elysia. */

function readPath(): string {
  const raw = location.hash.replace(/^#/, '');
  return (raw || '/').split('?')[0] || '/';
}

export const router = $state({ path: readPath() });

window.addEventListener('hashchange', () => {
  router.path = readPath();
  window.scrollTo({ top: 0 });
});

export function go(path: string): void {
  if (readPath() === path) return;
  location.hash = path;
}

/** Mencocokkan pola seperti `/riwayat/:id` → { id: '12' }. */
export function matchRoute(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean);
  const s = path.split('/').filter(Boolean);
  if (p.length !== s.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i += 1) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return params;
}
