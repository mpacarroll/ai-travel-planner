// The languages the trip request can be written in (hq#1762). English is the
// request prompt.js has always built; every other language translates the
// request's own words (the instructions, the field names, the fallbacks for
// an empty field, the pace and the interest chips) and leaves whatever the
// visitor typed exactly as typed. Each ends by asking the AI to answer in
// that language, so the itinerary comes back in it too.
//
// Pure data and functions, no DOM: tests/languages.test.mjs pins each one.

// Pace options, in the order the page's <select> shows them. A pace is matched
// by its position in this list, so a translation never depends on the
// English wording being retyped.
export const PACES = [
  'Relaxed: a few things a day, lots of downtime',
  'Balanced: see the highlights without a death march',
  "Packed: maximize, I'll rest when I'm home",
];

const TAG_ORDER = [
  'Food & markets', 'History & museums', 'Nature & hikes', 'Beaches', 'Art & design', 'Nightlife',
  'Kid-friendly', 'Off the beaten path', 'Photography', 'Relaxation & spas', 'Shopping', 'Local festivals',
];

const zip = (keys, values) => Object.fromEntries(keys.map((k, i) => [k, values[i]]));

export const LANGUAGES = {
  es: {
    name: 'Español',
    intro: 'Eres un planificador de viajes con experiencia. Prepárame un itinerario día por día.',
    labels: {
      destination: 'Destino', when: 'Fechas o duración', who: 'Viajeros', budget: 'Presupuesto',
      pace: 'Ritmo', interests: 'Intereses', constraints: 'Restricciones',
    },
    defaults: {
      destination: 'ayúdame a elegir 2 o 3 opciones y explícame las ventajas y desventajas de cada una',
      when: 'flexible', who: 'solo yo', budget: 'moderado', interests: 'un poco de todo', constraints: 'ninguna',
    },
    paces: [
      'Relajado: pocas cosas al día y mucho tiempo libre',
      'Equilibrado: ver lo esencial sin una maratón agotadora',
      'Intenso: aprovechar al máximo, ya descansaré en casa',
    ],
    tags: zip(TAG_ORDER, [
      'Comida y mercados', 'Historia y museos', 'Naturaleza y senderismo', 'Playas', 'Arte y diseño', 'Vida nocturna',
      'Para niños', 'Fuera de las rutas turísticas', 'Fotografía', 'Relax y spas', 'Compras', 'Fiestas locales',
    ]),
    asks: 'Dame:',
    items: [
      'Un plan día por día con mañana, tarde y noche, agrupado por barrio para no ir de un lado a otro.',
      '2 o 3 sitios concretos para comer cada día, dentro de mi presupuesto.',
      'Costo aproximado por día y cómo ahorrar.',
      'Una alternativa "si llueve" para cada día.',
      'Qué reservar con anticipación y qué dejar para el momento.',
    ],
    closing: 'Sé realista con los tiempos de traslado. Señala todo lo que necesite reserva o visa.',
    answerIn: 'Escribe toda tu respuesta en español.',
  },
  fr: {
    name: 'Français',
    intro: 'Tu es un organisateur de voyages expérimenté. Prépare-moi un itinéraire jour par jour.',
    labels: {
      destination: 'Destination', when: 'Dates ou durée', who: 'Voyageurs', budget: 'Budget',
      pace: 'Rythme', interests: "Centres d'intérêt", constraints: 'Contraintes',
    },
    defaults: {
      destination: 'aide-moi à choisir 2 ou 3 options et explique les avantages et inconvénients de chacune',
      when: 'flexibles', who: 'juste moi', budget: 'moyen', interests: 'un peu de tout', constraints: 'aucune',
    },
    paces: [
      'Détendu : quelques activités par jour, beaucoup de temps libre',
      "Équilibré : voir l'essentiel sans s'épuiser",
      'Intense : en faire un maximum, je me reposerai en rentrant',
    ],
    tags: zip(TAG_ORDER, [
      'Gastronomie et marchés', 'Histoire et musées', 'Nature et randonnées', 'Plages', 'Art et design', 'Vie nocturne',
      'Adapté aux enfants', 'Hors des sentiers battus', 'Photographie', 'Détente et spas', 'Shopping', 'Fêtes locales',
    ]),
    asks: 'Donne-moi :',
    items: [
      'Un programme jour par jour (matin, après-midi, soir), regroupé par quartier pour éviter les allers-retours.',
      '2 ou 3 adresses précises pour manger chaque jour, adaptées à mon budget.',
      'Le coût approximatif par jour et des astuces pour économiser.',
      "Une option « s'il pleut » pour chaque jour.",
      "Ce qu'il faut réserver à l'avance et ce qui peut attendre.",
    ],
    closing: 'Reste réaliste sur les temps de trajet. Signale tout ce qui demande une réservation ou un visa.',
    answerIn: 'Rédige toute ta réponse en français.',
    // French sets a space before a colon.
    sep: ' : ',
  },
  de: {
    name: 'Deutsch',
    intro: 'Du bist ein erfahrener Reiseplaner. Erstelle mir einen Tag-für-Tag-Reiseplan.',
    labels: {
      destination: 'Reiseziel', when: 'Reisezeitraum oder Dauer', who: 'Reisende', budget: 'Budget',
      pace: 'Tempo', interests: 'Interessen', constraints: 'Einschränkungen',
    },
    defaults: {
      destination: 'hilf mir, 2 bis 3 Optionen auszuwählen, und erkläre jeweils die Vor- und Nachteile',
      when: 'flexibel', who: 'nur ich', budget: 'mittel', interests: 'von allem etwas', constraints: 'keine',
    },
    paces: [
      'Entspannt: ein paar Dinge am Tag, viel freie Zeit',
      'Ausgewogen: die Highlights sehen, ohne Gewaltmarsch',
      'Volles Programm: so viel wie möglich, ausruhen kann ich zu Hause',
    ],
    tags: zip(TAG_ORDER, [
      'Essen und Märkte', 'Geschichte und Museen', 'Natur und Wandern', 'Strände', 'Kunst und Design', 'Nachtleben',
      'Kinderfreundlich', 'Abseits der Touristenpfade', 'Fotografie', 'Entspannung und Spas', 'Shopping', 'Lokale Feste',
    ]),
    asks: 'Gib mir:',
    items: [
      'Einen Tag-für-Tag-Plan mit Vormittag, Nachmittag und Abend, nach Stadtvierteln gruppiert, damit ich nicht kreuz und quer fahre.',
      '2 bis 3 konkrete Tipps zum Essen pro Tag, passend zu meinem Budget.',
      'Ungefähre Kosten pro Tag und wie ich sparen kann.',
      'Eine Alternative „falls es regnet“ für jeden Tag.',
      'Was ich vorab buchen sollte und was spontan geht.',
    ],
    closing: 'Plane realistische Fahrzeiten ein. Weise auf alles hin, wofür eine Reservierung oder ein Visum nötig ist.',
    answerIn: 'Schreibe deine gesamte Antwort auf Deutsch.',
  },
};

// The codes the page offers, English first. English has no entry above
// because prompt.js builds it unchanged.
export const LANGUAGE_CODES = ['en', ...Object.keys(LANGUAGES)];

// A language code to its table, or null for English and for any code this
// file does not know (which therefore falls back to English).
export function languageFor(code) {
  const c = typeof code === 'string' ? code.trim().toLowerCase() : '';
  return Object.prototype.hasOwnProperty.call(LANGUAGES, c) ? LANGUAGES[c] : null;
}

// The pace in a language. A pace the page did not offer (only possible from
// a hand-edited saved file) is passed on as written.
export function paceIn(lang, pace) {
  const i = PACES.indexOf(pace);
  return i === -1 ? pace : lang.paces[i];
}

// An interest chip in a language; an unknown label is passed on as written.
export function tagIn(lang, tag) {
  return Object.prototype.hasOwnProperty.call(lang.tags, tag) ? lang.tags[tag] : tag;
}
