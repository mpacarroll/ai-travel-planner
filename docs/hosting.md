# Hosting: ready for Cloudflare Pages (hq#1624)

The site is live on GitHub Pages at `mpacarroll.github.io/ai-travel-planner/`.
This repository now also carries what Cloudflare Pages needs to serve it, so
the move can happen later as a dashboard change. Nothing here switches DNS,
creates a Pages project or deploys anything.

## What is in the repository

- `_headers`: response headers for every path. A Content-Security-Policy
  with `default-src 'none'`, every inline `<script>`, `<style>` and
  `style="..."` allowed by its SHA-256 hash and nothing else inline, fonts and
  images from the site only, and one outside origin for `connect-src`, the
  Mick Cairn newsletter signup (`https://join.micksfairdinkumai.com`). Plus
  `nosniff`, `X-Frame-Options: DENY`, a referrer policy, a permissions policy
  that turns off camera, microphone, location, payment and USB, and HSTS
  without preload. Fonts are cached for 30 days.
- `_redirects`: `/ai-travel-planner/...` goes to the same page at the root,
  because Pages serves the site at `/`, not under the project name.
- `scripts/headers.mjs`: writes `_headers` from the pages.
- `scripts/dev-server.mjs`: a local stand-in for Pages that applies both files.

GitHub Pages builds with Jekyll, which skips files whose names start with an
underscore, so `_headers` and `_redirects` change nothing on github.io today.

## After editing a page

Any change to an inline script, a `<style>` block or a `style="..."`
attribute changes its hash. Run:

```
node scripts/headers.mjs
```

and commit `_headers` with the page. `node scripts/headers.mjs --check` and
`tests/hosting.test.mjs` fail when it is out of date. Do not add inline event
handlers (`onclick="..."`); attach them in a script. To let a page call a new
outside service, add its origin to `CONNECT_ORIGINS` in the script.

## Trying it locally

```
node scripts/dev-server.mjs 8788
curl -sI http://127.0.0.1:8788/tool/ | grep -i content-security
```

With Cloudflare's own tool (free; installs from npm, needs no account):

```
npx wrangler pages dev . --port 8788
```

Tests: `node --test tests/*.test.mjs`. The hosting test loads both pages in
Chromium through the stand-in and fails on any policy violation or console
error, then proves it would catch a page edited without rebuilding `_headers`.

## The move, when Michael decides to make it

1. Create a Pages project from this repository: framework none, build command
   empty, output directory `/`. Free plan.
2. Check the `*.pages.dev` preview: `curl -I` shows one
   Content-Security-Policy, and both pages work with no console errors.
3. Pick the address (a custom domain on Cloudflare, or the `pages.dev` name),
   then update the canonical, `og:url`, `og:image` and JSON-LD `url` in both
   pages, `sitemap.xml` and `robots.txt`, and rerun the hash script.
4. Only then change DNS, and leave the github.io site up with a link to the
   new address so old links keep working.

Steps 1, 3 and 4 are owner decisions; this repository does not do them.
