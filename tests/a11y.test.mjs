// Accessibility in a real browser (Chromium via Playwright, axe-core):
// every route at phone and desktop width, light and dark, in each state a
// visitor can reach; then focus order, the chips' state, focus after Build,
// and reduced motion. Run with: npm test (after npm install for axe-core).
// Without playwright or axe-core it is skipped with a message.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import os from 'node:os';
import { PAGES } from '../landing/pages.mjs';
import { build, LANDING_DIR } from '../scripts/build-landing.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let chromium = null;
let axeSource = null;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }
try { axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch { /* skipped below */ }
const skip = !chromium ? 'playwright is not installed here' : !axeSource ? 'axe-core is not installed (run npm install)' : false;

// Every page this repository serves. A new page goes here, or it is untested.
// /tool/?lang=1 is the page with the output language selector showing (hq#1762);
// /tool/?saved=1 adds the saved requests section (hq#1763).
const ROUTES = ['/', '/tool/', '/tool/?lang=1', '/tool/?lang=1&saved=1'];
// The landing pages (hq#1622) are off on main, so they are built with the
// flag on into a temporary folder and served from there under /for/.
const LANDING_ROUTES = [`/${LANDING_DIR}/`, ...PAGES.map((p) => `/${LANDING_DIR}/${p.slug}/`)];
let landingRoot = null;
const VIEWPORTS = [{ width: 390, height: 844 }, { width: 1280, height: 900 }];
const SCHEMES = ['light', 'dark'];
// WCAG 2.0, 2.1 and 2.2, levels A and AA.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json' };
let server, base, browser;
before(async () => {
  if (skip) return;
  landingRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'a11y-landing-'));
  for (const f of ['index.html', 'sitemap.xml']) fs.copyFileSync(path.join(root, f), path.join(landingRoot, f));
  fs.mkdirSync(path.join(landingRoot, 'landing'));
  fs.copyFileSync(path.join(root, 'landing', 'flags.json'), path.join(landingRoot, 'landing', 'flags.json'));
  build({ dir: landingRoot, on: true });
  server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const from = pathname.startsWith(`/${LANDING_DIR}/`) ? landingRoot : root;
    const p = path.join(from, pathname);
    const file = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'index.html') : p;
    if (!file.startsWith(from) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
  if (landingRoot) fs.rmSync(landingRoot, { recursive: true, force: true });
});

async function open(route, { viewport = VIEWPORTS[1], colorScheme = 'light', reducedMotion = 'no-preference', init } = {}) {
  const ctx = await browser.newContext({ viewport, colorScheme, reducedMotion });
  // No request leaves for the outside world during a test.
  await ctx.route((url) => !url.href.startsWith(base), (r) => r.abort());
  const page = await ctx.newPage();
  if (init) await page.addInitScript(init);
  await page.goto(base + route);
  await page.waitForLoadState('networkidle');
  return { ctx, page };
}

async function axe(page) {
  await page.addScriptTag({ content: axeSource });
  return page.evaluate(async (tags) => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: tags } });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' ')) }));
  }, TAGS);
}
const report = (v) => v.map((x) => `${x.impact} ${x.id}: ${x.nodes.join(', ')}`).join('\n');

// The states a visitor can reach on the tool: as it opens, after Clear, with
// the load panel open and an error showing, and after a fresh Build.
const STATES = {
  '/': [['as opened', async () => {}]],
  '/tool/?lang=1&saved=1': [
    ['as opened, nothing saved', async () => {}],
    ['with two saved, one being edited', async (page) => {
      await page.click('#saved-save');
      await page.click('#saved-new');
      await page.fill('#dest', 'Kyoto');
      await page.click('#saved-save');
      await page.click('#saved-list li:nth-child(2) button:text-is("Edit")');
    }],
  ],
  '/tool/?lang=1': [
    ['as opened, with the selector showing', async () => {}],
    ['after Build in French', async (page) => {
      await page.selectOption('#lang', 'fr');
      await page.click('#go');
    }],
  ],
  '/tool/': [
    ['as opened, with the example', async () => {}],
    ['after Clear', async (page) => { await page.click('#clear'); }],
    ['with the load panel open and an error', async (page) => {
      await page.click('.td-tools summary');
      await page.fill('#brief-paste', 'not a link');
      await page.click('#brief-fill');
    }],
    ['after Build with chips toggled', async (page) => {
      await page.click('#tags .chip[data-tag="Beaches"]');
      await page.click('#go');
    }],
  ],
};

for (const route of ROUTES) {
  for (const viewport of VIEWPORTS) {
    for (const colorScheme of SCHEMES) {
      test(`axe finds nothing on ${route} at ${viewport.width}px, ${colorScheme}`, { skip }, async () => {
        const { ctx, page } = await open(route, { viewport, colorScheme });
        try {
          for (const [name, act] of STATES[route]) {
            await act(page);
            const v = await axe(page);
            assert.equal(v.length, 0, `${route} ${name}:\n${report(v)}`);
          }
        } finally { await ctx.close(); }
      });
    }
  }
}

// Each landing page has one state. One test per page covers both widths and
// both color schemes, so 26 pages do not become 104 tests.
for (const route of LANDING_ROUTES) {
  test(`axe finds nothing on ${route} (flag on) at both widths, light and dark`, { skip }, async () => {
    for (const viewport of VIEWPORTS) {
      for (const colorScheme of SCHEMES) {
        const { ctx, page } = await open(route, { viewport, colorScheme });
        try {
          const v = await axe(page);
          assert.equal(v.length, 0, `${route} at ${viewport.width}px, ${colorScheme}:\n${report(v)}`);
        } finally { await ctx.close(); }
      }
    }
  });
}

test('every field on the tool has a label a screen reader reads', { skip }, async () => {
  const { ctx, page } = await open('/tool/');
  try {
    const names = await page.evaluate(() => Object.fromEntries(['dest', 'when', 'who', 'budget', 'pace', 'cons']
      .map((id) => [id, [...document.getElementById(id).labels].map((l) => l.textContent.trim()).join(' ')])));
    for (const [id, name] of Object.entries(names)) assert.ok(name.length > 0, `#${id} has no label`);
    assert.match(names.pace, /^Pace$/);
    const group = await page.getAttribute('#tags', 'role');
    assert.equal(group, 'group');
    assert.match(await page.textContent('#' + (await page.getAttribute('#tags', 'aria-labelledby'))), /What you're into/);
  } finally { await ctx.close(); }
});

test('the interest chips say whether they are on', { skip }, async () => {
  const { ctx, page } = await open('/tool/');
  try {
    const chip = '#tags .chip[data-tag="Beaches"]';
    assert.equal(await page.getAttribute(chip, 'aria-pressed'), 'false');
    assert.equal(await page.getAttribute('#tags .chip[data-tag="Food & markets"]', 'aria-pressed'), 'true');
    await page.focus(chip);
    await page.keyboard.press('Space');
    assert.equal(await page.getAttribute(chip, 'aria-pressed'), 'true');
    await page.keyboard.press('Enter');
    assert.equal(await page.getAttribute(chip, 'aria-pressed'), 'false');
    await page.click('#clear');
    assert.equal(await page.locator('#tags .chip[aria-pressed="true"]').count(), 0);
  } finally { await ctx.close(); }
});

test('Tab walks the form in reading order, and Build moves focus to the result', { skip }, async () => {
  const { ctx, page } = await open('/tool/');
  try {
    await page.focus('#clear');
    const order = [];
    for (let i = 0; i < 5 + 12 + 2; i++) {
      await page.keyboard.press('Tab');
      order.push(await page.evaluate(() => document.activeElement.id || document.activeElement.dataset.tag || document.activeElement.className));
    }
    assert.deepEqual(order.slice(0, 5), ['dest', 'when', 'who', 'budget', 'pace']);
    assert.deepEqual(order.slice(5, 17), [
      'Food & markets', 'History & museums', 'Nature & hikes', 'Beaches', 'Art & design', 'Nightlife',
      'Kid-friendly', 'Off the beaten path', 'Photography', 'Relaxation & spas', 'Shopping', 'Local festivals']);
    assert.deepEqual(order.slice(17), ['cons', 'go']);
    // Every one of them shows where focus is.
    const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    assert.notEqual(outline, 'none');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'out-h');
    // The result is a labeled region, and the next Tab reaches its Copy button.
    assert.equal(await page.getAttribute('#out', 'role'), 'region');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'cp');
  } finally { await ctx.close(); }
});

test('Copy reports what happened, in words a screen reader announces', { skip }, async () => {
  // A browser that refuses the clipboard still gets an answer.
  const { ctx, page } = await open('/tool/', { init: () => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } }); } });
  try {
    await page.click('#cp');
    await page.waitForFunction(() => document.getElementById('cp-status').textContent.length > 0);
    assert.match(await page.textContent('#cp-status'), /did not allow copying/);
    assert.equal(await page.getAttribute('#cp-status', 'role'), 'status');
  } finally { await ctx.close(); }
});

const spyOnScroll = () => {
  window.__scrolls = [];
  const orig = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (o) { window.__scrolls.push(o); return orig.call(this, o); };
};

test('with reduced motion asked for, nothing animates', { skip }, async () => {
  const { ctx, page } = await open('/tool/', { reducedMotion: 'reduce', init: spyOnScroll });
  try {
    await page.click('#go');
    const scrolls = await page.evaluate(() => window.__scrolls);
    assert.equal(scrolls.length, 1);
    assert.equal(scrolls[0].behavior, 'auto');
    const css = await page.evaluate(() => {
      const s = getComputedStyle(document.querySelector('.chip'));
      return { scroll: getComputedStyle(document.documentElement).scrollBehavior, animation: s.animationName, transition: s.transitionDuration };
    });
    assert.equal(css.scroll, 'auto');
    assert.equal(css.animation, 'none');
    assert.match(css.transition, /^0s/);
  } finally { await ctx.close(); }
});

test('without that preference, the result still glides into view', { skip }, async () => {
  const { ctx, page } = await open('/tool/', { init: spyOnScroll });
  try {
    await page.click('#go');
    assert.equal((await page.evaluate(() => window.__scrolls))[0].behavior, 'smooth');
  } finally { await ctx.close(); }
});
