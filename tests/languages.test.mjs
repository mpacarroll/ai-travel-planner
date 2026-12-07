// The request in Spanish, French and German (hq#1762): one golden per
// language, the fallbacks for empty fields, the visitor's words kept as typed,
// the page's pace and chip lists matching the tables, and the flag that keeps
// the selector off the live site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TAGS, buildPrompt, resultHtml } from '../tool/prompt.js';
import { LANGUAGES, LANGUAGE_CODES, PACES, languageFor, paceIn, tagIn } from '../tool/languages.js';
import { LANGUAGE_ON, languageOn, isPreviewHost } from '../tool/flags.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'tool/index.html'), 'utf8');

const EXAMPLE = {
  destination: 'Lisbon, Portugal',
  when: '5 days in late May',
  who: 'me + partner, no kids',
  budget: '~$2,000 excl. flights',
  pace: PACES[1],
  interests: ['Food & markets', 'History & museums', 'Nature & hikes'],
  constraints: 'vegetarian; one big hike; skip nightlife',
};

const GOLDEN = {
  es: `Eres un planificador de viajes con experiencia. Prepárame un itinerario día por día.

Destino: Lisbon, Portugal
Fechas o duración: 5 days in late May
Viajeros: me + partner, no kids
Presupuesto: ~$2,000 excl. flights
Ritmo: Equilibrado: ver lo esencial sin una maratón agotadora
Intereses: Comida y mercados, Historia y museos, Naturaleza y senderismo
Restricciones: vegetarian; one big hike; skip nightlife

Dame:
1) Un plan día por día con mañana, tarde y noche, agrupado por barrio para no ir de un lado a otro.
2) 2 o 3 sitios concretos para comer cada día, dentro de mi presupuesto.
3) Costo aproximado por día y cómo ahorrar.
4) Una alternativa "si llueve" para cada día.
5) Qué reservar con anticipación y qué dejar para el momento.
Sé realista con los tiempos de traslado. Señala todo lo que necesite reserva o visa.
Escribe toda tu respuesta en español.`,
  fr: `Tu es un organisateur de voyages expérimenté. Prépare-moi un itinéraire jour par jour.

Destination : Lisbon, Portugal
Dates ou durée : 5 days in late May
Voyageurs : me + partner, no kids
Budget : ~$2,000 excl. flights
Rythme : Équilibré : voir l'essentiel sans s'épuiser
Centres d'intérêt : Gastronomie et marchés, Histoire et musées, Nature et randonnées
Contraintes : vegetarian; one big hike; skip nightlife

Donne-moi :
1) Un programme jour par jour (matin, après-midi, soir), regroupé par quartier pour éviter les allers-retours.
2) 2 ou 3 adresses précises pour manger chaque jour, adaptées à mon budget.
3) Le coût approximatif par jour et des astuces pour économiser.
4) Une option « s'il pleut » pour chaque jour.
5) Ce qu'il faut réserver à l'avance et ce qui peut attendre.
Reste réaliste sur les temps de trajet. Signale tout ce qui demande une réservation ou un visa.
Rédige toute ta réponse en français.`,
  de: `Du bist ein erfahrener Reiseplaner. Erstelle mir einen Tag-für-Tag-Reiseplan.

Reiseziel: Lisbon, Portugal
Reisezeitraum oder Dauer: 5 days in late May
Reisende: me + partner, no kids
Budget: ~$2,000 excl. flights
Tempo: Ausgewogen: die Highlights sehen, ohne Gewaltmarsch
Interessen: Essen und Märkte, Geschichte und Museen, Natur und Wandern
Einschränkungen: vegetarian; one big hike; skip nightlife

Gib mir:
1) Einen Tag-für-Tag-Plan mit Vormittag, Nachmittag und Abend, nach Stadtvierteln gruppiert, damit ich nicht kreuz und quer fahre.
2) 2 bis 3 konkrete Tipps zum Essen pro Tag, passend zu meinem Budget.
3) Ungefähre Kosten pro Tag und wie ich sparen kann.
4) Eine Alternative „falls es regnet“ für jeden Tag.
5) Was ich vorab buchen sollte und was spontan geht.
Plane realistische Fahrzeiten ein. Weise auf alles hin, wofür eine Reservierung oder ein Visum nötig ist.
Schreibe deine gesamte Antwort auf Deutsch.`,
};

for (const code of ['es', 'fr', 'de']) {
  test(`${code}: the worked example builds the ${code} request, word for word`, () => {
    assert.equal(buildPrompt(EXAMPLE, code), GOLDEN[code]);
  });

  test(`${code}: every empty field falls back to that language's default`, () => {
    const l = LANGUAGES[code];
    const p = buildPrompt({ pace: PACES[0] }, code);
    const sep = l.sep || ': ';
    for (const k of ['destination', 'when', 'who', 'budget', 'interests', 'constraints']) {
      assert.ok(p.includes(`\n${l.labels[k]}${sep}${l.defaults[k]}\n`), `${code} ${k}`);
    }
    assert.ok(p.includes(`${l.labels.pace}${sep}${l.paces[0]}\n`));
    // Nothing of the English request leaks through.
    for (const en of ['Destination: ', 'just me', 'a bit of everything', 'Give me:', 'Keep it realistic']) {
      assert.ok(!p.includes(en), `${code} still says "${en}"`);
    }
  });

  test(`${code}: the visitor's words stay as typed, and the AI is asked to answer in ${code}`, () => {
    const p = buildPrompt({ ...EXAMPLE, destination: '  Kyoto <3 & Osaka  ', interests: ['Beaches', 'my own thing'] }, code);
    assert.ok(p.includes('Kyoto <3 & Osaka\n'));
    assert.ok(p.includes(`${tagIn(LANGUAGES[code], 'Beaches')}, my own thing\n`));
    assert.ok(p.endsWith(LANGUAGES[code].answerIn));
  });

  test(`${code}: the table is whole: every pace, chip and item is translated`, () => {
    const l = LANGUAGES[code];
    assert.equal(l.paces.length, PACES.length);
    assert.deepEqual(Object.keys(l.tags), TAGS);
    assert.equal(l.items.length, 5);
    for (const t of [l.intro, l.asks, l.closing, l.answerIn, ...l.items, ...l.paces, ...Object.values(l.tags)]) {
      assert.ok(t && t.trim() === t, `${code}: "${t}"`);
      assert.ok(!/[—!]/.test(t), `${code}: no em dash or exclamation point in "${t}"`);
    }
  });
}

test('English, a missing code and an unknown code all build the English request unchanged', () => {
  const en = buildPrompt(EXAMPLE);
  assert.ok(en.startsWith('You are an experienced travel planner.'));
  assert.equal(buildPrompt(EXAMPLE, 'en'), en);
  assert.equal(buildPrompt(EXAMPLE, 'xx'), en);
  assert.equal(buildPrompt(EXAMPLE, '__proto__'), en);
  assert.equal(buildPrompt(EXAMPLE, 42), en);
  assert.equal(buildPrompt(EXAMPLE, ' ES '), GOLDEN.es);
  assert.equal(languageFor('toString'), null);
});

test('a pace or chip the page never offered passes through as written', () => {
  assert.equal(paceIn(LANGUAGES.de, 'Whatever'), 'Whatever');
  assert.equal(tagIn(LANGUAGES.fr, 'constructor'), 'constructor');
  assert.ok(buildPrompt({ ...EXAMPLE, pace: 'Slow' }, 'fr').includes('Rythme : Slow\n'));
});

test("the tables' pace list is the page's, in the page's order", () => {
  const shown = [...html.match(/<select id="pace">([\s\S]*?)<\/select>/)[1].matchAll(/<option>([^<]*)<\/option>/g)]
    .map((m) => m[1].replace(/&#39;|&apos;/g, "'"));
  assert.deepEqual(shown, PACES);
});

test('the request in another language is marked with its lang; English is not', () => {
  assert.match(resultHtml(GOLDEN.de, 'de'), /<pre lang="de">/);
  assert.match(resultHtml('x', 'en'), /<pre>x<\/pre>/);
  assert.match(resultHtml('x'), /<pre>x<\/pre>/);
  assert.match(resultHtml('x', 'zz'), /<pre>x<\/pre>/);
});

test('the offered codes are English first, then each table', () => {
  assert.deepEqual(LANGUAGE_CODES, ['en', 'es', 'fr', 'de']);
});

test('the selector is off on the live site, and a preview turns it on with ?lang=1', () => {
  assert.equal(LANGUAGE_ON, false);
  assert.equal(languageOn({ hostname: 'mpacarroll.github.io', search: '?lang=1' }), false);
  assert.equal(languageOn({ hostname: 'mpacarroll.github.io', search: '' }), false);
  assert.equal(languageOn({ hostname: 'localhost', search: '' }), false);
  assert.equal(languageOn({ hostname: 'localhost', search: '?lang=1' }), true);
  assert.equal(languageOn({ hostname: '127.0.0.1', search: '?a=b&lang=1' }), true);
  assert.equal(languageOn({ hostname: 'abc123.ai-travel-planner.pages.dev', search: '?lang=1' }), true);
  assert.equal(languageOn({ hostname: 'ai-travel-planner.pages.dev', search: '?lang=1' }), false, 'the bare project name is production');
  assert.equal(languageOn({ hostname: 'evilpages.dev', search: '?lang=1' }), false);
  assert.equal(languageOn(undefined), false);
  assert.equal(languageOn({ hostname: 'mpacarroll.github.io' }, true), true);
  assert.equal(isPreviewHost('LOCALHOST'), true);
});

test('the page ships the selector hidden and empty, so the live page is English only', () => {
  assert.match(html, /<div id="lang-wrap" hidden>/);
  assert.match(html, /<select id="lang"><\/select>/);
  assert.match(html, /<label for="lang">/);
});
