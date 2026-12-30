import http from 'node:http';

const MAX_BODY_BYTES = 2 * 1024 * 1024;

/**
 * Jembatan minimal Node.js http -> Fetch API, agar aplikasi Elysia (app.handle)
 * tetap bisa dijalankan dengan Node/tsx ketika Bun belum terpasang.
 */
export function serveWithNode(
  handle: (req: Request) => Promise<Response> | Response,
  port: number
): http.Server {
  const server = http.createServer(async (req, res) => {
    try {
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
        else if (v !== undefined) headers.set(k, v);
      }
      if (req.socket.remoteAddress && !headers.has('x-real-ip')) {
        headers.set('x-real-ip', req.socket.remoteAddress);
      }
      const method = req.method ?? 'GET';
      let body: Uint8Array<ArrayBuffer> | undefined;
      if (method !== 'GET' && method !== 'HEAD') {
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        let tooLarge = false;
        for await (const c of req) {
          const chunk = c as Buffer;
          totalBytes += chunk.length;
          if (totalBytes > MAX_BODY_BYTES) {
            tooLarge = true;
            req.destroy();
            break;
          }
          chunks.push(chunk);
        }
        if (tooLarge) {
          res.statusCode = 413;
          res.setHeader('content-type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Ukuran permintaan melebihi batas maksimum server.' }));
          return;
        }
        const buf = Buffer.concat(chunks);
        body = new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
      }
      const url = `http://${req.headers.host ?? `localhost:${port}`}${req.url ?? '/'}`;
      const response = await handle(new Request(url, { method, headers, body }));
      res.statusCode = response.status;
      response.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (err) {
      console.error('[Screna API] Galat jembatan Node:', err);
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: 'Terjadi kesalahan pada server.' }));
    }
  });
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `[Screna API] Port ${port} sudah dipakai proses lain. Hentikan server lama atau gunakan variabel PORT berbeda.`
      );
      process.exit(1);
    }
    console.error('[Screna API] Galat server HTTP:', err);
    process.exit(1);
  });
  server.listen(port, '0.0.0.0');
  return server;
}
