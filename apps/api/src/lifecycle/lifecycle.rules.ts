/** Customer lifecycle (blueprint section 27). Pure rules: stage order, moves and event-driven advancement. */

export const STAGES = [
  'discover', 'explore', 'consult', 'qualify', 'propose', 'contract',
  'onboard', 'execute', 'approve', 'deliver', 'support', 'grow',
] as const;
export type Stage = (typeof STAGES)[number];

export const SUBJECT_TYPES = ['lead', 'client', 'contact'] as const;
export type SubjectType = (typeof SUBJECT_TYPES)[number];

export function isStage(value: unknown): value is Stage {
  return typeof value === 'string' && (STAGES as readonly string[]).includes(value);
}

export type MoveCheck = { ok: true } | { ok: false; error: string };

/**
 * Manual moves. Forward moves go one stage at a time, so nothing is skipped by accident.
 * Moving back needs a reason of at least 5 characters. A 'grow' client may return to 'propose'
 * to start a new engagement (renewal or extra services) without a reason.
 */
export function canTransition(from: Stage, to: Stage, reason?: string): MoveCheck {
  if (from === to) return { ok: false, error: 'Already at this stage' };
  if (from === 'grow' && to === 'propose') return { ok: true };
  const f = STAGES.indexOf(from);
  const t = STAGES.indexOf(to);
  if (t === f + 1) return { ok: true };
  if (t < f) {
    return reason && reason.trim().length >= 5
      ? { ok: true }
      : { ok: false, error: 'Moving back needs a reason of at least 5 characters' };
  }
  return { ok: false, error: `Cannot skip from ${from} to ${to}` };
}

/** Business events that imply a stage. Each is applied only if it moves the subject forward. */
export const EVENT_STAGE: Record<string, Stage> = {
  'lead.qualified': 'qualify',
  'quote.sent': 'propose',
  'quote.accepted': 'contract',
  'project.created': 'onboard',
  'project.started': 'execute',
  'milestone.approved': 'approve',
  'project.delivered': 'deliver',
  'ticket.opened': 'support',
  'renewal.signed': 'grow',
};

/** Returns the stage an event should move the subject to, or null if it would not move forward. */
export function forwardStageForEvent(current: Stage, event: string): Stage | null {
  const target = Object.prototype.hasOwnProperty.call(EVENT_STAGE, event) ? EVENT_STAGE[event] : undefined;
  if (!target) return null;
  return STAGES.indexOf(target) > STAGES.indexOf(current) ? target : null;
}
