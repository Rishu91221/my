/**
 * Bug and feature requests from the public site, and support analytics (blueprint section 12). Pure rules.
 */
import { z } from 'zod';

export const FEEDBACK_TYPES = ['bug', 'feature'] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export const feedbackSchema = z.object({
  type: z.enum(FEEDBACK_TYPES),
  title: z.string().trim().min(5).max(120),
  details: z.string().trim().min(10).max(4000),
  email: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v.toLowerCase() : undefined))
    .refine((v) => v === undefined || z.string().email().safeParse(v).success, 'Enter a valid email address'),
  turnstileToken: z.string().min(1).max(2048),
});

/** The ticket body keeps the reply address next to the details, so staff can answer. */
export function feedbackBody(input: { type: FeedbackType; details: string; email?: string }): string {
  const lines = [`Type: ${input.type}`];
  if (input.email) lines.push(`Reply to: ${input.email}`);
  return `${lines.join('\n')}\n\n${input.details}`;
}

export function clampDays(raw: unknown): number {
  const n = typeof raw === 'string' ? Number(raw) : typeof raw === 'number' ? raw : NaN;
  if (!Number.isInteger(n) || n < 1) return 30;
  return Math.min(n, 365);
}

export type SlaTicket = { status: string; resolutionDueAt: Date };
export const AT_RISK_MS = 4 * 3_600_000;

/** Open tickets only: breached when past the resolution deadline, at risk when within four hours of it. */
export function slaSummary(tickets: SlaTicket[], now: Date) {
  const sla = { breached: 0, atRisk: 0, onTrack: 0 };
  for (const t of tickets) {
    if (t.status === 'resolved' || t.status === 'closed') continue;
    const left = t.resolutionDueAt.getTime() - now.getTime();
    if (left < 0) sla.breached += 1;
    else if (left <= AT_RISK_MS) sla.atRisk += 1;
    else sla.onTrack += 1;
  }
  return sla;
}

/** Mean of (to - from) in hours, one decimal. Null when there are no pairs, never zero by default. */
export function averageHours(pairs: Array<{ from: Date; to: Date }>): number | null {
  if (pairs.length === 0) return null;
  const total = pairs.reduce((sum, p) => sum + (p.to.getTime() - p.from.getTime()), 0);
  return Math.round((total / pairs.length / 3_600_000) * 10) / 10;
}

export function csatSummary(scores: number[]) {
  if (scores.length === 0) return { average: null as number | null, responses: 0 };
  const total = scores.reduce((a, b) => a + b, 0);
  return { average: Math.round((total / scores.length) * 100) / 100, responses: scores.length };
}

/** Counts each known key; values outside the list are ignored, so an unexpected status cannot break the report. */
export function countBy(values: string[], keys: readonly string[]): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const v of values) if (v in out) out[v] += 1;
  return out;
}
