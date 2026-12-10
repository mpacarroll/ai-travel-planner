// The trip request: seven answers in, the text a visitor pastes into any AI
// out. Pure functions with no DOM, so tests/prompt.test.mjs can pin every
// branch. The page (tool/planner.js) reads the form and renders the result.

import { languageFor, paceIn, tagIn } from './languages.js';
import { QUALITY_ON } from './flags.js';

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
// options: boolean or { quality?: boolean }. When quality is active, builds an
// improved prompt with constraint enforcement, anti-hallucination checks, and
// tailored output formats (hq#1909).
export function buildPrompt(answers = {}, language, options) {
  const isQuality = options === true || Boolean(options && options.quality) || QUALITY_ON;
  const a = answers || {};
  const interests = (Array.isArray(a.interests) ? a.interests : []).map(clean).filter(Boolean);
  const lang = languageFor(language);
  if (lang) return buildIn(lang, a, interests);
  if (isQuality) return buildQualityPrompt(a, interests);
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

// Improved prompt generator (hq#1909): strictly respects all constraints, guards against
// invented facts, and tailors the schedule structure to day trips, multi-city journeys,
// families, accessible travelers, and tight budgets.
function buildQualityPrompt(a, interests) {
  const dest = clean(a.destination) || DEFAULTS.destination;
  const when = clean(a.when) || DEFAULTS.when;
  const who = clean(a.who) || DEFAULTS.who;
  const budget = clean(a.budget) || DEFAULTS.budget;
  const pace = clean(a.pace) || 'Balanced: see the highlights without a death march';
  const ints = interests.join(', ') || DEFAULTS.interests;
  const cons = clean(a.constraints) || DEFAULTS.constraints;

  const corpus = `${dest} ${when} ${who} ${budget} ${cons}`;
  const isDayTrip = /\b(day[\s-]?trip|1[\s-]?day|single[\s-]?day|same[\s-]?day|one[\s-]?day)\b/i.test(corpus);
  const commaCount = (dest.match(/,/g) || []).length;
  const hasSplitNights = /\d+\s*nights?\s+[a-z]+.*,\s*\d+\s*nights?/i.test(cons) || /\d+\s*days?\s+[a-z]+.*,\s*\d+\s*days?/i.test(cons);
  const explicitMulti = /\b(multi[\s-]?city|intercity)\b/i.test(corpus);
  const isMultiCity = !isDayTrip && (commaCount >= 2 || hasSplitNights || explicitMulti);

  const profileCorpus = `${who} ${budget} ${cons}`;
  const isAccessible = /\b(accessible|accessibility|wheelchair|mobility|step-free|rollator|walker|elevator|disabilit|handicap|guide dog|low vision)\b/i.test(profileCorpus);
  const isFamily = /\b(kid|kids|child|children|toddler|toddlers|baby|infant|teen|teens|teenager|teenagers|family|grandparent|grandparents)\b/i.test(profileCorpus);
  const isTightBudget = /(tight[\s-]?budget|shoestring|backpack|student|cheap|strict limit|hostel|[€$£¥]\s*\d+|\b\d+\s*([€$£¥]|eur|usd|gbp))/i.test(profileCorpus);
  const isSolo = /\b(solo|just me|alone|myself|single traveler|adventurer)\b/i.test(who);

  let intro = 'You are an experienced travel planner. Build me a day-by-day itinerary.';
  if (isDayTrip) intro = 'You are an experienced travel planner. Build me a detailed day trip itinerary.';
  else if (isMultiCity) intro = 'You are an experienced travel planner. Build me a multi-city itinerary.';

  const constraintRules = [];
  if (cons && cons !== 'none') {
    constraintRules.push(`- Strictly adhere to all stated constraints: ${cons}. Do not suggest venues, activities, transit, or dining that conflict with stated constraints.`);
  }
  if (isAccessible) {
    constraintRules.push('- Verify step-free access, functioning elevators, accessible transit stations, and barrier-free routes for every recommendation.');
  }
  if (isFamily) {
    constraintRules.push('- Accommodate child nap and rest schedules, avoid over-scheduling, plan for stroller access, and ensure family-friendly dining with quick service.');
  }
  if (isTightBudget) {
    constraintRules.push('- Enforce the budget limit strictly. Emphasize free attractions, free walking tours, low-cost transit, and affordable local food within the stated cap.');
  }
  if (isSolo) {
    constraintRules.push('- Factor in neighborhood safety for solo travelers, safe walking routes after dark, and comfortable dining for one.');
  }
  if (isDayTrip) {
    constraintRules.push('- Respect departure and return time limits strictly so all stops fit within the day trip window.');
  }
  if (isMultiCity) {
    constraintRules.push('- Account for travel time between cities and allocate the right number of nights to each destination without rushing.');
  }

  const constraintBlock = constraintRules.length > 0
    ? `Constraint requirements:\n${constraintRules.join('\n')}\n\n`
    : '';

  const accuracyBlock = 'Fact checking and accuracy rules:\n'
    + '- Do not invent opening hours, ticket prices, transit routes, or travel times.\n'
    + '- Only recommend real, currently operating places.\n'
    + '- If uncertain about seasonal hours, booking windows, or transit schedules, explicitly flag them for verification rather than guessing.\n\n';

  let outputBlock = '';
  if (isDayTrip) {
    outputBlock = 'Output format:\n'
      + '1) Outbound and return transit plan with departure times, station names, and travel duration.\n'
      + '2) Timed morning, midday, and afternoon schedule grouped by neighborhood to prevent zig-zagging.\n'
      + '3) 2-3 specific meal and snack picks matching budget and party size.\n'
      + '4) Estimated total cost breakdown for transit, food, and admissions with tips to save.\n'
      + '5) One weather contingency plan ("if it rains" swap).\n'
      + '6) Advance booking checklist: what to book ahead vs what to leave flexible.\n'
      + 'Keep travel times realistic. Flag anything that needs an advance reservation, permit, or visa.';
  } else if (isMultiCity) {
    outputBlock = 'Output format:\n'
      + '1) Route overview: recommended nights per city and intercity transit legs (train or flight options, travel duration, best time of day to transfer).\n'
      + '2) Day-by-day plan for each city with morning, afternoon, and evening blocks grouped by neighborhood to prevent zig-zagging.\n'
      + '3) 2-3 specific food picks per day at the stated budget.\n'
      + '4) Daily and overall cost breakdown by category with actionable ways to save.\n'
      + '5) One "if it rains" swap per destination.\n'
      + '6) Advance booking timeline: what to book ahead vs what to keep flexible.\n'
      + 'Keep travel times realistic. Flag anything that needs an advance reservation, permit, or visa.';
  } else {
    outputBlock = 'Output format:\n'
      + "1) A day-by-day plan with morning, afternoon, and evening blocks, grouped by neighborhood so I'm not zig-zagging.\n"
      + '2) 2-3 specific food picks per day at my budget.\n'
      + '3) Cost breakdown per day by category with actionable ways to save.\n'
      + '4) One "if it rains" swap per day.\n'
      + '5) Advance booking checklist: what to book ahead vs wing it.\n'
      + 'Keep travel times realistic. Flag anything that needs an advance reservation, permit, or visa.';
  }

  return `${intro}\n\n`
    + `Destination: ${dest}\n`
    + `Dates/length: ${when}\n`
    + `Travelers: ${who}\n`
    + `Budget: ${budget}\n`
    + `Pace: ${pace}\n`
    + `Interests: ${ints}\n`
    + `Constraints: ${cons}\n\n`
    + constraintBlock
    + accuracyBlock
    + outputBlock;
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
