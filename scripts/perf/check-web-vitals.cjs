#!/usr/bin/env node
/**
 * Usage: node scripts/perf/check-web-vitals.cjs <samples.json>
 * samples.json is an array of { "metric": "LCP" | "INP" | "CLS", "value": number } from real-user telemetry.
 * Exit codes: 0 all budgets pass, 1 a budget is breached, 2 not enough samples to decide.
 */
const fs = require('node:fs');
const { evaluateVitals, overallStatus } = require('./vitals.rules.cjs');

const file = process.argv[2];
if (!file) {
  console.error('usage: check-web-vitals.cjs <samples.json>');
  process.exit(2);
}
const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const samples = Array.isArray(raw) ? raw : raw.samples;
const result = evaluateVitals(samples);
for (const [metric, r] of Object.entries(result)) {
  const shown = r.p75 === null ? 'n/a' : r.p75;
  console.log(`${metric.padEnd(4)} ${r.status.padEnd(12)} p75=${shown} budget=${r.budget} samples=${r.samples}`);
}
const overall = overallStatus(result);
console.log(`overall: ${overall}`);
process.exit({ pass: 0, fail: 1, insufficient: 2 }[overall]);
