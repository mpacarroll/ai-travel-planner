// Golden checks engine for prompt quality evaluation (hq#1909).
// Evaluates prompts against three core pillars:
// 1. Includes constraints (preservation, strict enforcement, category-specific guidance)
// 2. No invented facts (anti-hallucination rules, uncertainty flagging, no blank artifacts)
// 3. Clear output format (trip-tailored structure, cost breakdown, contingency and booking)

const clean = (s) => (typeof s === 'string' ? s.trim() : '');

// Evaluates a prompt against a single request.
export function checkPrompt(prompt, req) {
  const p = String(prompt || '');
  const cat = req.category;
  const subChecks = [];

  // Pillar 1: includes constraints
  // 1.1: All key constraint phrases appear in the prompt
  const constraintPhrases = req.checks?.constraintsText || [];
  const textPass = constraintPhrases.length > 0
    && constraintPhrases.every((phrase) => p.toLowerCase().includes(phrase.toLowerCase()));
  subChecks.push({
    pillar: 'includes_constraints',
    id: 'constraints_preserved',
    label: 'All specified constraints are preserved in prompt text',
    pass: Boolean(textPass),
  });

  // 1.2: Explicit directive to AI to strictly adhere to constraints
  const enforcementPass = /strictly (adhere|respect|follow)|do not suggest.*conflict|never recommend.*conflict/i.test(p);
  subChecks.push({
    pillar: 'includes_constraints',
    id: 'constraints_enforced',
    label: 'Prompt commands AI to strictly adhere to stated constraints',
    pass: Boolean(enforcementPass),
  });

  // 1.3: Category-specific constraint guidance
  let catGuidancePass = false;
  if (cat === 'accessible') {
    catGuidancePass = /step-free|elevator|accessible transit|barrier-free|wheelchair/i.test(p);
  } else if (cat === 'family') {
    catGuidancePass = /nap|stroller|kid-friendly|family-friendly|children|early dinner|playground/i.test(p);
  } else if (cat === 'tight budget') {
    catGuidancePass = /budget limit|free (attractions|admission|walking tours)|low-cost|stated cap|inexpensive/i.test(p);
  } else if (cat === 'solo') {
    catGuidancePass = /solo traveler|neighborhood safety|dining for one|safe walking|comfortable dining/i.test(p);
  } else if (cat === 'day trip') {
    catGuidancePass = /day trip window|departure.*return|time limit|back in|return by/i.test(p);
  } else if (cat === 'multi-city') {
    catGuidancePass = /between cities|intercity|nights per city|transit legs|travel time/i.test(p);
  }
  subChecks.push({
    pillar: 'includes_constraints',
    id: 'category_constraint_guidance',
    label: `Prompt carries tailored guidance for ${cat} constraints`,
    pass: Boolean(catGuidancePass),
  });

  // Pillar 2: no invented facts
  // 2.1: Explicit anti-hallucination directive
  const antiHallucinationPass = /(do not|never) invent.*(hour|price|transit|route|fact)/i.test(p)
    || /only recommend real, currently operating/i.test(p);
  subChecks.push({
    pillar: 'no_invented_facts',
    id: 'anti_hallucination_directive',
    label: 'Prompt instructs AI not to invent hours, prices, or routes',
    pass: Boolean(antiHallucinationPass),
  });

  // 2.2: Uncertainty flagging directive
  const uncertaintyPass = /flag.*(verification|uncertain|confirm)|rather than guessing/i.test(p);
  subChecks.push({
    pillar: 'no_invented_facts',
    id: 'uncertainty_flagged',
    label: 'Prompt instructs AI to flag uncertainties rather than guessing',
    pass: Boolean(uncertaintyPass),
  });

  // 2.3: No blank artifacts or corrupt values
  const noArtifactsPass = !/Pace:\s*(\n|$)/.test(p)
    && !/undefined|null|\[object/i.test(p)
    && clean(p).length > 50;
  subChecks.push({
    pillar: 'no_invented_facts',
    id: 'no_corrupt_artifacts',
    label: 'No blank pace lines or corrupt object values in prompt',
    pass: Boolean(noArtifactsPass),
  });

  // Pillar 3: clear output format
  // 3.1: Trip-tailored structure
  let structurePass = false;
  if (cat === 'day trip') {
    structurePass = /outbound and return|timed.*schedule|morning.*midday.*afternoon/i.test(p);
  } else if (cat === 'multi-city') {
    structurePass = /route overview|nights per city|intercity transit/i.test(p);
  } else {
    structurePass = /day-by-day.*(morning|afternoon|evening).*neighborhood/i.test(p);
  }
  subChecks.push({
    pillar: 'clear_output_format',
    id: 'tailored_schedule_structure',
    label: `Clear schedule structure tailored for ${cat} trips`,
    pass: Boolean(structurePass),
  });

  // 3.2: Itemized cost breakdown
  const costPass = /cost.*(breakdown|estimate|per day).*save/i.test(p);
  subChecks.push({
    pillar: 'clear_output_format',
    id: 'cost_breakdown_format',
    label: 'Cost estimates broken down by category with saving tips',
    pass: Boolean(costPass),
  });

  // 3.3: Weather contingency and advance booking timeline
  const contingencyBookingPass = /if it rains/i.test(p)
    && /book ahead|advance.*(booking|reserv)/i.test(p);
  subChecks.push({
    pillar: 'clear_output_format',
    id: 'contingency_and_booking_format',
    label: 'Weather swap and advance booking timeline specified',
    pass: Boolean(contingencyBookingPass),
  });

  const passedCount = subChecks.filter((c) => c.pass).length;
  const totalCount = subChecks.length;
  const scorePercent = Math.round((passedCount / totalCount) * 100);

  // Pillar level rollups
  const pillars = {
    includes_constraints: subChecks.filter((c) => c.pillar === 'includes_constraints').every((c) => c.pass),
    no_invented_facts: subChecks.filter((c) => c.pillar === 'no_invented_facts').every((c) => c.pass),
    clear_output_format: subChecks.filter((c) => c.pillar === 'clear_output_format').every((c) => c.pass),
  };

  return {
    requestId: req.id,
    category: cat,
    pass: passedCount === totalCount,
    passedCount,
    totalCount,
    scorePercent,
    pillars,
    subChecks,
  };
}

// Scores an entire suite of requests against a prompt builder function.
export function scoreSuite(requests, builderFn) {
  const results = requests.map((req) => {
    const prompt = builderFn(req.answers);
    return checkPrompt(prompt, req);
  });

  const byCategory = {};
  for (const r of results) {
    if (!byCategory[r.category]) {
      byCategory[r.category] = { passed: 0, total: 0, checksPassed: 0, checksTotal: 0 };
    }
    const bucket = byCategory[r.category];
    if (r.pass) bucket.passed += 1;
    bucket.total += 1;
    bucket.checksPassed += r.passedCount;
    bucket.checksTotal += r.totalCount;
  }

  const totalPassed = results.filter((r) => r.pass).length;
  const totalRequests = results.length;
  const totalChecksPassed = results.reduce((acc, r) => acc + r.passedCount, 0);
  const totalChecks = results.reduce((acc, r) => acc + r.totalCount, 0);

  return {
    results,
    byCategory,
    totalPassed,
    totalRequests,
    totalChecksPassed,
    totalChecks,
    passRatePercent: Math.round((totalPassed / totalRequests) * 100),
    checksRatePercent: Math.round((totalChecksPassed / totalChecks) * 100),
  };
}
