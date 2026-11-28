// A local stand-in for Cloudflare Pages: serves the repository as it is,
// applies _headers (every matching rule, headers adding up, "!" unsets)
// and _redirects, serves dir/index.html for dir/, sends dir to dir/ with a
// 308, and answers 404 for anything missing. tests/hosting.test.mjs runs
// the pages through it under the real Content-Security-Policy.
//
//   node scripts/dev-server.mjs [port]
//
// `npx wrangler pages dev .` does the same with Cloudflare's own code, when
// wrangler is installed (docs/hosting.md).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, parseHeaders, headersFor, parseRedirects, redirectFor } from './headers.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
};
// Pages parses these and never serves them.
const HIDDEN = new Set(['/_headers', '/_redirects']);

export function createServer(root = ROOT) {
  const read = (name) => { const f = path.join(root, name); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; };
  // Read once at start, like Pages reads them once per deploy.
  const headerRules = parseHeaders(read('_headers'));
  const redirectRules = parseRedirects(read('_redirects'));

  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://local');
    const p = decodeURIComponent(url.pathname);
    const send = (status, body, type, extra = []) => {
      for (const [n, v] of [...headersFor(headerRules, p), ...extra]) {
        const prev = res.getHeader(n);
        res.setHeader(n, prev === undefined ? v : [].concat(prev, v));
      }
      if (type) res.setHeader('Content-Type', type);
      res.setHeader('Content-Length', Buffer.byteLength(body));
      res.writeHead(status);
      res.end(req.method === 'HEAD' ? undefined : body);
    };

    const r = redirectFor(redirectRules, p);
    if (r) return send(r.status, '', null, [['Location', r.to + url.search]]);

    const file = path.join(root, p);
    if (!file.startsWith(root) || HIDDEN.has(p) || p.split('/').some((s) => s.startsWith('.'))) return notFound();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!p.endsWith('/')) return send(308, '', null, [['Location', p + '/' + url.search]]);
      const index = path.join(file, 'index.html');
      if (fs.existsSync(index)) return send(200, fs.readFileSync(index), TYPES['.html']);
      return notFound();
    }
    if (fs.existsSync(file)) return send(200, fs.readFileSync(file), TYPES[path.extname(file)] || 'application/octet-stream');
    return notFound();

    function notFound() { send(404, 'Not found', 'text/plain; charset=utf-8'); }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] || 8788);
  createServer().listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
}
