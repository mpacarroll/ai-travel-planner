// The page's feature flags: every new surface is off in production and on
// in previews only (hq#1621). Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLAGS, isOn } from '../tool/flags.js';

test('the hand-off card ships off: production hosts never see it', () => {
  assert.equal(FLAGS.handoffCard, false);
  for (const host of ['mpacarroll.github.io', 'tools.micksfairdinkumai.com', 'example.com', 'pages.dev.example.com', ''])
    assert.equal(isOn('handoffCard', host), false, host);
});

test('previews turn it on: this machine and Cloudflare Pages branch previews', () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]', 'claude-td-handoff.ai-travel-planner.pages.dev'])
    assert.equal(isOn('handoffCard', host), true, host);
});

test('an unknown flag is off everywhere, previews included', () => {
  assert.equal(isOn('noSuchFlag', 'localhost'), false);
});
