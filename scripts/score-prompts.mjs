// Score the prompt builder before and after quality improvements (hq#1909).
// Evaluates 30 varied requests across six categories on three pillars:
// 1. Includes constraints
// 2. No invented facts
// 3. Clear output format
//
// Usage: node scripts/score-prompts.mjs

import { EVAL_REQUESTS, EVAL_CATEGORIES } from '../tests/eval-requests.mjs';
import { scoreSuite } from '../tests/eval-checks.mjs';
import { buildPrompt } from '../tool/prompt.js';

function pad(str, len, align = 'left') {
  const s = String(str);
  if (s.length >= len) return s;
  const spaces = ' '.repeat(len - s.length);
  return align === 'right' ? spaces + s : s + spaces;
}

export function generateScoreReport() {
  const before = scoreSuite(EVAL_REQUESTS, (a) => buildPrompt(a));
  const after = scoreSuite(EVAL_REQUESTS, (a) => buildPrompt(a, 'en', { quality: true }));

  const rows = [];
  rows.push('');
  rows.push('Prompt Quality Evaluation: Before vs After Scores (hq#1909)');
  rows.push('='.repeat(78));
  rows.push(
    pad('Category', 16)
    + pad('Before (Req)', 14, 'right')
    + pad('Before (%)', 13, 'right')
    + pad('After (Req)', 14, 'right')
    + pad('After (%)', 12, 'right')
    + pad('Delta', 9, 'right'),
  );
  rows.push('-'.repeat(78));

  for (const cat of EVAL_CATEGORIES) {
    const b = before.byCategory[cat];
    const a = after.byCategory[cat];
    const bReqStr = `${b.passed}/${b.total}`;
    const aReqStr = `${a.passed}/${a.total}`;
    const bPct = Math.round((b.checksPassed / b.checksTotal) * 100);
    const aPct = Math.round((a.checksPassed / a.checksTotal) * 100);
    const delta = `+${aPct - bPct}%`;

    rows.push(
      pad(cat, 16)
      + pad(bReqStr, 14, 'right')
      + pad(`${bPct}%`, 13, 'right')
      + pad(aReqStr, 14, 'right')
      + pad(`${aPct}%`, 12, 'right')
      + pad(delta, 9, 'right'),
    );
  }

  rows.push('-'.repeat(78));
  const totalBReq = `${before.totalPassed}/${before.totalRequests}`;
  const totalAReq = `${after.totalPassed}/${after.totalRequests}`;
  const totalDelta = `+${after.checksRatePercent - before.checksRatePercent}%`;

  rows.push(
    pad('Total (30 reqs)', 16)
    + pad(totalBReq, 14, 'right')
    + pad(`${before.checksRatePercent}%`, 13, 'right')
    + pad(totalAReq, 14, 'right')
    + pad(`${after.checksRatePercent}%`, 12, 'right')
    + pad(totalDelta, 9, 'right'),
  );
  rows.push('='.repeat(78));
  rows.push('');

  // Pillar breakdown
  rows.push('Pillar Breakdown (270 total check points):');
  rows.push('-'.repeat(60));

  const pillars = [
    { key: 'includes_constraints', label: '1. Includes constraints' },
    { key: 'no_invented_facts', label: '2. No invented facts' },
    { key: 'clear_output_format', label: '3. Clear output format' },
  ];

  for (const p of pillars) {
    const bCount = before.results.reduce((sum, r) => sum + r.subChecks.filter((c) => c.pillar === p.key && c.pass).length, 0);
    const aCount = after.results.reduce((sum, r) => sum + r.subChecks.filter((c) => c.pillar === p.key && c.pass).length, 0);
    const maxCount = before.results.reduce((sum, r) => sum + r.subChecks.filter((c) => c.pillar === p.key).length, 0);
    const bPct = Math.round((bCount / maxCount) * 100);
    const aPct = Math.round((aCount / maxCount) * 100);
    rows.push(
      pad(p.label, 28)
      + pad(`Before: ${bCount}/${maxCount} (${bPct}%)`, 22)
      + pad(`After: ${aCount}/${maxCount} (${aPct}%)`, 20),
    );
  }
  rows.push('-'.repeat(60));
  rows.push('');

  return {
    reportText: rows.join('\n'),
    before,
    after,
  };
}

if (process.argv[1] && process.argv[1].endsWith('score-prompts.mjs')) {
  const { reportText } = generateScoreReport();
  console.log(reportText);
}
