import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { milestones, projects, projectTasks, projectWipBlocks, projectWipLimits, taskDependencies, timeEntries } from '../db/schema';
import { blockedListLimit, validateWipLimit, WIP_STATUSES, WipStatus, wipCheck } from './wip.rules';
import { canComplete, isOverdue, progressPct, TaskStatus, wouldCreateCycle } from '../projects/progress';
import { isIsoDate, todayIso } from '../workforce/dates';
import { WorkforceService } from '../workforce/workforce.service';
import { buildTimeline } from './timeline.rules';
import { lockWritableProject } from '../projects/project-lock';
import { LifecycleService } from '../lifecycle/lifecycle.service';

export type TaskInput = {
  title: string;
  priority: string;
  assignee?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  milestoneId?: number | null;
  parentTaskId?: number | null;
};

@Injectable()
export class ProjectOpsService {
  constructor(
    private readonly lifecycle: LifecycleService,
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly workforce: WorkforceService,
  ) {}

  /** Every project with progress, overdue count, logged hours and milestone sign-off counts. */
  async listProjects() {
    const rows = await this.db
      .select()
      .from(projects)
      .where(isNull(projects.archivedAt))
      .orderBy(asc(projects.id))
      .limit(500);
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const [tasks, time, ms] = await Promise.all([
      this.db.select().from(projectTasks).where(inArray(projectTasks.projectId, ids)),
      this.db
        .select({ projectId: timeEntries.projectId, minutes: sql<number>`coalesce(sum(${timeEntries.minutes}), 0)::int` })
        .from(timeEntries)
        .where(inArray(timeEntries.projectId, ids))
        .groupBy(timeEntries.projectId),
      this.db.select().from(milestones).where(inArray(milestones.projectId, ids)),
    ]);
    const today = todayIso();
    const minutesBy = new Map(time.map((t) => [t.projectId, t.minutes]));
    return rows.map((p) => {
      const mine = tasks.filter((t) => t.projectId === p.id);
      const mss = ms.filter((m) => m.projectId === p.id);
      return {
        ...p,
        progressPct: progressPct(mine),
        taskCount: mine.length,
        openTasks: mine.filter((t) => t.status !== 'done').length,
        overdueTasks: mine.filter((t) => isOverdue(t, today)).length,
        blockedTasks: mine.filter((t) => t.status === 'blocked').length,
        loggedMinutes: minutesBy.get(p.id) ?? 0,
        milestonesApproved: mss.filter((m) => m.status === 'approved').length,
        milestoneCount: mss.length,
      };
    });
  }

  async updateProject(tenantId: string, actor: string, ip: string, id: number, patch: { name?: string; status?: string; dueDate?: string | null }) {
    if (patch.status !== undefined && !['planning', 'active', 'on_hold', 'done'].includes(patch.status)) {
      throw new BadRequestException('Unknown project status');
    }
    if (patch.dueDate && !isIsoDate(patch.dueDate)) throw new BadRequestException('Due date must be a real date');
    const row = await this.db.transaction(async (tx) => {
      await lockWritableProject(tx, id);
      const [row] = await tx
        .update(projects)
        .set({
          ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate ? new Date(`${patch.dueDate}T00:00:00Z`) : null } : {}),
        })
        .where(and(eq(projects.tenantId, tenantId), eq(projects.id, id)))
        .returning();
      if (!row) throw new NotFoundException('Project not found');
      await this.audit.record(actor, `Updated project ${id}`, ip, tx);
      return row;
    });
    // Lifecycle moves after the commit. Forward-only rules in applyEvent make a repeat harmless.
    if (patch.status === 'active') await this.lifecycle.applyEvent(tenantId, 'contact', row.contactId, 'project.started');
    if (patch.status === 'done') await this.lifecycle.applyEvent(tenantId, 'contact', row.contactId, 'project.delivered');
    return row;
  }

  async listTasks(projectId: number) {
    await this.assertProject(projectId);
    const tasks = await this.db
      .select()
      .from(projectTasks)
      .where(eq(projectTasks.projectId, projectId))
      .orderBy(asc(projectTasks.position), asc(projectTasks.id));
    const deps = await this.db
      .select({ taskId: taskDependencies.taskId, dependsOnId: taskDependencies.dependsOnId })
      .from(taskDependencies)
      .where(inArray(taskDependencies.taskId, tasks.length ? tasks.map((t) => t.id) : [0]));
    return tasks.map((t) => ({ ...t, dependsOn: deps.filter((d) => d.taskId === t.id).map((d) => d.dependsOnId) }));
  }

  /** Gantt-style rows for a project: start and end per task, dependencies, overdue flags and scheduling warnings. */
  async timeline(projectId: number) {
    await this.assertProject(projectId);
    const tasks = await this.db
      .select()
      .from(projectTasks)
      .where(eq(projectTasks.projectId, projectId))
      .orderBy(asc(projectTasks.position), asc(projectTasks.id));
    const ids = tasks.map((t) => t.id);
    const deps = ids.length ? await this.db.select().from(taskDependencies).where(inArray(taskDependencies.taskId, ids)) : [];
    const ms = await this.db.select().from(milestones).where(eq(milestones.projectId, projectId)).orderBy(asc(milestones.position));
    return buildTimeline({
      today: todayIso(),
      tasks: tasks.map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        startDate: t.startDate,
        dueDate: t.dueDate,
        milestoneId: t.milestoneId,
        parentTaskId: t.parentTaskId,
      })),
      dependencies: deps.map((d) => ({ taskId: d.taskId, dependsOnId: d.dependsOnId })),
      milestones: ms.map((m) => ({
        id: m.id,
        title: m.title,
        dueDate: m.dueDate ? m.dueDate.toISOString().slice(0, 10) : null,
        status: m.status,
      })),
    });
  }

  private async assertProject(id: number) {
    const [p] = await this.db.select({ id: projects.id }).from(projects).where(eq(projects.id, id)).limit(1);
    if (!p) throw new NotFoundException('Project not found');
  }

  private async getTask(id: number) {
    const [t] = await this.db.select().from(projectTasks).where(eq(projectTasks.id, id)).limit(1);
    if (!t) throw new NotFoundException('Task not found');
    return t;
  }

  async createTask(actor: string, ip: string, projectId: number, input: TaskInput) {
    await this.assertProject(projectId);
    if (input.dueDate && !isIsoDate(input.dueDate)) throw new BadRequestException('Due date must be a real date');
    if (input.startDate && !isIsoDate(input.startDate)) throw new BadRequestException('Start date must be a real date');
    if (input.startDate && input.dueDate && input.startDate > input.dueDate) throw new BadRequestException('Start date cannot be after the due date');
    if (input.parentTaskId) {
      const parent = await this.getTask(input.parentTaskId);
      if (parent.projectId !== projectId) throw new BadRequestException('A subtask must belong to the same project as its parent');
    }
    if (input.milestoneId) {
      const [m] = await this.db.select({ projectId: milestones.projectId }).from(milestones).where(eq(milestones.id, input.milestoneId)).limit(1);
      if (!m || m.projectId !== projectId) throw new BadRequestException('That milestone is not part of this project');
    }
    return this.db.transaction(async (tx) => {
      const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${projectTasks.position}), 0)::int` }).from(projectTasks).where(eq(projectTasks.projectId, projectId));
      const [row] = await tx
        .insert(projectTasks)
        .values({
          projectId,
          title: input.title.trim(),
          priority: input.priority,
          assignee: input.assignee ?? null,
          startDate: input.startDate ?? null,
          dueDate: input.dueDate ?? null,
          milestoneId: input.milestoneId ?? null,
          parentTaskId: input.parentTaskId ?? null,
          position: max + 1,
        })
        .returning();
      await this.audit.record(actor, `Created task ${row.id} in project ${projectId}`, ip, tx);
      return row;
    });
  }

  async updateTask(actor: string, ip: string, id: number, patch: Partial<Omit<TaskInput, 'parentTaskId'>> & { position?: number }) {
    const current = await this.getTask(id);
    if (patch.dueDate && !isIsoDate(patch.dueDate)) throw new BadRequestException('Due date must be a real date');
    if (patch.startDate && !isIsoDate(patch.startDate)) throw new BadRequestException('Start date must be a real date');
    const start = patch.startDate !== undefined ? patch.startDate : current.startDate;
    const due = patch.dueDate !== undefined ? patch.dueDate : current.dueDate;
    if (start && due && start > due) throw new BadRequestException('Start date cannot be after the due date');
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(projectTasks)
        .set({ ...patch, title: patch.title?.trim(), updatedAt: new Date() })
        .where(eq(projectTasks.id, id))
        .returning();
      await this.audit.record(actor, `Updated task ${id}`, ip, tx);
      return row;
    });
  }

  /** Moving a task to done checks its dependencies first. Reopening is always allowed. */
  async setStatus(tenantId: string, actor: string, ip: string, id: number, status: TaskStatus) {
    const task = await this.getTask(id);
    if (status === 'done') {
      const deps = await this.db.select({ dependsOnId: taskDependencies.dependsOnId }).from(taskDependencies).where(eq(taskDependencies.taskId, id));
      const ids = deps.map((d) => d.dependsOnId);
      const open = ids.length
        ? await this.db.select({ id: projectTasks.id }).from(projectTasks).where(and(inArray(projectTasks.id, ids), sql`${projectTasks.status} <> 'done'`))
        : [];
      const check = canComplete(open.length);
      if (!check.ok) throw new ConflictException(check.reason);
    }
    const outcome = await this.db.transaction(async (tx) => {
      if (status !== task.status) {
        // Lock the project so two moves cannot both pass the limit check.
        await lockWritableProject(tx, task.projectId);
        const [limit] = await tx
          .select({ max: projectWipLimits.maxCards })
          .from(projectWipLimits)
          .where(and(eq(projectWipLimits.tenantId, tenantId), eq(projectWipLimits.projectId, task.projectId), eq(projectWipLimits.status, status)))
          .limit(1);
        const [count] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(projectTasks)
          .where(and(eq(projectTasks.tenantId, tenantId), eq(projectTasks.projectId, task.projectId), eq(projectTasks.status, status), sql`${projectTasks.id} <> ${id}`));
        const check = wipCheck({ from: task.status, to: status, countInTarget: count?.n ?? 0, limit: limit?.max ?? null });
        // Returned, not thrown: a throw would roll back the block record written below.
        if (!check.ok) return { refused: check.error, limit: limit?.max ?? 0, count: count?.n ?? 0 } as const;
      }
      const [row] = await tx.update(projectTasks).set({ status, updatedAt: new Date() }).where(eq(projectTasks.id, id)).returning();
      await this.audit.record(actor, `Task ${id} ${task.status} -> ${status}`, ip, tx);
      return { row } as const;
    });
    if ('refused' in outcome) {
      await this.db.execute(sql`
        insert into project_wip_blocks
          (tenant_id, project_id, task_id, from_status, to_status, limit_at_block, count_at_block, actor)
        values
          (${tenantId}, ${task.projectId}, ${id}, ${task.status}, ${status}, ${outcome.limit}, ${outcome.count}, ${actor})
      `);
      throw new ConflictException(outcome.refused);
    }
    return outcome.row;
  }

  /** Recent refused moves for a project, newest first, with the task title. Tenant-scoped on both tables. */
  async wipBlocks(tenantId: string, projectId: number, requested?: unknown) {
    const rows = await this.db
      .select({
        id: projectWipBlocks.id,
        taskId: projectWipBlocks.taskId,
        taskTitle: projectTasks.title,
        fromStatus: projectWipBlocks.fromStatus,
        toStatus: projectWipBlocks.toStatus,
        limitAtBlock: projectWipBlocks.limitAtBlock,
        countAtBlock: projectWipBlocks.countAtBlock,
        actor: projectWipBlocks.actor,
        createdAt: projectWipBlocks.createdAt,
      })
      .from(projectWipBlocks)
      .innerJoin(projectTasks, eq(projectWipBlocks.taskId, projectTasks.id))
      .where(and(
        eq(projectWipBlocks.tenantId, tenantId),
        eq(projectWipBlocks.projectId, projectId),
        eq(projectTasks.tenantId, tenantId),
      ))
      .orderBy(desc(projectWipBlocks.createdAt), desc(projectWipBlocks.id))
      .limit(blockedListLimit(requested));
    return rows;
  }

  /** Each board column with its limit (null when none) and how many tasks it holds now. Tenant-scoped. */
  async wipLimits(tenantId: string, projectId: number) {
    const limits = await this.db
      .select({ status: projectWipLimits.status, max: projectWipLimits.maxCards })
      .from(projectWipLimits)
      .where(and(eq(projectWipLimits.tenantId, tenantId), eq(projectWipLimits.projectId, projectId)));
    const counts = await this.db
      .select({ status: projectTasks.status, n: sql<number>`count(*)::int` })
      .from(projectTasks)
      .where(and(eq(projectTasks.tenantId, tenantId), eq(projectTasks.projectId, projectId)))
      .groupBy(projectTasks.status);
    return WIP_STATUSES.map((status) => ({
      status,
      max: limits.find((l) => l.status === status)?.max ?? null,
      count: counts.find((c) => c.status === status)?.n ?? 0,
    }));
  }

  async setWipLimit(tenantId: string, actor: string, ip: string, input: unknown) {
    const checked = validateWipLimit(input);
    if (!checked.ok) throw new BadRequestException(checked.error);
    const { status, max } = checked.value as { status: WipStatus; max: number | null };
    const projectId = (input as { projectId?: number }).projectId;
    if (typeof projectId !== 'number') throw new BadRequestException('Project is required');
    return this.db.transaction(async (tx) => {
      await lockWritableProject(tx, projectId);
      if (max === null) {
        await tx.delete(projectWipLimits).where(and(eq(projectWipLimits.tenantId, tenantId), eq(projectWipLimits.projectId, projectId), eq(projectWipLimits.status, status)));
      } else {
        await tx
          .insert(projectWipLimits)
          .values({ tenantId, projectId, status, maxCards: max })
          .onConflictDoUpdate({ target: [projectWipLimits.projectId, projectWipLimits.status], set: { maxCards: max, updatedAt: new Date() } });
      }
      await this.audit.record(actor, `WIP limit ${status} on project ${projectId}: ${max ?? 'none'}`, ip, tx, undefined, tenantId);
      return { status, max };
    });
  }

  async addDependency(actor: string, ip: string, taskId: number, dependsOnId: number) {
    const [a, b] = [await this.getTask(taskId), await this.getTask(dependsOnId)];
    if (a.projectId !== b.projectId) throw new BadRequestException('Dependencies must stay within one project');
    const edges = await this.db.select({ taskId: taskDependencies.taskId, dependsOnId: taskDependencies.dependsOnId }).from(taskDependencies);
    if (wouldCreateCycle(edges, taskId, dependsOnId)) throw new ConflictException('That dependency would create a loop');
    const exists = edges.some((e) => e.taskId === taskId && e.dependsOnId === dependsOnId);
    if (exists) throw new ConflictException('That dependency already exists');
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(taskDependencies).values({ taskId, dependsOnId }).returning();
      await this.audit.record(actor, `Task ${taskId} now depends on ${dependsOnId}`, ip, tx);
      return row;
    });
  }

  async removeDependency(actor: string, ip: string, taskId: number, dependsOnId: number) {
    return this.db.transaction(async (tx) => {
      await tx.delete(taskDependencies).where(and(eq(taskDependencies.taskId, taskId), eq(taskDependencies.dependsOnId, dependsOnId)));
      await this.audit.record(actor, `Removed dependency ${dependsOnId} from task ${taskId}`, ip, tx);
      return { ok: true };
    });
  }

  /** Time booked to a task. It goes through the workforce rules, so the 24-hour day cap and offboarding checks still apply. */
  async logTaskTime(tenantId: string, actor: string, ip: string, taskId: number, input: { employeeId: number; workDate: string; minutes: number; note?: string }) {
    const task = await this.getTask(taskId);
    return this.workforce.logTime(tenantId, actor, ip, { ...input, projectId: task.projectId, taskId });
  }
}

