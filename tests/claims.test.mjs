// The Trip Planner page must not make claims about TripDeputy that stopped
// being true once Plus and Pro could sync a trip to an account (hq#1800).
// The list matches the forbidden claims on the landing pages (ai-travel-
// planner#8). It checks the words a visitor reads: tags, scripts and the
// JSON-LD are stripped, because the meta and JSON-LD descriptions describe
// this free tool itself, which has no account and saves nothing anywhere.
// Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const FORBIDDEN = [
  /\bno account\b/i, /\baccounts?\b/i, /\bsign[- ]?up\b/i,
  /\bhonest driving\b/i, /\bdriving times\b/i, /\bdraft a route\b/i,
  /\bby neighborhood\b/i, /\bgroup the days\b/i,
  /\bgroup trip planner\b/i, /\bgroup trip with\b/i, /\bsees the same (trip|plan)\b/i,
  /\bsplit them among\b/i, /\bstays in your browser\b/i,
];

const visibleText = (html) => html
  .replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ');

test('the Trip Planner page makes no claim about TripDeputy that is no longer true', () => {
  const text = visibleText(fs.readFileSync(path.join(root, 'tool', 'index.html'), 'utf8'));
  for (const re of FORBIDDEN) assert.doesNotMatch(text, re, `tool/index.html: page text matches ${re}`);
});

test('the TripDeputy paragraph says it is free to start', () => {
  const text = visibleText(fs.readFileSync(path.join(root, 'tool', 'index.html'), 'utf8'));
  assert.match(text, /TripDeputy is the full version of this planner\.[^.]*\.[^.]*It is free to start\./);
});

test('the check catches the old line', () => {
  const old = '<p>TripDeputy is the full version of this planner. Free, no account, and your trip stays in your browser.</p>';
  assert.ok(FORBIDDEN.some((re) => re.test(visibleText(old))));
});
