// The "AI trip planner for X" landing pages (hq#1622). Builds them into a
// temporary copy of the site with the flag on, and checks the copy rules,
// unique titles and descriptions, the FAQ JSON-LD, the sitemap, the links
// to the Trip Planner and to TripDeputy, and that the committed tree matches
// the flag in landing/flags.json. Run with: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, GROUPS } from '../landing/pages.mjs';
import {
  build, readFlag, renderPage, sitemapXml, starterToken, pageUrl, related, SITE, LANDING_DIR,
} from '../scripts/build-landing.mjs';
import { readIncoming, INTERESTS, PACES } from '../tool/brief.js';
import { decodeTrip } from './tripdeputy/share.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function copySite() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'landing-'));
  for (const f of ['index.html', 'sitemap.xml']) fs.copyFileSync(path.join(root, f), path.join(dir, f));
  fs.mkdirSync(path.join(dir, 'landing'));
  fs.copyFileSync(path.join(root, 'landing', 'flags.json'), path.join(dir, 'landing', 'flags.json'));
  return dir;
}
const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
const tag = (html, re) => (re.exec(html) || [])[1];
const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const words = (s) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
const jaccard = (a, b) => { const A = words(a); const B = words(b); let n = 0; for (const w of A) if (B.has(w)) n++; return n / (A.size + B.size - n); };

test('there are 25 pages, each with a unique slug and a known group', () => {
  assert.equal(PAGES.length, 25);
  assert.equal(new Set(PAGES.map((p) => p.slug)).size, 25);
  const groups = new Set(GROUPS.map(([k]) => k));
  for (const p of PAGES) {
    assert.match(p.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, p.slug);
    assert.ok(groups.has(p.group), `${p.slug}: unknown group ${p.group}`);
  }
});

test('titles, descriptions, headings, intents, tips and FAQ questions are all unique', () => {
  for (const key of ['title', 'description', 'h1', 'intent', 'lede']) {
    const seen = new Map();
    for (const p of PAGES) {
      const v = p[key].toLowerCase();
      assert.ok(!seen.has(v), `${key} repeated on ${p.slug} and ${seen.get(v)}`);
      seen.set(v, p.slug);
    }
  }
  const tips = PAGES.flatMap((p) => p.tips.map((t) => [t.toLowerCase(), p.slug]));
  assert.equal(new Set(tips.map(([t]) => t)).size, tips.length, 'a tip is repeated');
  const qs = PAGES.flatMap((p) => p.faq.map(([q]) => q.toLowerCase()));
  assert.equal(new Set(qs).size, qs.length, 'a FAQ question is repeated');
});

test('no page reads like another: body copy overlap stays low', () => {
  const body = (p) => [p.lede, ...p.tips, ...p.faq.flat()].join(' ');
  for (let i = 0; i < PAGES.length; i++) {
    for (let j = i + 1; j < PAGES.length; j++) {
      const sim = jaccard(body(PAGES[i]), body(PAGES[j]));
      assert.ok(sim < 0.3, `${PAGES[i].slug} and ${PAGES[j].slug} overlap ${sim.toFixed(2)}`);
    }
  }
});

test('titles and descriptions fit search result lengths and name the intent', () => {
  for (const p of PAGES) {
    assert.ok(p.title.length <= 60, `${p.slug}: title is ${p.title.length} characters`);
    assert.ok(p.description.length >= 70 && p.description.length <= 160, `${p.slug}: description is ${p.description.length} characters`);
    assert.match(p.title, /\bAI\b/, `${p.slug}: title should say AI`);
    assert.match(p.title + p.h1, /planner|plan/i, `${p.slug}: title or heading should say planner`);
    assert.equal(p.tips.length >= 4, true, `${p.slug}: needs at least 4 tips`);
    assert.equal(p.faq.length >= 3, true, `${p.slug}: needs at least 3 FAQ entries`);
  }
});

test('copy follows house style: no em dashes, no exclamation points, American spelling, no police words', () => {
  const banned = /—|!|\b(colour|favourite|organis|travell|centre|honour|cancelled|grey)\w*/i;
  const police = /\b(police|sheriff|badge|cop|cops|officer|patrol|marshal)\b/i;
  for (const p of PAGES) {
    const all = JSON.stringify(p);
    assert.doesNotMatch(all, banned, p.slug);
    assert.doesNotMatch(all, police, p.slug);
  }
});

test('starter answers use only interests and paces the Trip Planner knows', () => {
  const keys = new Set(INTERESTS.map(([, k]) => k));
  for (const p of PAGES) {
    assert.ok(PACES.includes(p.starter.pace), `${p.slug}: pace ${p.starter.pace}`);
    for (const k of p.starter.interests) assert.ok(keys.has(k), `${p.slug}: interest ${k}`);
    for (const f of ['who', 'when', 'budget', 'constraints']) assert.ok(p.starter[f], `${p.slug}: starter.${f} is empty`);
  }
});

test('the starter link round-trips into the Trip Planner form and TripDeputy', () => {
  for (const p of PAGES) {
    const token = starterToken(p);
    const trip = decodeTrip(token);
    assert.ok(trip, `${p.slug}: TripDeputy cannot read the token`);
    assert.equal(trip.destination, '');
    assert.deepEqual(trip.interests, p.starter.interests);
    const { brief } = readIncoming(`#trip=${token}`);
    assert.equal(brief.who, p.starter.who);
    assert.equal(brief.pace, p.starter.pace);
    // No start date, so the words about length travel as words and come back unchanged.
    assert.equal(brief.when, p.starter.when, `${p.slug}: when`);
  }
});

test('every page links to four others in its group, and the links reach every page', () => {
  const linked = new Set();
  for (const p of PAGES) {
    const r = related(p);
    assert.equal(r.length, 4, p.slug);
    for (const q of r) { assert.equal(q.group, p.group); assert.notEqual(q, p); linked.add(q.slug); }
  }
  assert.equal(linked.size, PAGES.length);
});

test('flag on: 25 pages and a hub are written, with FAQ JSON-LD, canonical URLs and links to the tool and TripDeputy', () => {
  const dir = copySite();
  const r = build({ dir, on: true });
  assert.equal(r.pages, 25);
  assert.ok(fs.existsSync(path.join(dir, LANDING_DIR, 'index.html')));
  const titles = new Set();
  const descs = new Set();
  for (const p of PAGES) {
    const html = fs.readFileSync(path.join(dir, LANDING_DIR, p.slug, 'index.html'), 'utf8');
    titles.add(tag(html, /<title>(.*?)<\/title>/));
    descs.add(tag(html, /<meta name="description" content="(.*?)">/));
    assert.equal(tag(html, /<link rel="canonical" href="(.*?)">/), pageUrl(p));
    assert.equal((html.match(/<h1>/g) || []).length, 1, `${p.slug}: one h1`);
    const blocks = jsonLd(html);
    const faq = blocks.find((b) => b['@type'] === 'FAQPage');
    assert.ok(faq, `${p.slug}: no FAQPage JSON-LD`);
    assert.equal(faq.mainEntity.length, p.faq.length);
    faq.mainEntity.forEach((q, i) => {
      assert.equal(q['@type'], 'Question');
      assert.equal(q.name, p.faq[i][0]);
      assert.equal(q.acceptedAnswer['@type'], 'Answer');
      assert.equal(q.acceptedAnswer.text, p.faq[i][1]);
      // The FAQ shown on the page matches the structured data, as search engines require.
      assert.ok(html.includes(`<dt>${q.name.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, "'")}</dt>`) || unescape(html).includes(q.name), `${p.slug}: FAQ ${i} not shown`);
    });
    assert.ok(blocks.some((b) => b['@type'] === 'BreadcrumbList'), `${p.slug}: no breadcrumbs`);
    const tool = tag(html, /<a class="cta" href="(.*?)"/);
    assert.ok(unescape(tool).startsWith('../../tool/#trip=t1.'), `${p.slug}: tool link ${tool}`);
    assert.match(html, /href="https:\/\/tripdeputy\.com\/"/, `${p.slug}: TripDeputy home link`);
    assert.match(html, /href="https:\/\/tripdeputy\.com\/plan\/#trip=t1\.[A-Za-z0-9_-]+"/, `${p.slug}: TripDeputy plan link`);
    for (const m of html.matchAll(/href="\.\.\/([a-z0-9-]+)\/"/g)) {
      assert.ok(PAGES.some((q) => q.slug === m[1]), `${p.slug}: broken link to ${m[1]}`);
    }
    assert.doesNotMatch(html, /—|!(?!doctype|--)/i, `${p.slug}: em dash or exclamation point in the page`);
  }
  assert.equal(titles.size, 25, 'page titles are not unique');
  assert.equal(descs.size, 25, 'meta descriptions are not unique');
  const hub = fs.readFileSync(path.join(dir, LANDING_DIR, 'index.html'), 'utf8');
  for (const p of PAGES) assert.ok(hub.includes(`href="${p.slug}/"`), `hub misses ${p.slug}`);
  const home = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.match(home, /href="for\/"/, 'home links the hub');
});

test('flag on: the sitemap lists the hub and all 25 pages; flag off: only the home page and the tool', () => {
  const on = sitemapXml(true);
  assert.equal((on.match(/<loc>/g) || []).length, 2 + 1 + 25);
  for (const p of PAGES) assert.ok(on.includes(`<loc>${pageUrl(p)}</loc>`), p.slug);
  assert.ok(on.includes(`<loc>${SITE}${LANDING_DIR}/</loc>`));
  const off = sitemapXml(false);
  assert.equal((off.match(/<loc>/g) || []).length, 2);
  assert.doesNotMatch(off, /\/for\//);
});

test('turning the flag off again removes every page and restores the home page and sitemap', () => {
  const dir = copySite();
  const homeBefore = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  build({ dir, on: false });
  const homeOff = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const mapOff = fs.readFileSync(path.join(dir, 'sitemap.xml'), 'utf8');
  build({ dir, on: true });
  build({ dir, on: false });
  assert.equal(fs.existsSync(path.join(dir, LANDING_DIR)), false);
  assert.equal(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), homeOff);
  assert.equal(fs.readFileSync(path.join(dir, 'sitemap.xml'), 'utf8'), mapOff);
  assert.equal(homeOff, homeBefore, 'the committed home page is not what the off build writes');
});

test('the committed tree matches the flag in landing/flags.json', () => {
  const on = readFlag(root);
  assert.equal(fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8'), sitemapXml(on), 'sitemap.xml is stale: run node scripts/build-landing.mjs');
  assert.equal(fs.existsSync(path.join(root, LANDING_DIR)), on, `${LANDING_DIR}/ does not match the flag: run node scripts/build-landing.mjs`);
  if (on) for (const p of PAGES) {
    assert.equal(fs.readFileSync(path.join(root, LANDING_DIR, p.slug, 'index.html'), 'utf8'), renderPage(p), `${p.slug} is stale`);
  }
});

// Claims the SEO review (hq#1622) ruled out: accounts, routing or drive
// times, grouping by area, group-trip or shared-trip features, and where
// TripDeputy keeps a trip. The free tool cannot promise them, and on these
// pages they read as TripDeputy claims.
const FORBIDDEN = [
  /\bno account\b/i, /\baccounts?\b/i, /\bsign[- ]?up\b/i,
  /\bhonest driving\b/i, /\bdriving times\b/i, /\bdraft a route\b/i,
  /\bby neighborhood\b/i, /\bgroup the days\b/i,
  /\bgroup trip planner\b/i, /\bgroup trip with\b/i, /\bsees the same (trip|plan)\b/i,
  /\bsplit them among\b/i, /\bstays in your browser\b/i,
];
test('no page makes a claim the SEO review ruled out', () => {
  const dir = copySite();
  build({ dir, on: true });
  for (const p of PAGES) {
    const html = fs.readFileSync(path.join(dir, LANDING_DIR, p.slug, 'index.html'), 'utf8');
    const text = unescape(html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' '));
    const ld = jsonLd(html).map((j) => JSON.stringify(j)).join(' ');
    for (const re of FORBIDDEN) {
      assert.doesNotMatch(text, re, `${p.slug}: page text matches ${re}`);
      assert.doesNotMatch(ld, re, `${p.slug}: JSON-LD matches ${re}`);
      assert.doesNotMatch(`${p.title} ${p.description}`, re, `${p.slug}: title or description matches ${re}`);
    }
  }
});

test('the flag defaults off', () => {
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'landing', 'flags.json'), 'utf8')).landingPages, false);
});

// In a real browser: the page's button opens the Trip Planner with the
// starter answers filled in, nothing leaves the page, and nothing scrolls
// sideways on a phone. Skipped where Playwright is missing.
import http from 'node:http';
import { createRequire } from 'node:module';
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { chromium = null; }

test('flag on, in Chromium: "Start the Trip Planner" fills the form, and the page fits a phone', { skip: chromium ? false : 'playwright is not installed here' }, async () => {
  const dir = copySite();
  fs.cpSync(path.join(root, 'tool'), path.join(dir, 'tool'), { recursive: true });
  build({ dir, on: true });
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
  const server = http.createServer((req, res) => {
    const p = path.join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const file = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'index.html') : p;
    if (!file.startsWith(dir) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    const sent = [];
    const errors = [];
    page.on('request', (r) => { if (!r.url().startsWith(base)) sent.push(r.url()); });
    page.on('pageerror', (e) => errors.push(e.message));
    for (const p of [PAGES[0], PAGES[PAGES.length - 1]]) {
      await page.goto(`${base}/${LANDING_DIR}/${p.slug}/`);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      assert.equal(wide, false, `${p.slug} scrolls sideways at 390px`);
      await page.click('a.cta');
      await page.waitForFunction(() => document.getElementById('who').value !== 'me + partner, no kids');
      assert.equal(await page.inputValue('#who'), p.starter.who);
      assert.equal(await page.inputValue('#dest'), '');
      assert.equal(await page.inputValue('#cons'), p.starter.constraints);
      assert.match(await page.textContent('#out'), /help me choose 2-3 options/);
    }
    await page.goto(`${base}/${LANDING_DIR}/`);
    assert.equal(await page.locator('a.card').count(), PAGES.length);
    assert.deepEqual(sent, [], 'a landing page or the tool sent a request off the site');
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    server.close();
  }
});
