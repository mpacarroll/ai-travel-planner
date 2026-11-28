// Wires the trip brief (brief.js) to the page: the TripDeputy link always
// carries the answers as they stand, the answers save to a file, and a saved
// file or a TripDeputy share link fills them back in. Reads and sets the form
// through the DOM only, so the page's own script needs no change.
import { briefFromForm, formFromBrief, tripDeputyLink, briefFile, readIncoming, handoffSummary, INTERESTS } from './brief.js';
import { isOn } from './flags.js';

const $ = (id) => document.getElementById(id);
const FIELDS = { destination: 'dest', when: 'when', who: 'who', budget: 'budget', constraints: 'cons' };

function readForm() {
  const out = { paceIndex: $('pace').selectedIndex, tags: [...document.querySelectorAll('#tags .chip.on')].map((c) => c.dataset.tag) };
  for (const [k, id] of Object.entries(FIELDS)) out[k] = $(id).value;
  return out;
}

function fillForm(form) {
  for (const [k, id] of Object.entries(FIELDS)) $(id).value = form[k] || '';
  $('pace').selectedIndex = form.paceIndex >= 0 ? form.paceIndex : 1;
  // Click the chips that differ, so the page's own chip state stays in step.
  const want = new Set(form.tags || []);
  for (const [label] of INTERESTS) {
    const chip = document.querySelector(`#tags .chip[data-tag="${CSS.escape(label)}"]`);
    if (chip && chip.classList.contains('on') !== want.has(label)) chip.click();
  }
  const ex = $('clear') && $('clear').closest('.ex');
  if (ex) ex.hidden = true;
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

// The hand-off card (flag handoffCard): once a request is built, the next
// step under it is TripDeputy with the destination, dates and who's going
// filled in. Same link as the one further down, so it carries the same
// answers and sends nothing. Built with textContent only.
function renderHandoff(brief, url) {
  const out = $('out');
  let card = $('td-handoff');
  if (!isOn('handoffCard') || !out || !out.classList.contains('on')) { if (card) card.remove(); return; }
  if (!card) {
    card = el('section', 'td-handoff');
    card.id = 'td-handoff';
    card.setAttribute('aria-labelledby', 'td-handoff-h');
    out.appendChild(card);
  }
  const { rows, asks } = handoffSummary(brief);
  card.replaceChildren();
  const h = el('h3', '', 'Want TripDeputy to keep this trip?');
  h.id = 'td-handoff-h';
  card.appendChild(h);
  if (rows.length) {
    card.appendChild(el('p', '', 'It opens with these already filled in:'));
    const dl = el('dl', 'td-filled');
    for (const [k, v] of rows) { dl.appendChild(el('dt', '', k)); dl.appendChild(el('dd', '', v)); }
    card.appendChild(dl);
  }
  if (asks.length) card.appendChild(el('p', 'hint', `It will ask for ${asks.length === 1 ? asks[0] : `${asks.slice(0, -1).join(', ')} and ${asks[asks.length - 1]}`} there.`));
  const go = el('a', 'btn td-go', 'Open it in TripDeputy');
  go.id = 'td-handoff-go';
  go.href = url;
  go.rel = 'noopener';
  card.appendChild(go);
  card.appendChild(el('p', 'hint', 'Your answers ride inside the link, after the #, which browsers do not send to any server. TripDeputy\'s free planner keeps the trip in your browser, with no account.'));
}

function refresh() {
  const brief = briefFromForm(readForm());
  const { url, notes } = tripDeputyLink(brief);
  renderHandoff(brief, url);
  $('td-open').href = url;
  $('td-notes').innerHTML = '';
  for (const n of notes) {
    const li = document.createElement('li');
    li.textContent = n;
    $('td-notes').appendChild(li);
  }
}

function say(text, kind) {
  const el = $('brief-status');
  el.textContent = text;
  el.dataset.kind = kind || '';
}

function load(text, from) {
  try {
    const { brief, notes } = readIncoming(text);
    fillForm(formFromBrief(brief));
    refresh();
    $('go').click();
    say([`Filled in from ${from}.`, ...notes].join(' '), 'ok');
  } catch (err) {
    say(err.message, 'error');
  }
}

// The link follows every change to the answers, including the chips and
// the Clear button, which change the form without input events. Their own
// handlers run on the button before the click bubbles here, so the form is
// already changed when this reads it.
const panel = $('trip');
panel.addEventListener('input', refresh);
panel.addEventListener('change', refresh);
panel.addEventListener('click', refresh);
$('td-open').addEventListener('focus', refresh);
$('td-open').addEventListener('mousedown', refresh);

$('brief-save').addEventListener('click', () => {
  const brief = briefFromForm(readForm());
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([briefFile(brief)], { type: 'application/json' }));
  const slug = brief.destination.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  a.download = `${slug || 'trip'}-brief.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  say('Saved. Load that file here any time to pick up where you left off.', 'ok');
});

$('brief-fill').addEventListener('click', () => load($('brief-paste').value, 'the TripDeputy link'));

$('brief-file').addEventListener('change', async () => {
  const f = $('brief-file').files[0];
  $('brief-file').value = '';
  if (!f) return;
  if (f.size > 64 * 1024) { say('That file is too big to be a trip brief.', 'error'); return; }
  load(await f.text(), f.name);
});

// A TripDeputy link opened straight onto this page (#trip=...) fills it in.
if (/[#&]trip=/.test(location.hash)) load(location.hash, 'the TripDeputy link');

refresh();
