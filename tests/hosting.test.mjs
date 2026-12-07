// The Cloudflare Pages config (hq#1624): _headers is generated from the
// pages and stays in step with them, the policy is strict, the local
// Pages stand-in applies it the way Pages does, and both pages run under
// it in Chromium without one policy violation.
// Run with: node --test tests/
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  ROOT, buildHeaders, cspFor, htmlFiles, inlineScripts, inlineStyles, styleAttributes, inlineHandlers, sha256,
  parseHeaders, headersFor, parseRedirects, redirectFor,
} from '../scripts/headers.mjs';
import { createServer } from '../scripts/dev-server.mjs';

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const directives = (csp) => Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));

test('_headers is current with the pages (run node scripts/headers.mjs)', () => {
  assert.ok(fs.existsSync(path.join(ROOT, '_headers')), '_headers is missing');
  assert.equal(read('_headers'), buildHeaders());
});

test('every inline script and style in every page is in the policy, and nothing stale is', () => {
  const csp = directives(cspFor());
  const pages = htmlFiles();
  assert.deepEqual(pages.map((p) => path.relative(ROOT, p)), ['index.html', 'tool/index.html']);
  const scripts = new Set(), styles = new Set();
  for (const p of pages) {
    const html = fs.readFileSync(p, 'utf8');
    for (const s of inlineScripts(html)) scripts.add(sha256(s));
    for (const s of [...inlineStyles(html), ...styleAttributes(html)]) styles.add(sha256(s));
    assert.deepEqual(inlineHandlers(html), [], `${path.relative(ROOT, p)} has an inline event handler`);
  }
  // One inline script per page since hq#1623 moved the tool's own script to tool/planner.js.
  assert.ok(scripts.size >= 2, 'expected the inline scripts of both pages');
  assert.deepEqual(new Set(csp['script-src'].filter((v) => v.startsWith("'sha256-"))), scripts);
  assert.deepEqual(new Set(csp['style-src'].filter((v) => v.startsWith("'sha256-"))), styles);
});

test('the policy is strict: no unsafe-inline, no eval, no wildcard, one outside origin', () => {
  const csp = cspFor();
  assert.doesNotMatch(csp, /'unsafe-inline'|'unsafe-eval'|\*/);
  const d = directives(csp);
  assert.deepEqual(d['default-src'], ["'none'"]);
  assert.deepEqual(d['connect-src'], ["'self'", 'https://join.micksfairdinkumai.com']);
  assert.deepEqual(d['frame-ancestors'], ["'none'"]);
  assert.deepEqual(d['object-src'], ["'none'"]);
  assert.deepEqual(d['base-uri'], ["'none'"]);
  assert.deepEqual(d['font-src'], ["'self'"]);
});

test('a JSON-LD block needs no hash, a module or src script is not inline', () => {
  const html = '<script type="application/ld+json">{"a":1}</script><script type="module" src="x.js"></script><script type="module">go()</script><script>run()</script>';
  assert.deepEqual(inlineScripts(html), ['go()', 'run()']);
  assert.deepEqual(styleAttributes('<h3 style="margin-top:18px">x</h3>'), ['margin-top:18px']);
  assert.equal(inlineHandlers('<button onclick="x()">').length, 1);
  assert.equal(inlineHandlers('<p>c.onclick=()=>{}</p>').length, 0);
});

test('headers add up across rules the way Pages does, and ! removes one', () => {
  const rules = parseHeaders('/*\n  A: 1\n  B: 2\n/x/*\n  ! A\n  A: 3\n  C: 4\n');
  assert.deepEqual(headersFor(rules, '/'), [['A', '1'], ['B', '2']]);
  assert.deepEqual(headersFor(rules, '/x/y'), [['B', '2'], ['A', '3'], ['C', '4']]);
  const live = parseHeaders(read('_headers'));
  for (const p of ['/', '/tool/', '/assets/fonts/young-serif-latin-400-normal.woff2']) {
    const csp = headersFor(live, p).filter(([n]) => n.toLowerCase() === 'content-security-policy');
    assert.equal(csp.length, 1, `${p} must get exactly one policy`);
  }
});

test('old github.io project paths redirect to the root', () => {
  const rules = parseRedirects(read('_redirects'));
  assert.deepEqual(redirectFor(rules, '/ai-travel-planner'), { to: '/', status: 301 });
  assert.deepEqual(redirectFor(rules, '/ai-travel-planner/'), { to: '/', status: 301 });
  assert.deepEqual(redirectFor(rules, '/ai-travel-planner/tool/'), { to: '/tool/', status: 301 });
  assert.equal(redirectFor(rules, '/tool/'), null);
});

test('docs/hosting.md names the steps and the commands', () => {
  const doc = read('docs/hosting.md');
  for (const s of ['wrangler pages dev', 'node scripts/headers.mjs', 'node scripts/dev-server.mjs', 'DNS']) assert.ok(doc.includes(s), s);
  assert.doesNotMatch(doc, /—/, 'no em dashes');
});

// ---- Over HTTP, through the local Pages stand-in ----

let server, base;
const listen = (srv) => new Promise((r) => srv.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${srv.address().port}`)));
before(async () => { server = createServer(); base = await listen(server); });
after(() => server && server.close());

test('the stand-in serves pages with the headers, redirects, and hides the config', async () => {
  const res = await fetch(`${base}/tool/`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-security-policy'), cspFor());
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  const font = await fetch(`${base}/assets/fonts/young-serif-latin-400-normal.woff2`);
  assert.equal(font.headers.get('cache-control'), 'public, max-age=2592000');
  const dir = await fetch(`${base}/tool`, { redirect: 'manual' });
  assert.equal(dir.status, 308);
  assert.equal(dir.headers.get('location'), '/tool/');
  const old = await fetch(`${base}/ai-travel-planner/tool/`, { redirect: 'manual' });
  assert.equal(old.status, 301);
  assert.equal(old.headers.get('location'), '/tool/');
  assert.equal((await fetch(`${base}/_headers`)).status, 404);
  assert.equal((await fetch(`${base}/_redirects`)).status, 404);
  assert.equal((await fetch(`${base}/.claude/settings.json`)).status, 404);
  assert.equal((await fetch(`${base}/nope`)).status, 404);
});

// ---- In Chromium, under the real policy ----

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { chromium = null; }
const skip = chromium ? false : 'playwright is not installed here';

async function visit(browser, url) {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  const violations = [], errors = [];
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  // The newsletter signup is the one outside call; answer it here.
  await page.route('https://join.micksfairdinkumai.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await page.goto(url);
  const done = async () => { violations.push(...(await page.evaluate(() => window.__csp))); return { violations, errors }; };
  return { ctx, page, done };
}

test('both pages run under the policy with no violation, and the tool still works', { skip }, async () => {
  const browser = await chromium.launch();
  try {
    for (const p of ['/', '/tool/']) {
      const { ctx, page, done } = await visit(browser, base + p);
      if (p === '/tool/') {
        await page.waitForFunction(() => document.getElementById('td-open').href.includes('#trip='));
        assert.match(await page.textContent('#out pre'), /Destination: Lisbon, Portugal/);
        assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#out h2.sub')).marginTop), '18px');
        await page.click('#tags .chip[data-tag="Beaches"]');
        await page.click('#go');
        assert.match(await page.textContent('#out pre'), /Beaches/);
        const [download] = await Promise.all([page.waitForEvent('download'), page.click('#brief-save')]);
        assert.match(download.suggestedFilename(), /brief\.json$/);
        assert.equal(await page.evaluate(() => getComputedStyle(document.body).fontFamily.includes('Atkinson')), true);
      }
      await page.fill('.mc-form input[name="email"]', 'reader@example.com');
      await page.click('.mc-form button');
      await page.waitForFunction(() => /on the list/.test(document.querySelector('.mc-msg').textContent));
      const { violations, errors } = await done();
      assert.deepEqual(violations, [], `${p} CSP violations`);
      assert.deepEqual(errors, [], `${p} console errors`);
      await ctx.close();
    }
  } finally { await browser.close(); }
});

test('the browser check catches a page change that _headers was not rebuilt for', { skip }, async () => {
  // A copy of the site with one inline script edited and the old _headers kept.
  // The tool's own script is a file since hq#1623, so the signup script is the one edited.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atp-csp-'));
  fs.cpSync(ROOT, tmp, { recursive: true, filter: (s) => !s.includes(`${path.sep}.git`) && !s.includes('node_modules') });
  const f = path.join(tmp, 'tool', 'index.html');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace("var f=document.querySelector('.mc-form'); if(!f) return;", "var f=document.querySelector('.mc-form'); if(!f) return; window.__edited = true;"));
  const srv = createServer(tmp);
  const url = await listen(srv);
  const browser = await chromium.launch();
  try {
    const { ctx, page, done } = await visit(browser, `${url}/tool/`);
    await page.waitForTimeout(200);
    const { violations } = await done();
    assert.ok(violations.some((v) => v.startsWith('script-src')), `expected a script-src violation, got ${JSON.stringify(violations)}`);
    assert.equal(await page.evaluate(() => window.__edited === true), false, 'the edited script must not have run');
    await ctx.close();
  } finally { await browser.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
});
