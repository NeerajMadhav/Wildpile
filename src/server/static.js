/**
 * Serves the exported screens (`.next-export/`) without Next.js installed.
 * Security: only files listed at start-up can be served, so no path can escape the folder.
 */
import { createReadStream, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { createGzip } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};
const COMPRESS = new Set(['.html', '.js', '.css', '.svg', '.json', '.txt', '.webmanifest']);

function listFiles(dir, base = '') {
  return readdirSync(path.join(dir, base), { withFileTypes: true }).flatMap((entry) => {
    const relative = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return listFiles(dir, relative);
    return entry.isFile() && TYPES[path.extname(entry.name)] ? [relative] : [];
  });
}

/** Next.js saves `__next.room/__PAGE__.txt` but phones ask for `__next.room.__PAGE__.txt`. */
const requestedName = (name) => name.replace(/__next\..+$/, (part) => part.replaceAll('/', '.'));

export function createStaticHandler(dir) {
  const files = new Map(listFiles(dir).map((name) => [`/${requestedName(name)}`, path.join(dir, name)]));

  return function serve(req, res) {
    let pathname;
    try {
      pathname = decodeURIComponent(req.url.split('?')[0]);
    } catch {
      pathname = null;
    }
    const clean = pathname === '/' ? '/index' : pathname?.replace(/\/$/, '');
    const key = [pathname, `${clean}.html`].find((name) => files.has(name));
    const file = files.get(key) ?? files.get('/404.html');
    const isMissing = !files.has(key);

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    if (!file) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
      return;
    }

    const type = path.extname(file);
    const canZip = COMPRESS.has(type) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const headers = {
      'Content-Type': TYPES[type],
      // Next.js puts a content hash in these names, so phones may keep them forever.
      'Cache-Control': key?.startsWith('/_next/static/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
      Vary: 'Accept-Encoding',
    };
    if (canZip) headers['Content-Encoding'] = 'gzip';
    else headers['Content-Length'] = statSync(file).size;

    res.writeHead(isMissing ? 404 : 200, headers);
    if (req.method === 'HEAD') return void res.end();
    const stream = createReadStream(file).on('error', () => res.destroy());
    if (canZip) stream.pipe(createGzip()).pipe(res);
    else stream.pipe(res);
  };
}
