// Static server that behaves like GitHub Pages for the things that matter to the measurements:
// gzip for text types (cached in memory), Range requests for .pmtiles, Cache-Control: max-age=600, ETag.
// usage: node scripts/serve.mjs <dir> <port>
import { createServer } from 'node:http';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, extname, normalize } from 'node:path';
import { createHash } from 'node:crypto';
const [dir, port] = [process.argv[2], Number(process.argv[3])];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.pmtiles': 'application/octet-stream' };
const GZ = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest']);
const cache = new Map();
createServer((req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (path.endsWith('/')) path += 'index.html';
  const file = join(dir, path);
  if (!file.startsWith(dir) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, { 'Content-Type': 'text/html' }); return res.end('<h1>404</h1>'); }
  const ext = extname(file);
  let entry = cache.get(file);
  if (!entry) { const raw = readFileSync(file); entry = { raw, gz: GZ.has(ext) ? gzipSync(raw, { level: 6 }) : null, etag: `"${createHash('sha1').update(raw).digest('hex').slice(0, 16)}"` }; cache.set(file, entry); }
  const head = { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Cache-Control': 'max-age=600', ETag: entry.etag, 'Accept-Ranges': 'bytes', Vary: 'Accept-Encoding' };
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  if (range) { const start = Number(range[1]), end = Math.min(range[2] ? Number(range[2]) : entry.raw.length - 1, entry.raw.length - 1); res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${entry.raw.length}`, 'Content-Length': end - start + 1 }); return res.end(entry.raw.subarray(start, end + 1)); }
  if (req.headers['if-none-match'] === entry.etag) { res.writeHead(304, head); return res.end(); }
  if (entry.gz && /gzip/.test(req.headers['accept-encoding'] ?? '')) { res.writeHead(200, { ...head, 'Content-Encoding': 'gzip', 'Content-Length': entry.gz.length }); return res.end(entry.gz); }
  res.writeHead(200, { ...head, 'Content-Length': entry.raw.length }); res.end(entry.raw);
}).listen(port, '127.0.0.1', () => console.log(`serving ${dir} on ${port}`));
