import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../../dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

const args = process.argv.slice(2);
const portIdx = args.indexOf('--port');
const baseIdx = args.indexOf('--base');
const PORT = Number(process.env.PORT || (portIdx !== -1 ? args[portIdx + 1] : 4173));
const rawBase = process.env.SERVE_BASE || (baseIdx !== -1 ? args[baseIdx + 1] : '/');
const BASE_PREFIX = rawBase === '/' ? '' : '/' + rawBase.replace(/^\/|\/$/g, '');

function resolveFile(reqPathname) {
  let rel = decodeURIComponent(reqPathname);
  if (BASE_PREFIX) {
    if (rel === BASE_PREFIX) {
      rel = '/';
    } else if (rel.startsWith(BASE_PREFIX + '/')) {
      rel = rel.slice(BASE_PREFIX.length);
    } else {
      return null;
    }
  }
  const clean = path.posix.normalize(rel).replace(/^\/+/, '');
  let full = path.join(DIST_DIR, clean);
  if (!full.startsWith(DIST_DIR)) return null;
  if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
    full = path.join(full, 'index.html');
  }
  if (fs.existsSync(full) && fs.statSync(full).isFile()) {
    return full;
  }
  return null;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const filePath = resolveFile(url.pathname);
  if (!filePath) {
    const notFound = path.join(DIST_DIR, '404.html');
    if (fs.existsSync(notFound)) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      fs.createReadStream(notFound).pipe(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
    }
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache'
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  const mount = BASE_PREFIX ? `${BASE_PREFIX}/` : '/';
  console.log(`[TOKAMAK // SERVE] Listening on http://127.0.0.1:${PORT}${mount} -> ${DIST_DIR}`);
});
