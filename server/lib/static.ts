import fs from 'node:fs';
import path from 'node:path';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const STATIC_CACHE_EXTS = new Set(['.png', '.svg', '.jpg', '.jpeg', '.ico', '.webp', '.woff2']);

const DEV_HINT = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Screna API</title></head>
<body style="font-family:system-ui;padding:2rem;max-width:40rem">
<h1>Screna API berjalan</h1>
<p>Antarmuka web belum di-build. Untuk pengembangan jalankan <code>npm run dev:web</code> lalu buka
<a href="http://localhost:5173">http://localhost:5173</a>, atau jalankan <code>npm run build</code> agar UI disajikan dari server ini.</p>
<p>Cek kesehatan: <a href="/api/health">/api/health</a></p></body></html>`;

/** Menyajikan SPA hasil build Vite secara aman (tanpa path traversal), fallback ke index.html. */
export function serveStatic(
  distDir: string | undefined,
  pathname: string,
  ifNoneMatch?: string | null
): Response {
  const indexFile = distDir ? path.join(distDir, 'index.html') : '';
  if (!distDir || !fs.existsSync(indexFile)) {
    return new Response(DEV_HINT, { headers: { 'content-type': MIME['.html'] } });
  }
  const root = path.resolve(distDir);
  let rel: string;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    return new Response('Bad Request', { status: 400 });
  }
  const target = path.resolve(root, '.' + path.posix.normalize('/' + rel));
  const inside = target === root || target.startsWith(root + path.sep);
  const file = inside && fs.existsSync(target) && fs.statSync(target).isFile() ? target : indexFile;
  const stat = fs.statSync(file);
  const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const ext = path.extname(file).toLowerCase();
  const immutable = file.includes(`${path.sep}assets${path.sep}`);
  const cacheControl = immutable
    ? 'public, max-age=31536000, immutable'
    : STATIC_CACHE_EXTS.has(ext)
      ? 'public, max-age=86400'
      : 'no-cache';

  if (ifNoneMatch && ifNoneMatch === etag) {
    return new Response(null, {
      status: 304,
      headers: {
        etag,
        'cache-control': cacheControl,
      },
    });
  }

  return new Response(fs.readFileSync(file), {
    headers: {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      'cache-control': cacheControl,
      etag,
    },
  });
}
