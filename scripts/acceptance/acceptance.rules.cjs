/**
 * Section 32 rules: validates the checklist and summarises results. Pure: no I/O.
 * A manual item is never counted as verified. Only a command or integration item that actually passed is.
 */
const KINDS = ['command', 'integration', 'manual'];

function validateChecklist(checklist) {
  const errors = [];
  const items = Array.isArray(checklist?.items) ? checklist.items : null;
  if (!items) return ['items must be an array'];
  if (items.length !== 30) errors.push(`expected 30 items, found ${items.length}`);
  const ids = new Set();
  for (const item of items) {
    if (ids.has(item.id)) errors.push(`duplicate id ${item.id}`);
    ids.add(item.id);
    if (!item.title) errors.push(`item ${item.id} has no title`);
    const e = item.evidence;
    if (!e || !KINDS.includes(e.kind)) {
      errors.push(`item ${item.id} has no valid evidence kind`);
      continue;
    }
    if (e.kind !== 'manual' && !e.cmd) errors.push(`item ${item.id} needs a cmd`);
    if (e.kind === 'manual' && !e.note) errors.push(`item ${item.id} needs a note explaining the sign-off`);
  }
  return errors;
}

/** results: [{ id, status }] where status is pass, fail, not_run or manual. */
function summarize(results, total = 30) {
  const counts = { pass: 0, fail: 0, not_run: 0, manual: 0 };
  for (const r of results) if (r.status in counts) counts[r.status] += 1;
  return {
    total,
    verified: counts.pass,
    ...counts,
    done: counts.pass === total,
  };
}

module.exports = { KINDS, validateChecklist, summarize };
