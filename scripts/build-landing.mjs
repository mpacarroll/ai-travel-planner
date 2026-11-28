#!/usr/bin/env node
// Builds the "AI trip planner for X" landing pages (hq#1622) from
// landing/pages.mjs.
//
//   node scripts/build-landing.mjs            follow landing/flags.json
//   node scripts/build-landing.mjs --on       build them (a preview branch)
//   node scripts/build-landing.mjs --off      remove them
//
// Flag on: writes for/<slug>/index.html and the hub for/index.html, adds
// every page to sitemap.xml, and fills the link block on the home page.
// Flag off (the default, and what main serves): removes for/, keeps the
// sitemap to the home page and the tool, and empties the home page block.
// GitHub Pages serves this repository as it is, so the flag decides what
// files exist; tests/landing.test.mjs fails if the committed tree and the
// flag disagree.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, GROUPS } from '../landing/pages.mjs';
import { toTripDeputy, tripDeputyToken, TRIPDEPUTY_PLAN } from '../tool/brief.js';

export const SITE = 'https://mpacarroll.github.io/ai-travel-planner/';
export const TRIPDEPUTY_HOME = 'https://tripdeputy.com/';
export const LANDING_DIR = 'for';
// Fixed, so a rebuild with no copy change leaves the sitemap byte for byte.
export const LANDING_LASTMOD = '2026-11-28';
const BASE_URLS = [
  [SITE, '2026-09-14'],
  [`${SITE}tool/`, '2026-09-14'],
];
const HOME_START = '<!-- LANDING LINKS START -->';
const HOME_END = '<!-- LANDING LINKS END -->';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function readFlag(dir = root) {
  const flags = JSON.parse(fs.readFileSync(path.join(dir, 'landing', 'flags.json'), 'utf8'));
  return flags.landingPages === true;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// JSON inside <script>: a "</" in copy must not end the element.
const ld = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c');

export const pageUrl = (p) => `${SITE}${LANDING_DIR}/${p.slug}/`;

// The starter answers as a TripDeputy trip token. The same token opens the
// Trip Planner prefilled (tool/feeder.js reads #trip=) and TripDeputy.
export function starterToken(p) {
  const { trip } = toTripDeputy({ destination: '', ...p.starter });
  return tripDeputyToken(trip);
}
export const toolLink = (p) => `../../tool/#trip=${starterToken(p)}`;
export const tripDeputyLink = (p) => `${TRIPDEPUTY_PLAN}#trip=${starterToken(p)}`;

// Pages in the same group, nearest in the list first, so every page links
// to four others and the links spread across the set.
export function related(p, n = 4) {
  const same = PAGES.filter((q) => q.group === p.group);
  const i = same.indexOf(p);
  const out = [];
  for (let step = 1; out.length < n && step < same.length; step++) out.push(same[(i + step) % same.length]);
  return out;
}

const STYLE = `
  :root{--green:#0f5a34;--green-deep:#0a3d24;--gold:#8a6208;--gold-bright:#c99a2e;
    --paper:#faf8f0;--card:#fff;--ink:#182219;--muted:#4f5b50;--line:#e4dfce;
    --serif:"Iowan Old Style",Palatino,Georgia,serif;
    --sans:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;
    color-scheme:light dark}
  @media(prefers-color-scheme:dark){:root{--green:#4fb07a;--green-deep:#0c3b23;--gold:#d7b552;
    --gold-bright:#e6c766;--paper:#141c16;--card:#1a241d;--ink:#e9efe9;--muted:#a7b6aa;--line:#2a362d}}
  *{box-sizing:border-box}
  body{margin:0;font-family:var(--sans);background:var(--paper);color:var(--ink);line-height:1.6}
  .band{height:10px;background:linear-gradient(90deg,var(--green),var(--gold-bright),var(--green))}
  .wrap{max-width:680px;margin:0 auto;padding:0 20px 60px}
  nav.crumbs{padding:22px 0 0;font-size:.9rem;color:var(--muted)}
  nav.crumbs a{color:var(--green)}
  header{padding:18px 0 6px}
  h1{font-family:var(--serif);font-size:clamp(1.8rem,5vw,2.4rem);line-height:1.2;margin:.1em 0 .3em;color:var(--green-deep)}
  @media(prefers-color-scheme:dark){h1{color:#d7e6db}}
  .lede{color:var(--muted);font-size:1.12rem;max-width:56ch;margin:0}
  h2{font-family:var(--serif);font-size:1.3rem;margin:36px 0 8px}
  .cta{display:inline-block;background:var(--green);color:#fff;text-decoration:none;
    padding:14px 22px;border-radius:10px;font-weight:600;font-size:1.05rem;margin:18px 0 6px}
  @media(prefers-color-scheme:dark){.cta{color:#08130c}}
  .cta:hover{background:var(--green-deep)}
  .free{color:var(--muted);font-size:.92rem;margin:4px 0 0}
  .starter{background:var(--card);border:1px solid var(--line);border-left:3px solid var(--gold);border-radius:10px;padding:12px 16px;margin:14px 0 0}
  .starter dt{font-weight:600;margin-top:6px}
  .starter dd{margin:0;color:var(--muted)}
  ul.tips{padding-left:1.2em}
  ul.tips li{margin:0 0 8px}
  .faq dt{font-weight:600;margin-top:14px}
  .faq dd{margin:4px 0 0;color:var(--ink)}
  .td{margin:34px 0 8px;padding:18px 20px;background:var(--card);border:1px solid var(--line);border-left:3px solid var(--gold);border-radius:12px}
  .td h2{margin-top:0;font-size:1.15rem;color:var(--green)}
  .td p{margin:0 0 10px}
  a{color:var(--green)}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}
  @media(max-width:560px){.grid{grid-template-columns:1fr}}
  .card{display:block;text-decoration:none;color:var(--ink);background:var(--card);
    border:1px solid var(--line);border-left:3px solid var(--gold);border-radius:10px;padding:12px 14px;font-weight:600}
  .card:hover{border-left-color:var(--green)}
  footer{color:var(--muted);font-size:.85rem;padding-top:26px;border-top:1px solid var(--line);margin-top:34px}`;

const ICON = `<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%230f5a34'/><text x='16' y='24' font-family='Georgia,serif' font-size='22' font-weight='700' fill='%23c99a2e' text-anchor='middle'>M</text></svg>">`;

function head({ title, description, url, jsonld }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Mick's Fair Dinkum AI">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${SITE}assets/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${SITE}assets/og-image.png">
${jsonld.map((j) => `<script type="application/ld+json">${ld(j)}</script>`).join('\n')}
${ICON}
<style>${STYLE}
</style>
</head>`;
}

const FOOTER = `  <footer>
    Made by Mick Cairn. Free tools, plain-language AI, no hype. AI answers can be out of date, so always check opening hours, entry rules and prices before you book.
    <a href="https://mpacarroll.github.io/ai-mick/">See everything</a>
  </footer>`;

const PACE_WORDS = { relaxed: 'Relaxed', balanced: 'Balanced', packed: 'Packed' };

export function faqJsonLd(p) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
}

export function renderPage(p) {
  const url = pageUrl(p);
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Trip Planner', item: SITE },
      { '@type': 'ListItem', position: 2, name: 'Trip planners by traveler and trip', item: `${SITE}${LANDING_DIR}/` },
      { '@type': 'ListItem', position: 3, name: p.h1, item: url },
    ],
  };
  const s = p.starter;
  return `${head({ title: p.title, description: p.description, url, jsonld: [faqJsonLd(p), crumbs] })}
<body>
<div class="band"></div>
<div class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="../../">Trip Planner</a> / <a href="../">By traveler and trip</a></nav>
  <header>
    <h1>${esc(p.h1)}</h1>
    <p class="lede">${esc(p.lede)}</p>
  </header>

  <a class="cta" href="${esc(toolLink(p))}" data-starter="${esc(p.slug)}">Start the Trip Planner with these answers</a>
  <p class="free">Free. No account, nothing saved or sent. You paste the request into the AI you already use.</p>
  <dl class="starter" aria-label="Starter answers">
    <dt>Who's going</dt><dd>${esc(s.who)}</dd>
    <dt>How long</dt><dd>${esc(s.when)}</dd>
    <dt>Pace</dt><dd>${PACE_WORDS[s.pace]}</dd>
    <dt>Work around</dt><dd>${esc(s.constraints)}</dd>
  </dl>
  <p class="free">Change any of it on the next page. Where to is left blank, so the request asks the AI for two or three ideas until you fill it in.</p>

  <h2>Tips for this kind of trip</h2>
  <ul class="tips">
${p.tips.map((t) => `    <li>${esc(t)}</li>`).join('\n')}
  </ul>

  <h2>Questions people ask</h2>
  <dl class="faq">
${p.faq.map(([q, a]) => `    <dt>${esc(q)}</dt>\n    <dd>${esc(a)}</dd>`).join('\n')}
  </dl>

  <section class="td" aria-labelledby="td-h">
    <h2 id="td-h">Planning over weeks, not minutes?</h2>
    <p><a href="${TRIPDEPUTY_HOME}" rel="noopener">TripDeputy</a> is the full version of this planner. Send it links and ideas as you find them, and it builds the day-by-day plan, the packing list and booking reminders. It has a free tier, and your trip stays in your browser.</p>
    <p><a class="td-open" href="${esc(tripDeputyLink(p))}" rel="noopener">Open these answers in TripDeputy</a></p>
  </section>

  <h2>Other ways to plan</h2>
  <div class="grid">
${related(p).map((q) => `    <a class="card" href="../${q.slug}/">${esc(q.intent)}</a>`).join('\n')}
    <a class="card" href="../">All ${PAGES.length} trip planners</a>
  </div>

${FOOTER}
</div>
</body>
</html>
`;
}

export function renderHub() {
  const url = `${SITE}${LANDING_DIR}/`;
  const title = 'AI Trip Planners for Every Traveler and Trip';
  const description = `${PAGES.length} free AI trip planners, by who is going and the kind of trip. Pick yours and start with answers that fit.`;
  const list = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: PAGES.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: pageUrl(p), name: p.intent })),
  };
  return `${head({ title, description, url, jsonld: [list] })}
<body>
<div class="band"></div>
<div class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="../">Trip Planner</a></nav>
  <header>
    <h1>A trip planner for your kind of trip</h1>
    <p class="lede">Each page starts the free Trip Planner with answers that suit the trip, plus tips and plain answers to common questions.</p>
  </header>
${GROUPS.map(([key, label]) => `
  <h2>${esc(label)}</h2>
  <div class="grid">
${PAGES.filter((p) => p.group === key).map((p) => `    <a class="card" href="${p.slug}/">${esc(p.intent)}</a>`).join('\n')}
  </div>`).join('\n')}

  <p style="margin-top:28px"><a href="../tool/">Or open the Trip Planner with a blank form</a></p>
${FOOTER}
</div>
</body>
</html>
`;
}

export function sitemapXml(on) {
  const urls = [...BASE_URLS];
  if (on) {
    urls.push([`${SITE}${LANDING_DIR}/`, LANDING_LASTMOD]);
    for (const p of PAGES) urls.push([pageUrl(p), LANDING_LASTMOD]);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([loc, mod]) => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${mod}</lastmod>\n  </url>`).join('\n')}
</urlset>
`;
}

export function homeBlock(on) {
  if (!on) return `${HOME_START}\n  ${HOME_END}`;
  const pick = PAGES.filter((_, i) => i % 3 === 0).slice(0, 6);
  return `${HOME_START}
  <h2>Planners for your kind of trip</h2>
  <div class="grid">
${pick.map((p) => `    <a class="card" href="${LANDING_DIR}/${p.slug}/">${esc(p.intent)}</a>`).join('\n')}
    <a class="card" href="${LANDING_DIR}/">All ${PAGES.length} trip planners</a>
  </div>
  ${HOME_END}`;
}

export function build({ dir = root, on = readFlag(dir) } = {}) {
  const out = path.join(dir, LANDING_DIR);
  fs.rmSync(out, { recursive: true, force: true });
  if (on) {
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'index.html'), renderHub());
    for (const p of PAGES) {
      fs.mkdirSync(path.join(out, p.slug), { recursive: true });
      fs.writeFileSync(path.join(out, p.slug, 'index.html'), renderPage(p));
    }
  }
  fs.writeFileSync(path.join(dir, 'sitemap.xml'), sitemapXml(on));
  const homeFile = path.join(dir, 'index.html');
  const home = fs.readFileSync(homeFile, 'utf8');
  const a = home.indexOf(HOME_START);
  const b = home.indexOf(HOME_END);
  if (a < 0 || b < a) throw new Error('index.html is missing the LANDING LINKS markers');
  fs.writeFileSync(homeFile, home.slice(0, a) + homeBlock(on) + home.slice(b + HOME_END.length));
  return { on, pages: on ? PAGES.length : 0 };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const on = args.includes('--on') ? true : args.includes('--off') ? false : readFlag();
  const r = build({ on });
  console.log(r.on ? `Built ${r.pages} landing pages and the hub in ${LANDING_DIR}/.` : `Landing pages are off: ${LANDING_DIR}/ removed, sitemap has the home page and the tool only.`);
}
