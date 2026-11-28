/** CMS revisions and scheduled publishing (blueprint section 13). Pure rules. */

export const MAX_SCHEDULE_DAYS = 365;
export const MAX_PAYLOAD_BYTES = 512 * 1024;
const DAY_MS = 86_400_000;

export type Result = { ok: true } | { ok: false; error: string };

export function payloadTooLarge(data: unknown): boolean {
  return Buffer.byteLength(JSON.stringify(data) ?? '', 'utf8') > MAX_PAYLOAD_BYTES;
}

export function canSchedule(at: Date, now: Date): Result {
  const t = at.getTime();
  if (Number.isNaN(t)) return { ok: false, error: 'Invalid date' };
  if (t <= now.getTime()) return { ok: false, error: 'Schedule time must be in the future' };
  if (t - now.getTime() > MAX_SCHEDULE_DAYS * DAY_MS) return { ok: false, error: `Schedule at most ${MAX_SCHEDULE_DAYS} days ahead` };
  return { ok: true };
}

/** Only drafts and scheduled revisions can go live. Published and superseded ones are history. */
export function canPublish(status: string): boolean {
  return status === 'draft' || status === 'scheduled';
}

export function isDueForPublish(r: { status: string; scheduledAt: Date | null }, now: Date): boolean {
  return r.status === 'scheduled' && r.scheduledAt !== null && r.scheduledAt.getTime() <= now.getTime();
}

export function nextRevisionNumber(existing: number[]): number {
  return existing.length === 0 ? 1 : Math.max(...existing) + 1;
}

/** Top-level keys whose value changed. Used in the audit trail. Full snapshots live in the revision rows. */
export function changedKeys(before: Record<string, unknown> | null, after: Record<string, unknown>): string[] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after)]);
  return [...keys]
    .filter((k) => JSON.stringify(before?.[k] ?? null) !== JSON.stringify(after[k] ?? null))
    .sort();
}
