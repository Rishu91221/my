/**
 * Before and after values for audit events (blueprint section 22). Pure rules.
 *
 * Only the fields a change touched are stored, never the whole row, so the audit trail does not copy
 * whole documents. A single value over the cap is replaced by a short preview and marked truncated,
 * so one large edit cannot bloat the table.
 */

export const MAX_AUDIT_VALUE_BYTES = 4096;
const PREVIEW_CHARS = 500;

export type AuditValues = { before: Record<string, unknown>; after: Record<string, unknown> };

export function boundedValue(value: unknown): unknown {
  const json = JSON.stringify(value) ?? 'null';
  if (new TextEncoder().encode(json).length <= MAX_AUDIT_VALUE_BYTES) return value;
  return { truncated: true, bytes: new TextEncoder().encode(json).length, preview: json.slice(0, PREVIEW_CHARS) };
}

/** Picks the named keys from both sides. A key missing on one side is recorded as null, so a removal shows. */
export function pickChanged(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
  keys: readonly string[],
): AuditValues {
  const out: AuditValues = { before: {}, after: {} };
  for (const key of keys) {
    out.before[key] = boundedValue(before?.[key] ?? null);
    out.after[key] = boundedValue(after?.[key] ?? null);
  }
  return out;
}
