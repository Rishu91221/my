/** Workflow engine (blueprint section 17). Pure rules: validation, retry policy and step execution. */
import { Condition, OPS } from '../common/conditions';

export const TRIGGERS = [
  'lead.created', 'lead.qualified', 'quote.sent', 'quote.accepted',
  'invoice.overdue', 'invoice.paid', 'ticket.opened', 'ticket.escalated',
  'project.created', 'milestone.approved',
] as const;

export const ACTION_TYPES = ['notify', 'create_task', 'send_email'] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export interface Action {
  type: ActionType;
  params: Record<string, unknown>;
}

export interface WorkflowDef {
  trigger: string;
  conditions: Condition[];
  actions: Action[];
}

export const MAX_CONDITIONS = 10;
export const MAX_ACTIONS = 20;
export const MAX_ATTEMPTS = 5;

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function fail<T>(error: string): Result<T> {
  return { ok: false, error };
}

export function validateDefinition(input: unknown): Result<WorkflowDef> {
  if (!input || typeof input !== 'object') return fail('Definition must be an object');
  const d = input as Record<string, unknown>;
  if (typeof d.trigger !== 'string' || !(TRIGGERS as readonly string[]).includes(d.trigger)) {
    return fail('Unknown trigger');
  }
  if (!Array.isArray(d.conditions) || d.conditions.length > MAX_CONDITIONS) {
    return fail(`Conditions must be a list of at most ${MAX_CONDITIONS}`);
  }
  for (const c of d.conditions as unknown[]) {
    if (!c || typeof c !== 'object') return fail('Each condition must be an object');
    const cond = c as Record<string, unknown>;
    if (typeof cond.field !== 'string' || cond.field.length < 1 || cond.field.length > 100) return fail('Condition field is invalid');
    if (typeof cond.op !== 'string' || !(OPS as readonly string[]).includes(cond.op)) return fail('Unknown condition operator');
  }
  if (!Array.isArray(d.actions) || d.actions.length < 1 || d.actions.length > MAX_ACTIONS) {
    return fail(`Actions must be a list of 1 to ${MAX_ACTIONS}`);
  }
  for (const a of d.actions as unknown[]) {
    if (!a || typeof a !== 'object') return fail('Each action must be an object');
    const action = a as Record<string, unknown>;
    if (typeof action.type !== 'string' || !(ACTION_TYPES as readonly string[]).includes(action.type)) return fail('Unknown action type');
    if (!action.params || typeof action.params !== 'object' || Array.isArray(action.params)) return fail('Action params must be an object');
  }
  return {
    ok: true,
    value: { trigger: d.trigger, conditions: d.conditions as Condition[], actions: d.actions as Action[] },
  };
}

/** Idempotency key: the same event never starts the same workflow twice. */
export function runKey(workflowId: number, eventId: string): string {
  return `${workflowId}:${eventId}`;
}

export interface StepState {
  index: number;
  type: ActionType;
  status: 'pending' | 'done' | 'failed';
  attempts: number;
  error?: string;
}

export type RunOutcome = { status: 'completed' } | { status: 'retry'; delayMs: number } | { status: 'failed' };

/** Exponential backoff: 1 min, 2 min, 4 min, 8 min, capped at 1 hour. attempt is 1-based. */
export function retryDelayMs(attempt: number): number {
  return Math.min(60_000 * 2 ** Math.max(0, attempt - 1), 3_600_000);
}

export function initialSteps(actions: Action[]): StepState[] {
  return actions.map((a, index) => ({ index, type: a.type, status: 'pending', attempts: 0 }));
}

/**
 * Runs pending steps in order. Stops at the first failure: the run either retries later
 * (with backoff) or is marked failed once MAX_ATTEMPTS is reached. Completed steps are never re-run.
 */
export async function runSteps(
  steps: StepState[],
  run: (step: StepState) => Promise<{ ok: boolean; error?: string }>,
): Promise<{ steps: StepState[]; outcome: RunOutcome }> {
  for (const step of steps) {
    if (step.status !== 'pending') continue;
    step.attempts += 1;
    const res = await run(step);
    if (res.ok) {
      step.status = 'done';
      step.error = undefined;
      continue;
    }
    step.error = res.error ?? 'unknown error';
    if (step.attempts >= MAX_ATTEMPTS) {
      step.status = 'failed';
      return { steps, outcome: { status: 'failed' } };
    }
    return { steps, outcome: { status: 'retry', delayMs: retryDelayMs(step.attempts) } };
  }
  return { steps, outcome: { status: 'completed' } };
}
