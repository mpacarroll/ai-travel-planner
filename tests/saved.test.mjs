// Saved requests (tool/saved.js, hq#1763): save, edit, duplicate, delete, the
// 20-entry cap, a browser that is full, blocked or holding corrupt data, and
// the flag that keeps it all off the live site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  KEY, MAX_SAVED, MAX_FIELD, cleanAnswers, titleOf, listSaved, saveRequest,
  duplicateRequest, deleteRequest, statusText, newId,
} from '../tool/saved.js';
import { SAVED_ON, savedOn } from '../tool/flags.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// A Storage stand-in. quotaBytes caps what setItem accepts, the way a full
// browser does; blocked makes every call throw, the way a locked-down
// private window can.
function fakeStorage({ quotaBytes = Infinity, blocked = false, quotaError = { name: 'QuotaExceededError', code: 22 } } = {}) {
  const map = new Map();
  return {
    map,
    writes: 0,
    getItem(k) { if (blocked) throw new Error('SecurityError'); return map.has(k) ? map.get(k) : null; },
    setItem(k, v) {
      if (blocked) throw new Error('SecurityError');
      if (String(v).length > quotaBytes) { const e = new Error('full'); Object.assign(e, quotaError); throw e; }
      this.writes += 1;
      map.set(k, String(v));
    },
  };
}

const LISBON = {
  destination: 'Lisbon, Portugal', when: '5 days in late May', who: 'me + partner', budget: '~$2,000',
  pace: 'Balanced: see the highlights without a death march', interests: ['Food & markets'], constraints: 'vegetarian',
  language: 'en',
};

test('a saved request comes back with every answer', () => {
  const s = fakeStorage();
  const r = saveRequest(s, LISBON, { now: 1000 });
  assert.equal(r.ok, true);
  assert.equal(r.dropped, 0);
  const [it] = listSaved(s);
  assert.equal(it.id, r.item.id);
  assert.deepEqual(it.answers, LISBON);
  assert.ok(JSON.parse(s.map.get(KEY)).v === 1);
});

test('the list is newest first', () => {
  const s = fakeStorage();
  saveRequest(s, { ...LISBON, destination: 'A' }, { now: 1 });
  saveRequest(s, { ...LISBON, destination: 'C' }, { now: 3 });
  saveRequest(s, { ...LISBON, destination: 'B' }, { now: 2 });
  assert.deepEqual(listSaved(s).map((i) => i.answers.destination), ['C', 'B', 'A']);
});

test('edit: saving with an existing id replaces that entry and moves it to the top', () => {
  const s = fakeStorage();
  const a = saveRequest(s, LISBON, { now: 1 }).item;
  saveRequest(s, { ...LISBON, destination: 'Porto' }, { now: 2 });
  const r = saveRequest(s, { ...LISBON, who: 'three friends' }, { id: a.id, now: 3 });
  assert.equal(r.item.id, a.id);
  const list = listSaved(s);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, a.id);
  assert.equal(list[0].answers.who, 'three friends');
});

test('duplicate makes a separate entry marked as a copy, and editing it leaves the original alone', () => {
  const s = fakeStorage();
  const a = saveRequest(s, LISBON, { now: 1 }).item;
  const d = duplicateRequest(s, a.id, { now: 2 });
  assert.equal(d.ok, true);
  assert.notEqual(d.item.id, a.id);
  assert.equal(d.item.answers.destination, 'Lisbon, Portugal (copy)');
  saveRequest(s, { ...d.item.answers, when: 'a week in June' }, { id: d.item.id, now: 3 });
  const byId = Object.fromEntries(listSaved(s).map((i) => [i.id, i.answers]));
  assert.equal(byId[a.id].when, '5 days in late May');
  assert.equal(byId[d.item.id].when, 'a week in June');
  assert.equal(duplicateRequest(s, 'nope').reason, 'missing');
  assert.equal(duplicateRequest(s, saveRequest(s, { destination: '' }, { now: 4 }).item.id, { now: 5 }).item.answers.destination, 'Somewhere new (copy)');
});

test('delete removes one entry, and a second delete says it is gone', () => {
  const s = fakeStorage();
  const a = saveRequest(s, LISBON, { now: 1 }).item;
  const b = saveRequest(s, LISBON, { now: 2 }).item;
  assert.equal(deleteRequest(s, a.id).ok, true);
  assert.deepEqual(listSaved(s).map((i) => i.id), [b.id]);
  assert.equal(deleteRequest(s, a.id).reason, 'missing');
});

test(`past ${MAX_SAVED} entries the oldest go, and the save says how many`, () => {
  const s = fakeStorage();
  for (let i = 0; i < MAX_SAVED; i += 1) assert.equal(saveRequest(s, { destination: `T${i}` }, { now: i }).dropped, 0);
  const r = saveRequest(s, { destination: 'newest' }, { now: 100 });
  assert.equal(r.dropped, 1);
  const list = listSaved(s);
  assert.equal(list.length, MAX_SAVED);
  assert.equal(list[0].answers.destination, 'newest');
  assert.ok(!list.some((i) => i.answers.destination === 'T0'));
});

test('quota: a full browser drops the oldest entries until the new one fits, never the new one', () => {
  const s = fakeStorage();
  for (let i = 0; i < 5; i += 1) saveRequest(s, { ...LISBON, destination: `Old ${i}` }, { now: i });
  const size = s.map.get(KEY).length;
  // Room for about three entries from now on.
  const tight = fakeStorage({ quotaBytes: Math.floor(size * 0.65) });
  tight.map.set(KEY, s.map.get(KEY));
  const r = saveRequest(tight, { ...LISBON, destination: 'New' }, { now: 10 });
  assert.equal(r.ok, true);
  assert.ok(r.dropped >= 1, `dropped ${r.dropped}`);
  const names = listSaved(tight).map((i) => i.answers.destination);
  assert.equal(names[0], 'New');
  // What is left is the newest of the old ones, in order.
  assert.deepEqual(names.slice(1), ['Old 4', 'Old 3', 'Old 2', 'Old 1', 'Old 0'].slice(0, names.length - 1));
  assert.match(statusText(r), /oldest saved request/);
});

test('quota: when even the new entry alone does not fit, nothing is lost and the page says so', () => {
  const s = fakeStorage();
  saveRequest(s, LISBON, { now: 1 });
  const before = s.map.get(KEY);
  const full = fakeStorage({ quotaBytes: 10 });
  full.map.set(KEY, before);
  const r = saveRequest(full, LISBON, { now: 2 });
  assert.deepEqual(r, { ok: false, reason: 'quota' });
  assert.equal(full.map.get(KEY), before);
  assert.match(statusText(r), /out of room/);
});

test("quota is recognized by Firefox's name and by the legacy codes too", () => {
  for (const quotaError of [{ name: 'NS_ERROR_DOM_QUOTA_REACHED' }, { name: 'Error', code: 22 }, { name: 'Error', code: 1014 }]) {
    const r = saveRequest(fakeStorage({ quotaBytes: 10, quotaError }), LISBON);
    assert.equal(r.reason, 'quota', JSON.stringify(quotaError));
  }
});

test('blocked or missing storage: every call reports it, none throws', () => {
  for (const s of [fakeStorage({ blocked: true }), null, undefined]) {
    assert.deepEqual(listSaved(s), []);
    assert.deepEqual(saveRequest(s, LISBON), { ok: false, reason: 'unavailable' });
    assert.equal(deleteRequest(s, 'x').reason, 'missing');
  }
  // A setItem that throws something other than quota is "unavailable".
  const odd = fakeStorage();
  odd.setItem = () => { throw new TypeError('nope'); };
  assert.deepEqual(saveRequest(odd, LISBON), { ok: false, reason: 'unavailable' });
  assert.match(statusText({ ok: false, reason: 'unavailable' }), /private window/);
});

test('corrupt or foreign data reads as an empty list, and bad entries are skipped', () => {
  const s = fakeStorage();
  for (const raw of ['{not json', 'null', '"text"', '{"items":"no"}', '[]']) {
    s.map.set(KEY, raw);
    assert.deepEqual(listSaved(s), [], raw);
  }
  s.map.set(KEY, JSON.stringify({ v: 1, items: [null, 5, { id: '' }, { id: 7 }, { id: 'ok', savedAt: 'x', answers: { destination: 9, interests: ['a', 3], language: 'klingon', extra: '<b>' } }] }));
  const [it, ...rest] = listSaved(s);
  assert.equal(rest.length, 0);
  assert.equal(it.id, 'ok');
  assert.equal(it.savedAt, 0);
  assert.deepEqual(it.answers, { destination: '', when: '', who: '', budget: '', pace: '', constraints: '', interests: ['a'], language: 'en' });
});

test('one very long answer is cut, so it cannot fill the browser on its own', () => {
  const a = cleanAnswers({ constraints: 'x'.repeat(MAX_FIELD * 3), interests: Array(40).fill('t') });
  assert.equal(a.constraints.length, MAX_FIELD);
  assert.equal(a.interests.length, 24);
  assert.deepEqual(cleanAnswers(null).interests, []);
});

test('a save that cut a long answer says so, and a short one does not', () => {
  const s = fakeStorage();
  const long = saveRequest(s, { ...LISBON, constraints: 'x'.repeat(MAX_FIELD + 1) }, { now: 1 });
  assert.equal(long.shortened, true);
  assert.match(statusText(long), /^Saved in this browser\. An answer over 500 characters was shortened to fit\.$/);
  const exact = saveRequest(s, { ...LISBON, constraints: 'x'.repeat(MAX_FIELD) }, { now: 2 });
  assert.equal(exact.shortened, false);
  assert.equal(statusText(exact), 'Saved in this browser.');
});

test('delete never removes another entry: on a full browser it fails and everything stays', () => {
  const s = fakeStorage();
  const a = saveRequest(s, LISBON, { now: 1 }).item;
  saveRequest(s, { ...LISBON, destination: 'Kyoto' }, { now: 2 });
  saveRequest(s, { ...LISBON, destination: 'Lima' }, { now: 3 });
  const before = s.map.get(KEY);
  const full = { ...s, setItem() { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; } };
  const r = deleteRequest(full, a.id);
  assert.deepEqual(r, { ok: false, reason: 'quota' });
  assert.equal(s.map.get(KEY), before);
  assert.equal(listSaved(s).length, 3);
});

test('a saved request is listed by where and when, as typed', () => {
  assert.equal(titleOf(LISBON), 'Lisbon, Portugal, 5 days in late May');
  assert.equal(titleOf({ destination: '  Kyoto ' }), 'Kyoto');
  assert.equal(titleOf({}), 'Somewhere new');
});

test('ids are unique even within one millisecond', () => {
  const ids = new Set(Array.from({ length: 200 }, () => newId(5)));
  assert.equal(ids.size, 200);
});

test('status lines for saves, copies and drops read plainly', () => {
  assert.equal(statusText({ ok: true, dropped: 0 }), 'Saved in this browser.');
  assert.equal(statusText({ ok: true, dropped: 0 }, 'Copied'), 'Copied in this browser.');
  assert.match(statusText({ ok: true, dropped: 3 }), /the 3 oldest saved requests were removed/);
  assert.match(statusText({ ok: false, reason: 'missing' }), /another tab/);
  for (const t of [statusText({ ok: true, dropped: 2 }), statusText({ ok: false, reason: 'quota' })]) {
    assert.ok(!/[—!]/.test(t));
  }
});

test('the saved section is off on the live site, and a preview turns it on with ?saved=1', () => {
  assert.equal(SAVED_ON, false);
  assert.equal(savedOn({ hostname: 'mpacarroll.github.io', search: '?saved=1' }), false);
  assert.equal(savedOn({ hostname: 'localhost', search: '' }), false);
  assert.equal(savedOn({ hostname: 'localhost', search: '?saved=1' }), true);
  assert.equal(savedOn({ hostname: 'abc123.x.pages.dev', search: '?lang=1&saved=1' }), true);
  assert.equal(savedOn({ hostname: 'x.pages.dev', search: '?saved=1' }), false, 'the bare project name is production');
  assert.equal(savedOn({ hostname: 'evilpages.dev', search: '?saved=1' }), false);
  assert.equal(savedOn(null), false);
  assert.equal(savedOn({ hostname: 'mpacarroll.github.io' }, true), true);
  const html = fs.readFileSync(path.join(root, 'tool/index.html'), 'utf8');
  assert.match(html, /<section class="saved" id="saved-wrap" aria-labelledby="saved-h" hidden>/);
  // The live page's promise stays as it was while the flag is off.
  assert.match(html, /<span id="privacy-line">Private; nothing is saved or sent\.<\/span>/);
});
