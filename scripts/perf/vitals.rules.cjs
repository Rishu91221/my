/**
 * Section 30: Core Web Vitals budgets, evaluated on real-user samples (p75, the same percentile Google uses).
 * Pure: no I/O. The CLI in check-web-vitals.cjs reads the file and sets the exit code.
 */

const BUDGETS = {
  LCP: { max: 2500, strict: false, unit: 'ms' }, // LCP <= 2.5 s
  INP: { max: 200, strict: true, unit: 'ms' }, // INP under 200 ms
  CLS: { max: 0.1, strict: false, unit: '' }, // CLS <= 0.1
};

/** Below this many samples a metric is "insufficient" and never passes or fails on its own. */
const MIN_SAMPLES = 30;

/** Nearest-rank 75th percentile. Returns null for an empty list. */
function p75(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(0.75 * sorted.length) - 1];
}

/**
 * samples: [{ metric: 'LCP' | 'INP' | 'CLS', value: number }]. Bad rows (wrong metric, non-numeric or
 * negative value) are ignored, not counted.
 */
function evaluateVitals(samples, { minSamples = MIN_SAMPLES } = {}) {
  const result = {};
  for (const [metric, budget] of Object.entries(BUDGETS)) {
    const values = (Array.isArray(samples) ? samples : [])
      .filter((s) => s && s.metric === metric && Number.isFinite(s.value) && s.value >= 0)
      .map((s) => s.value);
    if (values.length < minSamples) {
      result[metric] = { status: 'insufficient', samples: values.length, p75: null, budget: budget.max };
      continue;
    }
    const value = p75(values);
    const ok = budget.strict ? value < budget.max : value <= budget.max;
    result[metric] = { status: ok ? 'pass' : 'fail', samples: values.length, p75: value, budget: budget.max };
  }
  return result;
}

/** fail beats insufficient beats pass, so a missing metric can never read as a pass. */
function overallStatus(result) {
  const statuses = Object.values(result).map((r) => r.status);
  if (statuses.includes('fail')) return 'fail';
  if (statuses.includes('insufficient')) return 'insufficient';
  return 'pass';
}

module.exports = { BUDGETS, MIN_SAMPLES, p75, evaluateVitals, overallStatus };
