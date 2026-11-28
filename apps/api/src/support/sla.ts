/**
 * SLA rules for support tickets. Pure functions only, so they can be tested without a database.
 * Targets are in hours from ticket creation (or from a priority change).
 */

export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const CATEGORIES = ['general', 'billing', 'bug', 'feature', 'access', 'project'] as const;
export const TICKET_STATUSES = ['open', 'pending', 'resolved', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const FIRST_RESPONSE_HOURS: Record<Priority, number> = { urgent: 1, high: 4, normal: 12, low: 48 };
export const RESOLUTION_HOURS: Record<Priority, number> = { urgent: 4, high: 24, normal: 72, low: 168 };

const HOUR_MS = 3_600_000;

export function deadlinesFor(priority: Priority, from: Date) {
  return {
    firstResponseDueAt: new Date(from.getTime() + FIRST_RESPONSE_HOURS[priority] * HOUR_MS),
    resolutionDueAt: new Date(from.getTime() + RESOLUTION_HOURS[priority] * HOUR_MS),
  };
}

export function nextPriority(priority: Priority): Priority | null {
  const i = PRIORITIES.indexOf(priority);
  return i >= 0 && i < PRIORITIES.length - 1 ? PRIORITIES[i + 1] : null;
}

export function isOpenStatus(status: string): boolean {
  return status === 'open' || status === 'pending';
}

export type SlaSubject = {
  status: string;
  priority: Priority;
  resolutionDueAt: Date;
  escalatedAt: Date | null;
  resolvedAt: Date | null;
};

/**
 * An open ticket past its resolution deadline is raised one level and given a fresh clock.
 * Urgent tickets cannot go higher, so they are never returned here.
 */
export function escalationFor(ticket: SlaSubject, now: Date): { priority: Priority; resolutionDueAt: Date } | null {
  if (!isOpenStatus(ticket.status)) return null;
  if (ticket.resolutionDueAt.getTime() > now.getTime()) return null;
  const next = nextPriority(ticket.priority);
  if (!next) return null;
  return { priority: next, resolutionDueAt: new Date(now.getTime() + RESOLUTION_HOURS[next] * HOUR_MS) };
}

/** True if the ticket has ever missed its resolution target: escalated, resolved late, or open past due. */
export function wasResolutionBreached(ticket: SlaSubject, now: Date): boolean {
  if (ticket.escalatedAt) return true;
  if (ticket.resolvedAt) return ticket.resolvedAt.getTime() > ticket.resolutionDueAt.getTime();
  return isOpenStatus(ticket.status) && ticket.resolutionDueAt.getTime() < now.getTime();
}

/** Traffic-light state for the queue: breached, at_risk (under a quarter of the time left), or on_track. */
export function slaState(ticket: SlaSubject, createdAt: Date, now: Date): 'breached' | 'at_risk' | 'on_track' | 'done' {
  if (!isOpenStatus(ticket.status)) return 'done';
  if (wasResolutionBreached(ticket, now)) return 'breached';
  const total = ticket.resolutionDueAt.getTime() - createdAt.getTime();
  const left = ticket.resolutionDueAt.getTime() - now.getTime();
  return total > 0 && left / total < 0.25 ? 'at_risk' : 'on_track';
}

export function generateSurveyToken(bytes: Buffer): string {
  return bytes.toString('base64url');
}
