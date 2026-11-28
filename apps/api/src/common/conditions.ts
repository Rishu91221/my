/** Shared rule matcher used by workflows and marketing segments. Pure: no I/O. */

export const OPS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'in'] as const;
export type Op = (typeof OPS)[number];

export interface Condition {
  field: string; // dotted path, e.g. "lead.score" or "company.industry"
  op: Op;
  value: unknown;
}

export function getField(data: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc !== null && typeof acc === 'object') return (acc as Record<string, unknown>)[key];
    return undefined;
  }, data);
}

export function compare(actual: unknown, op: Op, expected: unknown): boolean {
  switch (op) {
    case 'eq':
      return actual === expected;
    case 'neq':
      return actual !== expected;
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      // Ordering only applies to numbers. Anything else is a non-match, never a coerced guess.
      if (typeof actual !== 'number' || typeof expected !== 'number') return false;
      if (op === 'gt') return actual > expected;
      if (op === 'gte') return actual >= expected;
      if (op === 'lt') return actual < expected;
      return actual <= expected;
    }
    case 'contains':
      return typeof actual === 'string' && typeof expected === 'string' && actual.toLowerCase().includes(expected.toLowerCase());
    case 'in':
      return Array.isArray(expected) && expected.includes(actual);
  }
}

/** True only when every condition holds. An empty list matches everything. */
export function matchesAll(conditions: Condition[], data: Record<string, unknown>): boolean {
  return conditions.every((c) => compare(getField(data, c.field), c.op, c.value));
}
