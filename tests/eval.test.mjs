// Prompt quality evaluation suite (hq#1909):
// 30 varied requests across solo, family, accessible, tight budget,
// day trip, and multi-city categories. Evaluates prompt output against
// golden checks: includes constraints, no invented facts, and clear output format.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVAL_REQUESTS, EVAL_CATEGORIES } from './eval-requests.mjs';
import { checkPrompt, scoreSuite } from './eval-checks.mjs';
import { buildPrompt } from '../tool/prompt.js';
import { QUALITY_ON, qualityOn, isPreviewHost } from '../tool/flags.js';

test('QUALITY_ON defaults to false and qualityOn respects preview hosts', () => {
  assert.equal(QUALITY_ON, false);
  assert.equal(qualityOn({ hostname: 'mpacarroll.github.io', search: '?quality=1' }), false);
  assert.equal(qualityOn({ hostname: 'ai-travel-planner.pages.dev', search: '?quality=1' }), false);
  assert.equal(qualityOn({ hostname: 'localhost', search: '' }), false);
  assert.equal(qualityOn({ hostname: 'localhost', search: '?quality=1' }), true);
  assert.equal(qualityOn({ hostname: '127.0.0.1', search: '?a=1&quality=1' }), true);
  assert.equal(qualityOn({ hostname: 'branch-preview.ai-travel-planner.pages.dev', search: '?quality=1' }), true);
  assert.equal(qualityOn(undefined), false);
  assert.equal(qualityOn({ hostname: 'mpacarroll.github.io' }, true), true);
  assert.equal(isPreviewHost('localhost'), true);
});

test('eval set contains exactly 30 varied requests across six categories', () => {
  assert.equal(EVAL_REQUESTS.length, 30);
  assert.deepEqual(EVAL_CATEGORIES, ['solo', 'family', 'accessible', 'tight budget', 'day trip', 'multi-city']);
  for (const cat of EVAL_CATEGORIES) {
    const inCat = EVAL_REQUESTS.filter((r) => r.category === cat);
    assert.equal(inCat.length, 5, `expected 5 requests for category ${cat}`);
  }
});

test('baseline prompt builder fails golden checks without quality improvements', () => {
  const baseline = scoreSuite(EVAL_REQUESTS, (a) => buildPrompt(a));
  assert.equal(baseline.totalPassed, 0, 'baseline without quality enhancement must fail golden checks');
  assert.ok(baseline.checksRatePercent < 80, 'baseline check pass rate must be under 80%');
});

test('improved prompt builder passes all 30 requests and 100% of golden checks', () => {
  const improved = scoreSuite(EVAL_REQUESTS, (a) => buildPrompt(a, 'en', { quality: true }));
  assert.equal(improved.totalPassed, 30, 'all 30 requests must pass when quality is enabled');
  assert.equal(improved.totalChecksPassed, improved.totalChecks, 'all golden sub-checks must pass');
  assert.equal(improved.passRatePercent, 100);
  assert.equal(improved.checksRatePercent, 100);
});

for (const cat of EVAL_CATEGORIES) {
  test(`${cat}: all 5 requests satisfy constraints, anti-hallucination, and format`, () => {
    const requests = EVAL_REQUESTS.filter((r) => r.category === cat);
    for (const req of requests) {
      const prompt = buildPrompt(req.answers, 'en', { quality: true });
      const res = checkPrompt(prompt, req);
      assert.ok(res.pass, `${req.id} failed golden checks`);
      assert.ok(res.pillars.includes_constraints, `${req.id} failed constraints pillar`);
      assert.ok(res.pillars.no_invented_facts, `${req.id} failed no invented facts pillar`);
      assert.ok(res.pillars.clear_output_format, `${req.id} failed clear output format pillar`);

      // Golden checks specific to house style
      assert.ok(!/[—!]/.test(prompt), `${req.id} contains em dash or exclamation point`);
    }
  });
}

test('solo prompts enforce traveler safety and solo dining', () => {
  const req = EVAL_REQUESTS.find((r) => r.id === 'solo-1-tokyo');
  const prompt = buildPrompt(req.answers, 'en', { quality: true });
  assert.match(prompt, /safe walking routes/i);
  assert.match(prompt, /comfortable dining for one/i);
  assert.match(prompt, /strictly adhere to all stated constraints/i);
});

test('family prompts enforce child nap schedules and stroller access', () => {
  const req = EVAL_REQUESTS.find((r) => r.id === 'family-1-london');
  const prompt = buildPrompt(req.answers, 'en', { quality: true });
  assert.match(prompt, /child nap and rest schedules/i);
  assert.match(prompt, /stroller access/i);
  assert.match(prompt, /family-friendly dining/i);
});

test('accessible prompts enforce step-free access and transit verification', () => {
  const req = EVAL_REQUESTS.find((r) => r.id === 'accessible-1-barcelona');
  const prompt = buildPrompt(req.answers, 'en', { quality: true });
  assert.match(prompt, /step-free access/i);
  assert.match(prompt, /functioning elevators/i);
  assert.match(prompt, /barrier-free routes/i);
});

test('tight budget prompts enforce strict budget caps and free activities', () => {
  const req = EVAL_REQUESTS.find((r) => r.id === 'budget-1-budapest');
  const prompt = buildPrompt(req.answers, 'en', { quality: true });
  assert.match(prompt, /enforce the budget limit strictly/i);
  assert.match(prompt, /free attractions/i);
  assert.match(prompt, /free walking tours/i);
});

test('day trip prompts structure timed transit and hour-by-hour schedules', () => {
  const req = EVAL_REQUESTS.find((r) => r.id === 'day-trip-1-toledo');
  const prompt = buildPrompt(req.answers, 'en', { quality: true });
  assert.match(prompt, /detailed day trip itinerary/i);
  assert.match(prompt, /outbound and return transit plan/i);
  assert.match(prompt, /timed morning, midday, and afternoon schedule/i);
  assert.match(prompt, /day trip window/i);
});

test('multi-city prompts structure route overviews and transit legs', () => {
  const req = EVAL_REQUESTS.find((r) => r.id === 'multi-1-italy');
  const prompt = buildPrompt(req.answers, 'en', { quality: true });
  assert.match(prompt, /multi-city itinerary/i);
  assert.match(prompt, /route overview: recommended nights per city/i);
  assert.match(prompt, /intercity transit legs/i);
  assert.match(prompt, /day-by-day plan for each city/i);
});

test('fallback behavior when fields are missing or empty', () => {
  const p = buildPrompt({}, 'en', { quality: true });
  assert.match(p, /^Destination: help me choose 2-3 options and explain the tradeoffs$/m);
  assert.match(p, /^Dates\/length: flexible$/m);
  assert.match(p, /^Travelers: just me$/m);
  assert.match(p, /^Budget: moderate$/m);
  assert.match(p, /^Pace: Balanced: see the highlights without a death march$/m);
  assert.match(p, /^Interests: a bit of everything$/m);
  assert.match(p, /^Constraints: none$/m);
  assert.doesNotMatch(p, /Pace:\s*(\n|$)/);
  assert.doesNotMatch(p, /undefined|null|\[object/);
  assert.doesNotMatch(p, /[—!]/);
});
