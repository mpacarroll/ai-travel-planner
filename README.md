# Travel Planner — "Trip Planner"

A free, private travel-agent-in-your-browser. Answer a few questions and get a ready-to-paste request that any AI turns into a day-by-day itinerary tuned to your budget, pace, and taste — plus packing and booking checklists.

**Live:** [mpacarroll.github.io/ai-travel-planner/tool/](https://mpacarroll.github.io/ai-travel-planner/tool/) · **Tool:** `tool/index.html` (self-contained, no account, nothing saved or sent).

This is the lite free version of [TripDeputy](https://tripdeputy.com), which remembers what you send it over weeks or months and builds the full plan with calendar reminders. The tool links there for anyone who wants more.

Part of Mick Cairn's free tools — *the professionals you can't afford, made free and plain.* Always verify visas, hours, and prices before booking. Not affiliated with any employer.

## Relationship to TripDeputy (decision record, 2026-11-02)

This repository is **not deprecated and not archived**; that call is Michael's (hq#898). The
standing decision (hq, D4, 2026-10) is that it stays live as the free, no-account front door to
[TripDeputy](https://tripdeputy.com), and the cross-link at the bottom of the tool is deliberate
(operator, 2026-10-07).

What the two do, side by side, so nobody rebuilds one inside the other:

| | Trip Planner (this repo) | TripDeputy |
|---|---|---|
| Shape | One static page. Seven fields in, one pasteable prompt out, plus a packing and booking checklist | A product: saves every link, screenshot and booking email over weeks, builds the day-by-day plan, re-plans the day, reminds you what to book and when |
| Account, storage | None. Nothing saved, nothing sent | Free tier with no account, trips on your device; Plus and Pro add sync, live share links, calendar, alerts |
| The AI step | You paste the prompt into whichever assistant you already use | Runs the AI for you on Plus and Pro |
| Identity | Mick Cairn, free tools | MC AI Studio LLC, neutral brand |

Nothing here is worth porting into TripDeputy: the trip-type presets, the packing list and the
booking checklist all exist there already, and the one thing this page does that TripDeputy does
not, hand you a prompt for your own assistant, is the point of a free lite version. If that ever
changes, the port goes in as its own TripDeputy pull request, not here.

Maintenance rule: keep the page working and keep the TripDeputy link current. Do not add features;
anything new belongs in TripDeputy.

## The trip brief and the hand-off to TripDeputy (2026-11-09)

Added for the Mick hub's travel feeder (MH in Michael's 2026-11-09 build brief). It turns this page's
seven answers into a small structured brief, `tool/brief.js`, which goes three ways:

- **To TripDeputy.** The existing TripDeputy link now carries the answers. TripDeputy's planner
  already opens `https://tripdeputy.com/plan/#trip=t1.<data>` as the visitor's own trip (trip-deputy
  `src/lib/share.js`), so nothing changed there. The trip rides after the `#`, which browsers never
  send to a server, so this page still sends nothing.
- **To a file.** "Save these answers" downloads `<destination>-brief.json`; loading it fills the form.
- **Back from TripDeputy.** A TripDeputy share link, pasted or opened onto `/tool/#trip=...`, fills
  the form. What the form has no field for (saved links, notes, costs, day edits) is named as staying
  in TripDeputy.

Nothing is guessed. "5 days" is 4 nights, "a week" 7, "weekend" 2; a start date is used only when
the words give a whole date with a year. Anything vaguer ("late May") goes over as words in the
constraints, and the page says TripDeputy will start at its usual length.

Tests: `node --test tests/*.test.mjs`. `tests/brief.test.mjs` runs every link through a pinned copy
of TripDeputy's own decoder and encoder (`tests/tripdeputy/`, refreshed with
`bash tests/sync-tripdeputy.sh ../trip-deputy`), so a change to TripDeputy's link format fails here
first. `tests/page.test.mjs` drives the page in Chromium when the `playwright` package is present.

## Output language (hq#1762, 2026-11-28, off)

The request can be written in Spanish, French or German as well as English. `tool/languages.js`
holds one table per language: the instructions, the field names, the wording for an empty field,
the three paces and the twelve interest chips. Whatever the visitor typed is passed on exactly as
typed, and each request ends by asking the AI to answer in that language. English is built by
`tool/prompt.js` unchanged and stays pinned by its golden test.

The selector is behind `LANGUAGE_ON` in `tool/flags.js`, which is `false`, so the live page shows
nothing new. A preview (localhost, 127.0.0.1 or a `<branch>.<project>.pages.dev` branch preview, never the bare project name) shows it with
`?lang=1`. Tests: `tests/languages.test.mjs` (a golden per language, fallbacks, the flag),
two browser tests in `tests/page.test.mjs`, and `/tool/?lang=1` in the axe guard.

## Saved requests (hq#1763, 2026-11-28, off)

A visitor can save the answers behind a request in this browser, open one again to edit it
(Save changes replaces it), duplicate it as the start of another, and delete it. `tool/saved.js`
does the storage over `localStorage` key `tp.saved.v1`: newest first, up to 20, each answer cut at
500 characters, only known fields kept. When the browser is full it drops the oldest entries until
the new one fits and says how many went; if even that fails, or storage is blocked (some private
windows), nothing is lost and the page says to copy the text instead.

Behind `SAVED_ON` in `tool/flags.js`, `false`: the live page shows nothing, writes nothing, and
still says "Private; nothing is saved or sent." A preview shows it with `?saved=1`, and the line
becomes "nothing is sent, and anything you choose to save stays in this browser." Tests:
`tests/saved.test.mjs` (a fake storage that is full, blocked or corrupt), two browser tests, and
`/tool/?lang=1&saved=1` in the axe guard.

## Hosting on Cloudflare Pages (prepared, not switched)

`_headers` (a strict Content-Security-Policy with hashes for every inline script and style),
`_redirects` and a local Pages stand-in are ready for a later move off github.io. After editing an
inline script or style, run `node scripts/headers.mjs`. Steps and checks: [docs/hosting.md](docs/hosting.md).

## License
MIT, see [LICENSE](LICENSE).

## Tests and accessibility (2026-11-28, hq#1623)

Run `npm install` once (it fetches only `axe-core`, pinned), then `npm test`. `npm run coverage`
holds `tool/prompt.js` at 90% or more of lines, branches and functions.

- `tests/prompt.test.mjs` covers the request builder, `tool/prompt.js`, which the page's script
  (`tool/planner.js`) calls. A golden test pins the worked example's request character for
  character, so a wording change is a deliberate one.
- `tests/a11y.test.mjs` runs axe-core (WCAG 2.0, 2.1 and 2.2, A and AA) on every route at 390 and
  1280px, light and dark, in each state a visitor reaches (as opened, after Clear, the load panel
  with an error, after Build). It also checks labels, the chips' `aria-pressed`, Tab order, focus
  moving to the result after Build, the Copy status, and reduced motion. A new page goes into
  `ROUTES` there.

## Landing pages by traveler and trip (hq#1622, flag off)

25 pages for "AI trip planner for X" searches: 14 by who is going (families, toddlers, teens,
couples, honeymooners, solo, seniors, three generations, friends, students, accessible travel,
dogs, a first trip abroad, remote workers) and 11 by kind of trip (road trips, weekends, budget,
national parks, food, beach, city breaks, ski, wedding guests, day trips, bach weekends). Each
has its own title, description, tips and FAQ with FAQPage JSON-LD, a button that opens the Trip
Planner with starter answers for that trip (a `#trip=` link, so nothing is sent), a link to
TripDeputy, and four related pages. A hub at `for/` lists them all.

- Copy lives in `landing/pages.mjs`; `node scripts/build-landing.mjs` renders it.
- The flag is `landingPages` in `landing/flags.json`, **off**. Off, the build removes `for/`,
  keeps `sitemap.xml` to the home page and the tool, and empties the home page's link block.
  On (`--on`, or the flag set to true), it writes `for/`, adds all 26 URLs to the sitemap and
  links six pages and the hub from the home page. GitHub Pages serves the repo as it is, so the
  files that exist are the switch; a test fails if they disagree with the flag.
- Going live is the owner's call: set the flag to true, run the build, commit what it writes.
- Tests: `tests/landing.test.mjs` (uniqueness, copy overlap, house style, title and
  description lengths, JSON-LD, sitemap, links, flag state, and a Chromium check that the
  button fills the form and the page fits a 390px phone).
