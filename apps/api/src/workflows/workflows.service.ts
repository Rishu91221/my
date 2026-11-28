import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, lte } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { matchesAll } from '../common/conditions';
import { DB, Db } from '../db/db.module';
import { notifications, outbox, workflowRuns, workflows } from '../db/schema';
import { Action, initialSteps, runKey, runSteps, StepState, validateDefinition, WorkflowDef } from './workflow.rules';

const BATCH = 20;

@Injectable()
export class WorkflowsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  async create(name: string, definition: unknown, actor: string, ip: string | null) {
    const v = validateDefinition(definition);
    if (!v.ok) throw new BadRequestException(v.error);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(workflows)
        .values({ name, trigger: v.value.trigger, definition: v.value, createdBy: actor })
        .returning();
      await this.audit.record(actor, `workflow.create:${row.id}`, ip, tx);
      return row;
    });
  }

  list() {
    return this.db.select().from(workflows).orderBy(desc(workflows.id));
  }

  runs(limit = 50) {
    return this.db.select().from(workflowRuns).orderBy(desc(workflowRuns.id)).limit(limit);
  }

  async setEnabled(id: number, enabled: boolean, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.update(workflows).set({ enabled }).where(eq(workflows.id, id)).returning();
      if (!row) throw new NotFoundException('Workflow not found');
      await this.audit.record(actor, `workflow.${enabled ? 'enable' : 'disable'}:${id}`, ip, tx);
      return row;
    });
  }

  /**
   * Called by business code when an event happens. Starts each enabled workflow for this trigger
   * whose conditions match. The event key makes repeats harmless. Returns how many runs were queued.
   */
  async emit(trigger: string, eventId: string, data: Record<string, unknown>): Promise<number> {
    const rows = await this.db
      .select()
      .from(workflows)
      .where(and(eq(workflows.trigger, trigger), eq(workflows.enabled, true)));
    let queued = 0;
    for (const w of rows) {
      const def = w.definition as WorkflowDef;
      if (!matchesAll(def.conditions, data)) continue;
      const inserted = await this.db
        .insert(workflowRuns)
        .values({
          workflowId: w.id,
          eventKey: runKey(w.id, eventId),
          status: 'queued',
          input: data,
          steps: initialSteps(def.actions),
          nextRunAt: new Date(),
        })
        .onConflictDoNothing({ target: workflowRuns.eventKey })
        .returning({ id: workflowRuns.id });
      queued += inserted.length;
    }
    return queued;
  }

  /**
   * Claims due runs under row locks (skip locked, so two workers never take the same run), then executes them.
   * Scheduled by a background worker once one exists; until then it is called from an admin action.
   */
  async processDue(now = new Date()): Promise<number> {
    const claimed = await this.db.transaction(async (tx) => {
      const due = await tx
        .select()
        .from(workflowRuns)
        .where(and(inArray(workflowRuns.status, ['queued', 'retry']), lte(workflowRuns.nextRunAt, now)))
        .orderBy(asc(workflowRuns.nextRunAt))
        .limit(BATCH)
        .for('update', { skipLocked: true });
      for (const r of due) {
        await tx.update(workflowRuns).set({ status: 'running', updatedAt: now }).where(eq(workflowRuns.id, r.id));
      }
      return due;
    });
    for (const run of claimed) {
      await this.execute(run.id, run.workflowId, run.input as Record<string, unknown>, run.steps as StepState[]);
    }
    return claimed.length;
  }

  private async execute(runId: number, workflowId: number, input: Record<string, unknown>, steps: StepState[]) {
    const [w] = await this.db.select().from(workflows).where(eq(workflows.id, workflowId)).limit(1);
    const actions: Action[] = w ? (w.definition as WorkflowDef).actions : [];
    const { steps: next, outcome } = await runSteps(steps, (step) => this.perform(actions[step.index], input, runId));
    const lastError = next.find((s) => s.status !== 'done' && s.error)?.error ?? null;
    const now = new Date();
    if (outcome.status === 'completed') {
      await this.db.update(workflowRuns).set({ status: 'completed', steps: next, nextRunAt: null, lastError: null, updatedAt: now }).where(eq(workflowRuns.id, runId));
    } else if (outcome.status === 'retry') {
      await this.db
        .update(workflowRuns)
        .set({ status: 'retry', steps: next, nextRunAt: new Date(now.getTime() + outcome.delayMs), lastError, updatedAt: now })
        .where(eq(workflowRuns.id, runId));
    } else {
      await this.db.update(workflowRuns).set({ status: 'failed', steps: next, nextRunAt: null, lastError, updatedAt: now }).where(eq(workflowRuns.id, runId));
    }
  }

  private async perform(action: Action | undefined, input: Record<string, unknown>, runId: number): Promise<{ ok: boolean; error?: string }> {
    if (!action) return { ok: false, error: 'Workflow definition is missing this step' };
    try {
      if (action.type === 'notify') {
        await this.db.insert(notifications).values({
          recipient: String(action.params.to ?? 'owner'),
          title: String(action.params.title ?? 'Workflow notification'),
          body: JSON.stringify({ runId, input }),
        });
        return { ok: true };
      }
      // create_task and send_email are queued for a delivery worker rather than done inline.
      await this.db.insert(outbox).values({ kind: action.type, payload: { runId, params: action.params, input } });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'action failed' };
    }
  }
}
