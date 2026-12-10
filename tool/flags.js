// Feature flags for the page. Each defaults OFF on the live site; a preview
// (this machine, or a Cloudflare Pages branch preview) can turn one on with a
// query parameter, so a reviewer sees it without it reaching visitors.

// The output language selector (hq#1762). Preview: add ?lang=1.
export const LANGUAGE_ON = false;

// Hosts that are previews, never the live site. On Cloudflare Pages only a
// branch or deployment preview counts (<branch>.<project>.pages.dev); the
// bare <project>.pages.dev name is the production site.
export function isPreviewHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || /^[a-z0-9-]+\.[a-z0-9-]+\.pages\.dev$/.test(h);
}

// Whether the language selector shows, for a page at this location
// ({ hostname, search }, as window.location has them).
export function languageOn(loc, on = LANGUAGE_ON) {
  if (on) return true;
  if (!loc || !isPreviewHost(loc.hostname)) return false;
  return new URLSearchParams(loc.search || '').get('lang') === '1';
}

// Saved requests in this browser (hq#1763). Preview: add ?saved=1.
export const SAVED_ON = false;

export function savedOn(loc, on = SAVED_ON) {
  if (on) return true;
  if (!loc || !isPreviewHost(loc.hostname)) return false;
  return new URLSearchParams(loc.search || '').get('saved') === '1';
}

// Improved prompt builder with constraint enforcement, fact checks, and tailored output formats (hq#1909).
// Preview: add ?quality=1.
export const QUALITY_ON = false;

export function qualityOn(loc, on = QUALITY_ON) {
  if (on) return true;
  if (!loc || !isPreviewHost(loc.hostname)) return false;
  return new URLSearchParams(loc.search || '').get('quality') === '1';
}

