// Serves the built page at /liquid-glass/, like soheab.com does: `node scripts/serve.mjs [port] [folder]`.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const [port = '4180', folder = 'dist'] = process.argv.slice(2);
// The same as in the Caddy file.
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.gif': 'image/gif' };
createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (path === '/' || path === '/liquid-glass') return response.writeHead(308, { location: '/liquid-glass/' }).end();
  let file = join(folder, normalize(path.replace(/^\/liquid-glass/, '')));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!path.startsWith('/liquid-glass/') || !existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'content-security-policy': POLICY });
  createReadStream(file).pipe(response);
}).listen(Number(port), '127.0.0.1');
