// The page's own form: the interest chips, the Build button, the worked
// example and Clear. The request text comes from prompt.js. feeder.js loads
// after this file and reads the same form through the DOM.
import { TAGS, buildPrompt, resultHtml, scrollOptions } from './prompt.js';
import { LANGUAGES } from './languages.js';
import { languageOn } from './flags.js';

const $ = (id) => document.getElementById(id);
const tc = $('tags');
const chosen = new Set();

// Each chip is a toggle button, so its state is in aria-pressed as well as
// in its look.
function setChip(c, on) {
  c.classList.toggle('on', on);
  c.setAttribute('aria-pressed', on ? 'true' : 'false');
  if (on) chosen.add(c.dataset.tag); else chosen.delete(c.dataset.tag);
}
for (const t of TAGS) {
  const c = document.createElement('button');
  c.type = 'button';
  c.dataset.tag = t;
  c.className = 'chip';
  c.textContent = t;
  c.setAttribute('aria-pressed', 'false');
  c.onclick = () => setChip(c, !c.classList.contains('on'));
  tc.appendChild(c);
}

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function answers() {
  return {
    destination: $('dest').value,
    when: $('when').value,
    who: $('who').value,
    budget: $('budget').value,
    pace: $('pace').value,
    interests: [...chosen],
    constraints: $('cons').value,
  };
}

// The output language selector, behind its flag (tool/flags.js). While it is
// off the select stays hidden and empty, so every request is English.
const langOn = languageOn(location);
if (langOn) {
  const sel = $('lang');
  const opt = (value, text) => { const o = document.createElement('option'); o.value = value; o.lang = value; o.textContent = text; sel.appendChild(o); };
  opt('en', 'English');
  for (const [code, l] of Object.entries(LANGUAGES)) opt(code, l.name);
  $('lang-wrap').hidden = false;
  sel.onchange = () => { if ($('out').classList.contains('on')) build(true); };
}

function build(quiet) {
  const language = langOn ? $('lang').value : 'en';
  const prompt = buildPrompt(answers(), language);
  const o = $('out');
  o.innerHTML = resultHtml(prompt, language);
  o.classList.add('on');
  if (!quiet) {
    o.scrollIntoView(scrollOptions(reduceMotion()));
    // Move focus to the result so a keyboard or screen-reader user hears it.
    $('out-h').focus({ preventScroll: true });
  }
  $('cp').onclick = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      $('cp').textContent = 'Copied ✓';
      $('cp-status').textContent = 'The request is copied. Paste it into any AI.';
    } catch {
      $('cp-status').textContent = 'Your browser did not allow copying. Select the text above and copy it.';
    }
  };
}
$('go').onclick = () => build();

// Open on a worked example (the page's own placeholders) so the first view shows the result.
const EXAMPLE = { dest: 'Lisbon, Portugal', when: '5 days in late May', who: 'me + partner, no kids', budget: '~$2,000 excl. flights', cons: 'vegetarian; one big hike; skip nightlife' };
const EXAMPLE_TAGS = ['Food & markets', 'History & museums', 'Nature & hikes'];
const setTag = (t, on) => { const c = tc.querySelector(`[data-tag="${CSS.escape(t)}"]`); if (c) setChip(c, on); };
for (const k in EXAMPLE) $(k).value = EXAMPLE[k];
$('pace').selectedIndex = 1;
EXAMPLE_TAGS.forEach((t) => setTag(t, true));
build(true);
$('clear').onclick = () => {
  for (const k in EXAMPLE) $(k).value = '';
  [...chosen].forEach((t) => setTag(t, false));
  const o = $('out');
  o.classList.remove('on');
  o.innerHTML = '';
  $('clear').closest('.ex').hidden = true;
  $('dest').focus();
};
