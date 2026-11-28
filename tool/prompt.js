// The trip request: seven answers in, the text a visitor pastes into any AI
// out. Pure functions with no DOM, so tests/prompt.test.mjs can pin every
// branch. The page (tool/planner.js) reads the form and renders the result.

import { languageFor, paceIn, tagIn } from './languages.js';

// The interest chips, in the order the page shows them. brief.js maps the
// same labels to TripDeputy's interest keys; tests/prompt.test.mjs checks
// the two lists agree.
export const TAGS = [
  'Food & markets', 'History & museums', 'Nature & hikes', 'Beaches', 'Art & design', 'Nightlife',
  'Kid-friendly', 'Off the beaten path', 'Photography', 'Relaxation & spas', 'Shopping', 'Local festivals',
];

// What the request says when a field is left empty.
export const DEFAULTS = {
  destination: 'help me choose 2-3 options and explain the tradeoffs',
  when: 'flexible',
  who: 'just me',
  budget: 'moderate',
  interests: 'a bit of everything',
  constraints: 'none',
};

// The booking checklist shown under the request. It does not depend on the
// answers.
export const CHECKLIST = [
  'Passport valid 6+ months; check if you need a visa/ETA.',
  'Flights + first night booked before anything else.',
  'Download offline maps and save confirmations offline.',
  'Screenshot key addresses + confirmations for offline.',
  'Check that your phone works abroad: an eSIM or a roaming plan.',
];

const clean = (s) => (typeof s === 'string' ? s.trim() : '');

// answers: { destination, when, who, budget, pace, interests: string[], constraints }.
// Anything missing or blank falls back to DEFAULTS. pace is the select's text
// as shown; the page always has one chosen, so it has no default of its own.
// language is a code from languages.js (es, fr, de); missing, 'en' or unknown
// builds the English request, unchanged.
export function buildPrompt(answers = {}, language) {
  const a = answers || {};
  const interests = (Array.isArray(a.interests) ? a.interests : []).map(clean).filter(Boolean);
  const lang = languageFor(language);
  if (lang) return buildIn(lang, a, interests);
  return 'You are an experienced travel planner. Build me a day-by-day itinerary.\n\n'
    + `Destination: ${clean(a.destination) || DEFAULTS.destination}\n`
    + `Dates/length: ${clean(a.when) || DEFAULTS.when}\n`
    + `Travelers: ${clean(a.who) || DEFAULTS.who}\n`
    + `Budget: ${clean(a.budget) || DEFAULTS.budget}\n`
    + `Pace: ${clean(a.pace)}\n`
    + `Interests: ${interests.join(', ') || DEFAULTS.interests}\n`
    + `Constraints: ${clean(a.constraints) || DEFAULTS.constraints}\n\n`
    + 'Give me:\n'
    + "1) A day-by-day plan with morning/afternoon/evening, grouped by neighborhood so I'm not zig-zagging.\n"
    + '2) 2-3 specific food picks per day at my budget.\n'
    + '3) Rough cost per day and how to save.\n'
    + '4) One "if it rains" swap per day.\n'
    + '5) What to book ahead vs. wing it.\n'
    + 'Keep it realistic on travel time. Flag anything that needs a reservation or a visa.';
}

// The request in another language. The visitor's own words stay as typed;
// only the request's words are translated.
function buildIn(lang, a, interests) {
  const sep = lang.sep || ': ';
  const line = (k, v) => `${lang.labels[k]}${sep}${v}\n`;
  const pace = clean(a.pace);
  return `${lang.intro}\n\n`
    + line('destination', clean(a.destination) || lang.defaults.destination)
    + line('when', clean(a.when) || lang.defaults.when)
    + line('who', clean(a.who) || lang.defaults.who)
    + line('budget', clean(a.budget) || lang.defaults.budget)
    + line('pace', paceIn(lang, pace))
    + line('interests', interests.map((t) => tagIn(lang, t)).join(', ') || lang.defaults.interests)
    + line('constraints', clean(a.constraints) || lang.defaults.constraints)
    + `\n${lang.asks}\n`
    + lang.items.map((t, i) => `${i + 1}) ${t}\n`).join('')
    + `${lang.closing}\n${lang.answerIn}`;
}

// Text to put inside HTML. The request holds whatever the visitor typed, so
// every character with a meaning in markup is escaped, not only "<".
export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// The result panel's markup for a request. The heading takes focus after a
// Build press (tabindex -1), so keyboard and screen-reader users land on it.
// A request in another language is marked with its lang, so a screen reader
// reads it in that voice; English stays unmarked, as the page is English.
export function resultHtml(prompt, language) {
  const lang = languageFor(language) ? ` lang="${escapeHtml(language.trim().toLowerCase())}"` : '';
  return '<h2 id="out-h" tabindex="-1">Paste this into any AI</h2>'
    + `<pre${lang}>${escapeHtml(prompt)}</pre>`
    + '<button type="button" class="copy" id="cp">Copy the request</button>'
    + '<p class="copy-status" id="cp-status" role="status" aria-live="polite"></p>'
    + '<h2 class="sub">Booking checklist</h2>'
    + `<ul class="check">${CHECKLIST.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>`;
}

// How the result scrolls into view: never animated for someone who asked
// their system for less motion.
export function scrollOptions(reduceMotion) {
  return { behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' };
}
