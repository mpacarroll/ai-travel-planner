// The trip request (tool/prompt.js): every field, every fallback, the
// escaping and the result markup. Coverage: npm run coverage (90% floor).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAGS, DEFAULTS, CHECKLIST, buildPrompt, escapeHtml, resultHtml, scrollOptions } from '../tool/prompt.js';
import { INTERESTS } from '../tool/brief.js';

const PACE = 'Balanced: see the highlights without a death march';
const EXAMPLE = {
  destination: 'Lisbon, Portugal',
  when: '5 days in late May',
  who: 'me + partner, no kids',
  budget: '~$2,000 excl. flights',
  pace: PACE,
  interests: ['Food & markets', 'History & museums', 'Nature & hikes'],
  constraints: 'vegetarian; one big hike; skip nightlife',
};

// The request the page built for its worked example before the builder moved
// out of the page, character for character. A change here is a change to
// what every visitor pastes into their AI.
const GOLDEN = `You are an experienced travel planner. Build me a day-by-day itinerary.

Destination: Lisbon, Portugal
Dates/length: 5 days in late May
Travelers: me + partner, no kids
Budget: ~$2,000 excl. flights
Pace: Balanced: see the highlights without a death march
Interests: Food & markets, History & museums, Nature & hikes
Constraints: vegetarian; one big hike; skip nightlife

Give me:
1) A day-by-day plan with morning/afternoon/evening, grouped by neighborhood so I'm not zig-zagging.
2) 2-3 specific food picks per day at my budget.
3) Rough cost per day and how to save.
4) One "if it rains" swap per day.
5) What to book ahead vs. wing it.
Keep it realistic on travel time. Flag anything that needs a reservation or a visa.`;

test('the worked example builds the same request the page always built', () => {
  assert.equal(buildPrompt(EXAMPLE), GOLDEN);
});

test('every blank field falls back to its default', () => {
  const p = buildPrompt({ destination: '  ', when: '', who: '\n', budget: '', pace: PACE, interests: [], constraints: '' });
  assert.match(p, new RegExp(`^Destination: ${DEFAULTS.destination}$`, 'm'));
  assert.match(p, /^Dates\/length: flexible$/m);
  assert.match(p, /^Travelers: just me$/m);
  assert.match(p, /^Budget: moderate$/m);
  assert.match(p, /^Interests: a bit of everything$/m);
  assert.match(p, /^Constraints: none$/m);
  assert.match(p, new RegExp(`^Pace: ${PACE}$`, 'm'));
});

test('missing answers, null and non-strings are treated as blank, never as text', () => {
  for (const a of [undefined, null, {}, { destination: 42, who: null, interests: 'Beaches', pace: undefined }]) {
    const p = buildPrompt(a);
    assert.match(p, /^Travelers: just me$/m);
    assert.match(p, /^Interests: a bit of everything$/m);
    assert.match(p, /^Pace: $/m);
    assert.doesNotMatch(p, /undefined|null|\[object/);
  }
});

test('answers are trimmed, and blank interests are dropped', () => {
  const p = buildPrompt({ destination: '  Kyoto \n', interests: [' Beaches ', '', '   ', 'Shopping', 7] });
  assert.match(p, /^Destination: Kyoto$/m);
  assert.match(p, /^Interests: Beaches, Shopping$/m);
});

test('the request always ends with the same five asks', () => {
  const p = buildPrompt({});
  assert.equal((p.match(/^[1-5]\) /gm) || []).length, 5);
  assert.ok(p.endsWith('Flag anything that needs a reservation or a visa.'));
});

test('the chips and the TripDeputy hand-off name the same interests', () => {
  assert.deepEqual(TAGS, INTERESTS.map(([label]) => label));
});

test('escapeHtml escapes everything markup reads, and nothing else', () => {
  assert.equal(escapeHtml(`<b>"Tom" & 'Jo'</b>`), '&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jo&#39;&lt;/b&gt;');
  assert.equal(escapeHtml('Café, 5 days'), 'Café, 5 days');
  assert.equal(escapeHtml(12), '12');
});

test('the result markup carries the escaped request, the copy button and the checklist', () => {
  const html = resultHtml(buildPrompt({ destination: '<img src=x onerror=alert(1)>', constraints: 'a &amp; b' }));
  assert.ok(!html.includes('<img'), 'typed markup must not become markup');
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('a &amp;amp; b'), 'an ampersand the visitor typed shows as typed');
  assert.match(html, /<h2 id="out-h" tabindex="-1">Paste this into any AI<\/h2>/);
  assert.match(html, /<button type="button" class="copy" id="cp">/);
  assert.match(html, /id="cp-status" role="status"/);
  assert.equal((html.match(/<li>/g) || []).length, CHECKLIST.length);
  // No skipped heading level under the page's h1, and no em dash for a buyer to read.
  assert.doesNotMatch(html, /<h[3-6]/);
  assert.doesNotMatch(html + CHECKLIST.join(''), /—/);
});

test('scrolling is instant for anyone who asked for reduced motion', () => {
  assert.deepEqual(scrollOptions(true), { behavior: 'auto', block: 'nearest' });
  assert.deepEqual(scrollOptions(false), { behavior: 'smooth', block: 'nearest' });
});
