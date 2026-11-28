/**
 * Before and after values for an audit row (blueprint section 22). Pure: no React, so it can be tested directly.
 * The server stores only the fields that changed, so a row lists each field from either side.
 */

export type AuditDiffRow = { field: string; before: string; after: string; changed: boolean };

const asRecord = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** Plain text for one value. Strings show as written, objects and arrays as compact JSON. */
export function formatAuditValue(value: unknown): string {
  if (value === undefined) return '—';
  if (value === null) return 'null';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

/** One row per field, sorted by field name. A field missing on one side shows as an em dash. */
export function diffAuditValues(before: unknown, after: unknown): AuditDiffRow[] {
  const b = asRecord(before);
  const a = asRecord(after);
  const fields = Array.from(new Set([...Object.keys(b), ...Object.keys(a)])).sort();
  return fields.map((field) => {
    const beforeText = formatAuditValue(b[field]);
    const afterText = formatAuditValue(a[field]);
    return { field, before: beforeText, after: afterText, changed: beforeText !== afterText };
  });
}
