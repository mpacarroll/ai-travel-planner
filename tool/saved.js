// Saved trip requests (hq#1763): a visitor can keep the answers behind a
// request in this browser, open one again to edit it, copy it as the start of
// another, and delete it. Nothing leaves the browser.
//
// Pure functions over a Storage-like object ({ getItem, setItem }), passed
// in, so tests/saved.test.mjs can hand them a fake that is full, broken or
// missing. Every function catches storage errors and reports them; none
// throws to the page.

export const KEY = 'tp.saved.v1';
export const MAX_SAVED = 20;
// One answer longer than this is cut, so one pasted essay cannot fill the
// browser's quota on its own.
export const MAX_FIELD = 500;

const FIELDS = ['destination', 'when', 'who', 'budget', 'pace', 'constraints'];
const str = (v) => (typeof v === 'string' ? v.slice(0, MAX_FIELD) : '');

// Only known fields, as strings, survive into storage or back out of it. A
// hand-edited or older entry can therefore never put anything unexpected
// into the form.
export function cleanAnswers(a) {
  const src = a && typeof a === 'object' ? a : {};
  const out = {};
  for (const k of FIELDS) out[k] = str(src[k]);
  out.interests = (Array.isArray(src.interests) ? src.interests : [])
    .filter((t) => typeof t === 'string').map(str).slice(0, 24);
  out.language = /^[a-z]{2}$/.test(src.language || '') ? src.language : 'en';
  return out;
}

function cleanItem(it) {
  if (!it || typeof it !== 'object' || typeof it.id !== 'string' || !it.id) return null;
  return {
    id: it.id.slice(0, 64),
    savedAt: Number.isFinite(it.savedAt) ? it.savedAt : 0,
    answers: cleanAnswers(it.answers),
  };
}

// The name a saved request is listed under: where and when, as typed.
export function titleOf(answers) {
  const a = cleanAnswers(answers);
  const where = a.destination.trim() || 'Somewhere new';
  const when = a.when.trim();
  return when ? `${where}, ${when}` : where;
}

// Every saved request, newest first. Missing, blocked or corrupt storage is
// an empty list, never an error.
export function listSaved(storage) {
  let raw;
  try { raw = storage ? storage.getItem(KEY) : null; } catch { return []; }
  if (!raw) return [];
  let data;
  try { data = JSON.parse(raw); } catch { return []; }
  const items = Array.isArray(data && data.items) ? data.items : [];
  return items.map(cleanItem).filter(Boolean).sort((x, y) => y.savedAt - x.savedAt);
}

const isQuota = (e) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);

// Writes the list. When the browser is full it drops the oldest entries one
// at a time, never the one being saved, and tells the caller how many went.
// With evict false (a delete) it never drops anything: it fails instead.
function write(storage, items, keepId, evict = true) {
  if (!storage) return { ok: false, reason: 'unavailable' };
  let list = items.slice();
  let dropped = 0;
  for (;;) {
    try {
      storage.setItem(KEY, JSON.stringify({ v: 1, items: list }));
      return { ok: true, dropped };
    } catch (e) {
      if (!isQuota(e)) return { ok: false, reason: 'unavailable' };
      if (!evict) return { ok: false, reason: 'quota' };
      // items are newest first, so the oldest is last.
      let at = list.length - 1;
      while (at >= 0 && list[at].id === keepId) at -= 1;
      if (at === -1) return { ok: false, reason: 'quota' };
      list.splice(at, 1);
      dropped += 1;
    }
  }
}

let counter = 0;
export function newId(now = Date.now()) {
  counter = (counter + 1) % 1e6;
  return `r${now.toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// Whether cleanAnswers would cut any of these answers short.
export function isShortened(a) {
  const src = a && typeof a === 'object' ? a : {};
  return FIELDS.some((k) => typeof src[k] === 'string' && src[k].length > MAX_FIELD);
}

// Saves answers. With an id that is already saved it replaces that entry
// (edit); without one it adds a new entry. Returns { ok, item, dropped,
// shortened } or
// { ok: false, reason: 'quota' | 'unavailable' }. Past MAX_SAVED the oldest
// entries go, and dropped says how many.
export function saveRequest(storage, answers, { id, now = Date.now() } = {}) {
  const item = { id: id || newId(now), savedAt: now, answers: cleanAnswers(answers) };
  const others = listSaved(storage).filter((i) => i.id !== item.id);
  const all = [item, ...others];
  const capped = all.slice(0, MAX_SAVED);
  const res = write(storage, capped, item.id);
  if (!res.ok) return res;
  return { ok: true, item, dropped: res.dropped + (all.length - capped.length), shortened: isShortened(answers) };
}

// A copy of a saved request as a new entry, its destination marked as a copy
// so the two can be told apart in the list.
export function duplicateRequest(storage, id, { now = Date.now() } = {}) {
  const src = listSaved(storage).find((i) => i.id === id);
  if (!src) return { ok: false, reason: 'missing' };
  const answers = { ...src.answers, destination: `${src.answers.destination.trim() || 'Somewhere new'} (copy)` };
  return saveRequest(storage, answers, { now });
}

export function deleteRequest(storage, id) {
  const items = listSaved(storage);
  const rest = items.filter((i) => i.id !== id);
  if (rest.length === items.length) return { ok: false, reason: 'missing' };
  // A delete only ever removes the one entry asked for.
  return write(storage, rest, null, false);
}

// What the page says after a save, a copy or a delete.
export function statusText(res, verb = 'Saved') {
  if (res.ok) {
    const lost = res.dropped ? ` To make room, ${res.dropped === 1 ? 'the oldest saved request was' : `the ${res.dropped} oldest saved requests were`} removed.` : '';
    const cut = res.shortened ? ` An answer over ${MAX_FIELD} characters was shortened to fit.` : '';
    return `${verb} in this browser.${cut}${lost}`;
  }
  if (res.reason === 'quota') return 'This browser is out of room, so it was not saved. Delete a saved request, or copy the request text instead.';
  if (res.reason === 'missing') return 'That saved request is gone. It may have been deleted in another tab.';
  return 'This browser is not letting the page save (a private window can do this). Copy the request text instead.';
}
