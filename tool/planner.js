// The page's own form: the interest chips, the Build button, the worked
// example and Clear. The request text comes from prompt.js. feeder.js loads
// after this file and reads the same form through the DOM.
import { TAGS, buildPrompt, resultHtml, scrollOptions } from './prompt.js';
import { LANGUAGES } from './languages.js';
import { languageOn, savedOn, qualityOn } from './flags.js';
import { listSaved, saveRequest, duplicateRequest, deleteRequest, titleOf, statusText } from './saved.js';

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
    language: langOn ? $('lang').value : 'en',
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

const qualOn = qualityOn(location);

function build(quiet) {
  const language = langOn ? $('lang').value : 'en';
  const prompt = buildPrompt(answers(), language, { quality: qualOn });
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

// Saved requests, behind their flag (tool/flags.js, hq#1763). While it is off
// the section stays hidden, nothing touches localStorage, and the page still
// says nothing is saved.
if (savedOn(location)) {
  let store = null;
  try { store = window.localStorage; } catch { store = null; }
  let editing = null;
  $('privacy-line').textContent = 'Private; nothing is sent, and anything you choose to save stays in this browser.';
  $('saved-wrap').hidden = false;
  const say = (t) => { $('saved-status').textContent = t; };

  const fill = (a) => {
    for (const [k, id] of [['destination', 'dest'], ['when', 'when'], ['who', 'who'], ['budget', 'budget'], ['constraints', 'cons']]) $(id).value = a[k];
    const opts = [...$('pace').options].map((o) => o.text);
    $('pace').selectedIndex = Math.max(0, opts.indexOf(a.pace));
    if (langOn) $('lang').value = [...$('lang').options].some((o) => o.value === a.language) ? a.language : 'en';
    const want = new Set(a.interests);
    for (const c of tc.querySelectorAll('.chip')) setChip(c, want.has(c.dataset.tag));
    $('clear').closest('.ex').hidden = true;
    // The TripDeputy link (feeder.js) follows the form's input events.
    $('dest').dispatchEvent(new Event('input', { bubbles: true }));
    build(true);
  };

  const setEditing = (id) => {
    editing = id;
    $('saved-save').textContent = id ? 'Save changes' : 'Save this request';
    $('saved-new').hidden = !id;
  };

  // render() rebuilds every button, so focus is put back by hand: on the
  // same action for the given entry, or on Save when the list is empty.
  const focusRow = (id, act) => {
    const row = [...$('saved-list').children].find((li) => li.dataset.id === id);
    (row ? row.querySelector(`button[data-act="${act}"]`) : $('saved-save')).focus();
  };

  const render = () => {
    const ul = $('saved-list');
    ul.innerHTML = '';
    for (const it of listSaved(store)) {
      const li = document.createElement('li');
      li.dataset.id = it.id;
      if (it.id === editing) li.className = 'editing';
      const title = document.createElement('span');
      title.className = 'saved-title';
      title.textContent = titleOf(it.answers);
      li.appendChild(title);
      const name = titleOf(it.answers);
      const btn = (label, aria, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.setAttribute('aria-label', `${aria} ${name}`);
        b.dataset.act = label;
        b.onclick = fn;
        li.appendChild(b);
      };
      btn('Edit', 'Edit', () => { fill(it.answers); setEditing(it.id); render(); say(`Editing ${name}. Change anything, then press Save changes.`); $('dest').focus(); });
      btn('Duplicate', 'Duplicate', () => { const r = duplicateRequest(store, it.id); render(); focusRow(it.id, 'Duplicate'); say(statusText(r, 'Copied')); });
      btn('Delete', 'Delete', () => {
        const at = [...ul.children].indexOf(li);
        const r = deleteRequest(store, it.id);
        if (r.ok && editing === it.id) setEditing(null);
        render();
        // The pressed button is gone; move focus to the entry now in its place.
        const next = ul.children[Math.min(at, ul.children.length - 1)];
        focusRow(next ? next.dataset.id : null, 'Delete');
        say(r.ok ? `Deleted ${name}.` : statusText(r));
      });
      ul.appendChild(li);
    }
  };

  $('saved-save').onclick = () => {
    const r = saveRequest(store, answers(), { id: editing || undefined });
    if (r.ok) setEditing(r.item.id);
    render();
    say(statusText(r));
  };
  $('saved-new').onclick = () => { setEditing(null); render(); say('The next save will be a new request.'); };
  // Another tab may save or delete; show its changes here too.
  window.addEventListener('storage', () => {
    // If the entry being edited was deleted elsewhere, the next save is a new one.
    if (editing && !listSaved(store).some((i) => i.id === editing)) setEditing(null);
    render();
  });
  render();
}
