/**
 * Form helpers for the budget and workflow screens. Pure, so they can be checked without a browser.
 * The constant lists mirror the API. scripts/unit-forms.ts fails if they drift.
 */

export const EXPENSE_CATEGORIES = ['software', 'hosting', 'contractors', 'travel', 'office', 'marketing', 'bank_fees', 'other'] as const;
export const WORKFLOW_TRIGGERS = [
  'lead.created', 'lead.qualified', 'quote.sent', 'quote.accepted',
  'invoice.overdue', 'invoice.paid', 'ticket.opened', 'ticket.escalated',
  'project.created', 'milestone.approved',
] as const;
export const WORKFLOW_OPS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'in'] as const;
export const WORKFLOW_ACTIONS = ['notify', 'create_task', 'send_email'] as const;

export const LIMITS = { nameMin: 2, nameMax: 120, fieldMax: 100, conditionsMax: 10, actionsMax: 20, titleMax: 200 } as const;

/** Rupees typed by a person to integer paise. Blank means zero. Returns null for anything that is not a plain amount. */
export function toPaise(text: string): number | null {
  const t = text.trim();
  if (t === '') return 0;
  if (!/^\d{1,11}(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

export function paiseToRupeesText(paise: number): string {
  return (paise / 100).toFixed(2);
}

/** Numbers and true/false become their real types, so the rule engine compares like with like. Anything else stays text. */
export function coerceValue(text: string): string | number | boolean {
  const t = text.trim();
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  if (t === 'true') return true;
  if (t === 'false') return false;
  return t;
}

export interface ConditionDraft { field: string; op: string; value: string }
export interface ActionDraft { type: string; to: string; title: string; subject: string; body: string; assignee: string }
export interface WorkflowDraft { name: string; trigger: string; conditions: ConditionDraft[]; actions: ActionDraft[] }

export type BuiltWorkflow =
  | { ok: true; name: string; definition: { trigger: string; conditions: { field: string; op: string; value: unknown }[]; actions: { type: string; params: Record<string, unknown> }[] } }
  | { ok: false; errors: string[] };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Builds the definition the API expects, and reports every problem at once so the person can fix them in one pass. */
export function buildWorkflow(d: WorkflowDraft): BuiltWorkflow {
  const errors: string[] = [];
  const name = d.name.trim();
  if (name.length < LIMITS.nameMin || name.length > LIMITS.nameMax) errors.push(`Name must be ${LIMITS.nameMin} to ${LIMITS.nameMax} characters`);
  if (!(WORKFLOW_TRIGGERS as readonly string[]).includes(d.trigger)) errors.push('Choose a trigger');
  if (d.conditions.length > LIMITS.conditionsMax) errors.push(`At most ${LIMITS.conditionsMax} conditions`);
  if (d.actions.length < 1) errors.push('Add at least one action');
  if (d.actions.length > LIMITS.actionsMax) errors.push(`At most ${LIMITS.actionsMax} actions`);

  const conditions = d.conditions.map((c, i) => {
    const n = i + 1;
    const field = c.field.trim();
    if (field.length < 1 || field.length > LIMITS.fieldMax) errors.push(`Condition ${n}: field is required`);
    if (!(WORKFLOW_OPS as readonly string[]).includes(c.op)) errors.push(`Condition ${n}: choose an operator`);
    if (c.value.trim() === '') errors.push(`Condition ${n}: value is required`);
    const value = c.op === 'in'
      ? c.value.split(',').map((s) => s.trim()).filter(Boolean).map(coerceValue)
      : coerceValue(c.value);
    if (c.op === 'in' && Array.isArray(value) && value.length === 0) errors.push(`Condition ${n}: list needs at least one value`);
    return { field, op: c.op, value };
  });

  const actions = d.actions.map((a, i) => {
    const n = i + 1;
    if (a.type === 'notify') {
      const title = a.title.trim();
      if (title.length < 2 || title.length > LIMITS.titleMax) errors.push(`Action ${n}: notification title is required`);
      return { type: 'notify', params: { to: a.to.trim() || 'owner', title } };
    }
    if (a.type === 'create_task') {
      const title = a.title.trim();
      if (title.length < 2 || title.length > LIMITS.titleMax) errors.push(`Action ${n}: task title is required`);
      const params: Record<string, unknown> = { title };
      if (a.assignee.trim()) params.assignee = a.assignee.trim();
      return { type: 'create_task', params };
    }
    if (a.type === 'send_email') {
      if (!EMAIL.test(a.to.trim())) errors.push(`Action ${n}: enter a valid recipient email`);
      if (a.subject.trim() === '') errors.push(`Action ${n}: subject is required`);
      if (a.body.trim() === '') errors.push(`Action ${n}: body is required`);
      return { type: 'send_email', params: { to: a.to.trim(), subject: a.subject.trim(), body: a.body.trim() } };
    }
    errors.push(`Action ${n}: choose an action type`);
    return { type: a.type, params: {} };
  });

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, name, definition: { trigger: d.trigger, conditions, actions } };
}
