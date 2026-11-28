/**
 * AI tasks for blueprint section 16: lead qualification, project brief and risk, resource recommendations,
 * analytics questions, SEO, content, report generation and support replies. Pure: each task names the facts it
 * accepts. Facts are checked, redacted and length-capped before they reach a model.
 */
import { fail, ok, Result } from '../integrations/common.rules';
import { redactPII } from './ai.rules';
import type { AiTurn } from './ai.assist.rules';

export interface TaskDef {
  system: string;
  fields: string[];
}

export const TASKS: Record<string, TaskDef> = {
  lead_qualification: {
    system: 'Assess a sales lead from the facts given. Reply with a fit score from 0 to 100 on the first line, then up to three short reasons. Do not name any person. Do not promise a price or a date.',
    fields: ['budget', 'source', 'utmSource', 'score', 'status', 'createdOn'],
  },
  project_brief: {
    system: 'Write a short project brief from the facts: where the project stands, what is due next, and what needs a decision. Do not name any person. Under 200 words.',
    fields: ['projectName', 'status', 'dueDate', 'tasksTotal', 'tasksDone', 'tasksOverdue', 'tasksBlocked', 'milestonesAwaitingApproval'],
  },
  project_risk: {
    system: 'List the delivery risks in the facts. For each give a severity (low, medium or high) and one suggested action. Reply as a short numbered list. Under 200 words.',
    fields: ['projectName', 'status', 'dueDate', 'tasksOverdue', 'tasksBlocked', 'milestonesAwaitingApproval', 'wipBlocksLast30Days'],
  },
  resource_recommendation: {
    system: 'From the open-task counts per person, suggest how to rebalance the work. Name people only as they appear in the facts. Under 150 words.',
    fields: ['projectName', 'openTasksByAssignee', 'unassignedOpenTasks'],
  },
  analytics_question: {
    system: 'Answer the question using only the metrics given. If the metrics do not answer it, say so plainly. Under 120 words.',
    fields: ['question', 'leadsLast30Days', 'quotesAcceptedCount', 'quotesAcceptedTotal'],
  },
  seo_assist: {
    system: 'Suggest a meta title under 60 characters and a meta description under 160 characters for the page text given. Reply with two lines, labelled Title and Description.',
    fields: ['pageText'],
  },
  content_assist: {
    system: 'Improve the draft for clarity and concision. Keep the meaning and every fact. Return only the revised text.',
    fields: ['draft'],
  },
  report_generation: {
    system: 'Write a short report from the data given: three key findings and one recommendation. Do not invent figures that are not in the data.',
    fields: ['purpose', 'data'],
  },
  support_reply: {
    system: 'Draft a polite reply to the customer ticket from the facts given. Do not promise a fix date or a refund. Do not name any person.',
    fields: ['subject', 'category', 'priority'],
  },
};

export const TASK_KINDS = Object.keys(TASKS);
export const MAX_FACT_CHARS = 1500;

export function isTaskKind(kind: unknown): kind is string {
  return typeof kind === 'string' && Object.prototype.hasOwnProperty.call(TASKS, kind);
}

export type FactValue = string | number | null | undefined;

/** Builds the single user message for a task, with only that task's fields, redacted and capped. */
export function buildTaskMessages(kind: string, facts: Record<string, FactValue>): Result<{ system: string; messages: AiTurn[] }> {
  if (!isTaskKind(kind)) return fail('Unknown AI task');
  const def = TASKS[kind];
  const lines: string[] = [];
  for (const field of def.fields) {
    const raw = facts[field];
    const text = raw === null || raw === undefined || raw === '' ? 'not provided' : String(raw);
    lines.push(`${field}: ${redactPII(text).slice(0, MAX_FACT_CHARS)}`);
  }
  const provided = def.fields.filter((f) => facts[f] !== null && facts[f] !== undefined && facts[f] !== '');
  if (provided.length === 0) return fail('The task needs some input first');
  return ok({ system: def.system, messages: [{ role: 'user', content: `Task: ${kind}\n${lines.join('\n')}` }] });
}

/** Counts open tasks per assignee for the resource task. Unassigned work is counted on its own. */
export function openTasksByAssignee(rows: Array<{ assignee: string | null; status: string }>): { byAssignee: string; unassigned: number } {
  const counts = new Map<string, number>();
  let unassigned = 0;
  for (const r of rows) {
    if (r.status === 'done') continue;
    if (!r.assignee) {
      unassigned++;
      continue;
    }
    counts.set(r.assignee, (counts.get(r.assignee) ?? 0) + 1);
  }
  const byAssignee = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n}: ${c}`).join('; ') || 'none';
  return { byAssignee, unassigned };
}

/** Overdue and blocked counts for a project's tasks, using today's date given as YYYY-MM-DD. */
export function taskHealth(rows: Array<{ status: string; dueDate: string | null }>, today: string): { total: number; done: number; overdue: number; blocked: number } {
  let done = 0;
  let overdue = 0;
  let blocked = 0;
  for (const r of rows) {
    if (r.status === 'done') done++;
    if (r.status === 'blocked') blocked++;
    if (r.status !== 'done' && r.dueDate !== null && r.dueDate < today) overdue++;
  }
  return { total: rows.length, done, overdue, blocked };
}
