// Prompt quality evaluation suite (hq#1909).
// Evaluates 30 varied requests across six categories: solo, family, accessible,
// tight budget, day trip, and multi-city against golden checks.
// Verifies constraint inclusion, grounding (no invented facts), and clear output formats.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVAL_REQUESTS, EVAL_CATEGORIES } from './eval-requests.mjs';
import { checkPrompt, scoreSuite } from './eval-checks.mjs';
import { buildPrompt } from '../tool/prompt.js';
import { QUALITY_ON, qualityOn } from '../tool/flags.js';

test('baseline prompt builder fails golden checks without quality fixes', () => {
  const baseline = scoreSuite(EVAL_REQUESTS, (a) => buildPrompt(a, 'en', { quality: false }));
  assert.equal(baseline.totalPassed, 0, 'baseline builder should fail all requests on golden checks');
  assert.equal(baseline.passRatePercent, 0);

  // Baseline fails due to missing anti-hallucination rules and constraint enforcement directives
  for (const r of baseline.results) {
    assert.equal(r.pillars.includes_constraints, false);
    assert.equal(r.pillars.no_invented_facts, false);
  }
});

test('quality prompt builder passes all 30 eval requests and all 270 golden checks', () => {
  const quality = scoreSuite(EVAL_REQUESTS, (a) => buildPrompt(a, 'en', { quality: true }));
  assert.equal(quality.totalRequests, 30);
  assert.equal(quality.totalPassed, 30);
  assert.equal(quality.totalChecks, 270);
  assert.equal(quality.totalChecksPassed, 270);
  assert.equal(quality.passRatePercent, 100);
  assert.equal(quality.checksRatePercent, 100);

  for (const cat of EVAL_CATEGORIES) {
    const bucket = quality.byCategory[cat];
    assert.ok(bucket, `missing category ${cat}`);
    assert.equal(bucket.passed, 5, `${cat} should have 5 passing requests`);
    assert.equal(bucket.total, 5, `${cat} should have 5 total requests`);
    assert.equal(bucket.checksPassed, 45, `${cat} should have 45 passing checks`);
  }
});

test('eval set covers all six categories with five requests each', () => {
  assert.equal(EVAL_REQUESTS.length, 30);
  assert.equal(EVAL_CATEGORIES.length, 6);
  for (const cat of EVAL_CATEGORIES) {
    const matching = EVAL_REQUESTS.filter((r) => r.category === cat);
    assert.equal(matching.length, 5, `category ${cat} must contain exactly 5 requests`);
  }
});

test('solo traveler prompts include neighborhood safety and solo dining guidance', () => {
  const soloRequests = EVAL_REQUESTS.filter((r) => r.category === 'solo');
  for (const req of soloRequests) {
    const p = buildPrompt(req.answers, 'en', { quality: true });
    const ev = checkPrompt(p, req);
    assert.equal(ev.pass, true, `failed solo request: ${req.id}`);
    assert.match(p, /neighborhood safety for solo travelers/i);
    assert.match(p, /comfortable dining for one/i);
  }
});

test('family traveler prompts include child rest schedules and stroller guidance', () => {
  const familyRequests = EVAL_REQUESTS.filter((r) => r.category === 'family');
  for (const req of familyRequests) {
    const p = buildPrompt(req.answers, 'en', { quality: true });
    const ev = checkPrompt(p, req);
    assert.equal(ev.pass, true, `failed family request: ${req.id}`);
    assert.match(p, /child nap and rest schedules/i);
    assert.match(p, /stroller access/i);
  }
});

test('accessible travel prompts include step-free routes and elevator checks', () => {
  const accessibleRequests = EVAL_REQUESTS.filter((r) => r.category === 'accessible');
  for (const req of accessibleRequests) {
    const p = buildPrompt(req.answers, 'en', { quality: true });
    const ev = checkPrompt(p, req);
    assert.equal(ev.pass, true, `failed accessible request: ${req.id}`);
    assert.match(p, /step-free access/i);
    assert.match(p, /functioning elevators/i);
  }
});

test('tight budget traveler prompts enforce budget limits and free attractions', () => {
  const budgetRequests = EVAL_REQUESTS.filter((r) => r.category === 'tight budget');
  for (const req of budgetRequests) {
    const p = buildPrompt(req.answers, 'en', { quality: true });
    const ev = checkPrompt(p, req);
    assert.equal(ev.pass, true, `failed tight budget request: ${req.id}`);
    assert.match(p, /enforce the budget limit strictly/i);
    assert.match(p, /free attractions/i);
  }
});

test('day trip prompts tailor single-day schedule and transit window', () => {
  const dayTripRequests = EVAL_REQUESTS.filter((r) => r.category === 'day trip');
  for (const req of dayTripRequests) {
    const p = buildPrompt(req.answers, 'en', { quality: true });
    const ev = checkPrompt(p, req);
    assert.equal(ev.pass, true, `failed day trip request: ${req.id}`);
    assert.match(p, /Build me a detailed day trip itinerary/i);
    assert.match(p, /Outbound and return transit plan/i);
    assert.match(p, /day trip window/i);
  }
});

test('multi-city prompts tailor route overview and intercity transit legs', () => {
  const multiCityRequests = EVAL_REQUESTS.filter((r) => r.category === 'multi-city');
  for (const req of multiCityRequests) {
    const p = buildPrompt(req.answers, 'en', { quality: true });
    const ev = checkPrompt(p, req);
    assert.equal(ev.pass, true, `failed multi-city request: ${req.id}`);
    assert.match(p, /Build me a multi-city itinerary/i);
    assert.match(p, /Route overview: recommended nights per city/i);
    assert.match(p, /intercity transit legs/i);
  }
});

test('QUALITY_ON flag defaults to false and qualityOn respects preview query param', () => {
  assert.equal(QUALITY_ON, false, 'feature flag must default off in production');
  assert.equal(qualityOn(null), false);
  assert.equal(qualityOn({ hostname: 'tripdeputy.com', search: '?quality=1' }), false);
  assert.equal(qualityOn({ hostname: 'localhost', search: '' }), false);
  assert.equal(qualityOn({ hostname: 'localhost', search: '?quality=1' }), true);
  assert.equal(qualityOn({ hostname: 'preview.pages.dev', search: '' }), false);
  assert.equal(qualityOn({ hostname: 'feat-preview.project.pages.dev', search: '?quality=1' }), true);
  assert.equal(qualityOn(null, true), true);
});
