import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { announcements, departments, employees, leaveRequests, offboardingItems, projects, projectTasks, timeEntries } from '../db/schema';
import { addDays, daysInclusive, isIsoDate, MINUTES_PER_DAY, overlapDays, rangesOverlap, todayIso, weekStart, weeklyUtilisation } from './dates';
import { canOffboard } from './people.rules';

export const EMPLOYEE_STATUSES = ['onboarding', 'active', 'offboarded'] as const;
export const LEAVE_KINDS = ['annual', 'sick', 'unpaid', 'other'] as const;

type EmployeeRow = typeof employees.$inferSelect;

/**
 * Every method takes the tenant first. The tenant comes from the admin session (requestTenant), never from the body.
 * Every read is filtered by tenant, and every insert records it. A row from another tenant looks like a missing row.
 */
@Injectable()
export class WorkforceService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  /* ---------- departments ---------- */

  listDepartments(tenantId: string) {
    return this.db.select().from(departments).where(eq(departments.tenantId, tenantId)).orderBy(asc(departments.name));
  }

  async createDepartment(tenantId: string, actor: string, ip: string, name: string) {
    const clean = name.trim();
    const [existing] = await this.db
      .select({ id: departments.id })
      .from(departments)
      .where(and(eq(departments.tenantId, tenantId), eq(departments.name, clean)))
      .limit(1);
    if (existing) throw new ConflictException('A department with that name already exists');
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(departments).values({ tenantId, name: clean }).returning();
      await this.audit.record(actor, `Created department ${row.id}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /* ---------- employees ---------- */

  listEmployees(tenantId: string, filter: { status?: string; departmentId?: number }) {
    const conditions = [eq(employees.tenantId, tenantId)];
    if (filter.status) conditions.push(eq(employees.status, filter.status));
    if (filter.departmentId) conditions.push(eq(employees.departmentId, filter.departmentId));
    return this.db
      .select({
        id: employees.id,
        fullName: employees.fullName,
        email: employees.email,
        jobTitle: employees.jobTitle,
        status: employees.status,
        departmentId: employees.departmentId,
        departmentName: departments.name,
        startDate: employees.startDate,
        endDate: employees.endDate,
        weeklyCapacityHours: employees.weeklyCapacityHours,
        skills: employees.skills,
      })
      .from(employees)
      .leftJoin(departments, and(eq(departments.id, employees.departmentId), eq(departments.tenantId, tenantId)))
      .where(and(...conditions))
      .orderBy(asc(employees.fullName))
      .limit(1000);
  }

  private async getEmployee(tenantId: string, id: number): Promise<EmployeeRow> {
    const [row] = await this.db
      .select()
      .from(employees)
      .where(and(eq(employees.id, id), eq(employees.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new NotFoundException('Employee not found');
    return row;
  }

  private async assertDepartment(tenantId: string, id: number | null | undefined) {
    if (id === null || id === undefined) return;
    const [d] = await this.db
      .select({ id: departments.id })
      .from(departments)
      .where(and(eq(departments.id, id), eq(departments.tenantId, tenantId)))
      .limit(1);
    if (!d) throw new NotFoundException('Department not found');
  }

  async createEmployee(
    tenantId: string,
    actor: string,
    ip: string,
    input: { fullName: string; email: string; jobTitle: string; departmentId?: number; startDate: string; weeklyCapacityHours: number; skills: string[] },
  ) {
    if (!isIsoDate(input.startDate)) throw new BadRequestException('Start date must be a real date (YYYY-MM-DD)');
    await this.assertDepartment(tenantId, input.departmentId);
    const email = input.email.trim().toLowerCase();
    const [dupe] = await this.db
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.tenantId, tenantId), eq(employees.email, email)))
      .limit(1);
    if (dupe) throw new ConflictException('An employee with that email already exists');
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(employees)
        .values({
          tenantId,
          fullName: input.fullName.trim(),
          email,
          jobTitle: input.jobTitle.trim(),
          departmentId: input.departmentId ?? null,
          startDate: input.startDate,
          weeklyCapacityHours: input.weeklyCapacityHours,
          skills: input.skills,
        })
        .returning();
      await this.audit.record(actor, `Created employee ${row.id}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  async updateEmployee(
    tenantId: string,
    actor: string,
    ip: string,
    id: number,
    patch: Partial<{ fullName: string; jobTitle: string; departmentId: number | null; weeklyCapacityHours: number; skills: string[] }>,
  ) {
    const current = await this.getEmployee(tenantId, id);
    if (current.status === 'offboarded') throw new ConflictException('Offboarded employees cannot be edited');
    if (patch.departmentId !== undefined) await this.assertDepartment(tenantId, patch.departmentId);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(employees)
        .set(patch)
        .where(and(eq(employees.id, id), eq(employees.tenantId, tenantId)))
        .returning();
      await this.audit.record(actor, `Updated employee ${id}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /**
   * Onboarding -> active on the first day. Active -> offboarded with an end date.
   * Offboarding rejects any pending leave that falls on or after the end date. Offboarded is final.
   */
  async setEmployeeStatus(tenantId: string, actor: string, ip: string, id: number, status: 'active' | 'offboarded', endDate?: string) {
    const current = await this.getEmployee(tenantId, id);
    if (current.status === status) return current;
    if (current.status === 'offboarded') throw new ConflictException('Offboarded is final. Create a new record if they return.');
    if (status === 'active' && current.status !== 'onboarding') throw new ConflictException('Only onboarding employees can be activated');
    if (status === 'offboarded' && !endDate) throw new BadRequestException('An end date is required to offboard');
    if (status === 'offboarded') {
      const done = await this.db
        .select({ item: offboardingItems.item })
        .from(offboardingItems)
        .where(and(eq(offboardingItems.employeeId, id), eq(offboardingItems.tenantId, tenantId)));
      const check = canOffboard(done.map((r) => r.item));
      if (!check.ok) throw new ConflictException(check.error);
    }
    if (endDate && (!isIsoDate(endDate) || endDate < current.startDate)) {
      throw new BadRequestException('End date must be a real date on or after the start date');
    }

    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(employees)
        .set({ status, endDate: status === 'offboarded' ? endDate! : current.endDate })
        .where(and(eq(employees.id, id), eq(employees.tenantId, tenantId)))
        .returning();
      if (status === 'offboarded') {
        await tx
          .update(leaveRequests)
          .set({ status: 'rejected', decidedBy: actor, decidedAt: new Date(), reason: 'Cancelled: employee offboarded' })
          .where(
            and(
              eq(leaveRequests.tenantId, tenantId),
              eq(leaveRequests.employeeId, id),
              eq(leaveRequests.status, 'pending'),
              gte(leaveRequests.endDate, endDate!),
            ),
          );
      }
      await this.audit.record(actor, `Employee ${id} status ${current.status} -> ${status}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /* ---------- leave ---------- */

  listLeave(tenantId: string, filter: { status?: string; employeeId?: number }) {
    const conditions = [eq(leaveRequests.tenantId, tenantId)];
    if (filter.status) conditions.push(eq(leaveRequests.status, filter.status));
    if (filter.employeeId) conditions.push(eq(leaveRequests.employeeId, filter.employeeId));
    return this.db
      .select({
        id: leaveRequests.id,
        employeeId: leaveRequests.employeeId,
        employeeName: employees.fullName,
        kind: leaveRequests.kind,
        startDate: leaveRequests.startDate,
        endDate: leaveRequests.endDate,
        days: leaveRequests.days,
        status: leaveRequests.status,
        reason: leaveRequests.reason,
        decidedBy: leaveRequests.decidedBy,
        createdAt: leaveRequests.createdAt,
      })
      .from(leaveRequests)
      .innerJoin(employees, and(eq(employees.id, leaveRequests.employeeId), eq(employees.tenantId, tenantId)))
      .where(and(...conditions))
      .orderBy(desc(leaveRequests.startDate), desc(leaveRequests.id))
      .limit(500);
  }

  async requestLeave(
    tenantId: string,
    actor: string,
    ip: string,
    input: { employeeId: number; kind: string; startDate: string; endDate: string; reason?: string },
  ) {
    const emp = await this.getEmployee(tenantId, input.employeeId);
    if (emp.status === 'offboarded') throw new ConflictException('Offboarded employees cannot request leave');
    if (!isIsoDate(input.startDate) || !isIsoDate(input.endDate)) throw new BadRequestException('Dates must be real dates (YYYY-MM-DD)');
    const days = daysInclusive(input.startDate, input.endDate);
    if (days === 0) throw new BadRequestException('End date must be on or after the start date');
    if (days > 60) throw new BadRequestException('Leave requests are limited to 60 days. Split longer leave.');

    return this.db.transaction(async (tx) => {
      // Lock the employee row so two concurrent requests cannot both pass the overlap check.
      await tx
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.id, emp.id), eq(employees.tenantId, tenantId)))
        .for('update');
      const existing = await tx
        .select({ startDate: leaveRequests.startDate, endDate: leaveRequests.endDate })
        .from(leaveRequests)
        .where(
          and(
            eq(leaveRequests.tenantId, tenantId),
            eq(leaveRequests.employeeId, emp.id),
            inArray(leaveRequests.status, ['pending', 'approved']),
          ),
        );
      if (existing.some((r) => rangesOverlap(r.startDate, r.endDate, input.startDate, input.endDate))) {
        throw new ConflictException('This overlaps leave that is already pending or approved');
      }
      const [row] = await tx
        .insert(leaveRequests)
        .values({
          tenantId,
          employeeId: emp.id,
          kind: input.kind,
          startDate: input.startDate,
          endDate: input.endDate,
          days,
          reason: input.reason?.trim() || null,
        })
        .returning();
      await this.audit.record(actor, `Requested leave ${row.id} for employee ${emp.id}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  async decideLeave(tenantId: string, actor: string, ip: string, id: number, decision: 'approved' | 'rejected') {
    return this.db.transaction(async (tx) => {
      const [req] = await tx
        .select()
        .from(leaveRequests)
        .where(and(eq(leaveRequests.id, id), eq(leaveRequests.tenantId, tenantId)))
        .for('update')
        .limit(1);
      if (!req) throw new NotFoundException('Leave request not found');
      if (req.status !== 'pending') throw new ConflictException('Only pending requests can be decided');
      if (decision === 'approved') {
        await tx
          .select({ id: employees.id })
          .from(employees)
          .where(and(eq(employees.id, req.employeeId), eq(employees.tenantId, tenantId)))
          .for('update');
        const approved = await tx
          .select({ startDate: leaveRequests.startDate, endDate: leaveRequests.endDate })
          .from(leaveRequests)
          .where(
            and(
              eq(leaveRequests.tenantId, tenantId),
              eq(leaveRequests.employeeId, req.employeeId),
              eq(leaveRequests.status, 'approved'),
            ),
          );
        if (approved.some((r) => rangesOverlap(r.startDate, r.endDate, req.startDate, req.endDate))) {
          throw new ConflictException('This overlaps leave already approved');
        }
      }
      const [row] = await tx
        .update(leaveRequests)
        .set({ status: decision, decidedBy: actor, decidedAt: new Date() })
        .where(and(eq(leaveRequests.id, id), eq(leaveRequests.tenantId, tenantId)))
        .returning();
      await this.audit.record(actor, `Leave ${id} ${decision}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /* ---------- time ---------- */

  listTime(tenantId: string, filter: { employeeId?: number; from?: string; to?: string }) {
    const conditions = [eq(timeEntries.tenantId, tenantId)];
    if (filter.employeeId) conditions.push(eq(timeEntries.employeeId, filter.employeeId));
    if (filter.from) conditions.push(gte(timeEntries.workDate, filter.from));
    if (filter.to) conditions.push(lte(timeEntries.workDate, filter.to));
    return this.db
      .select({
        id: timeEntries.id,
        employeeId: timeEntries.employeeId,
        employeeName: employees.fullName,
        workDate: timeEntries.workDate,
        minutes: timeEntries.minutes,
        note: timeEntries.note,
      })
      .from(timeEntries)
      .innerJoin(employees, and(eq(employees.id, timeEntries.employeeId), eq(employees.tenantId, tenantId)))
      .where(and(...conditions))
      .orderBy(desc(timeEntries.workDate), desc(timeEntries.id))
      .limit(1000);
  }

  /** A project or task booked against must belong to the same tenant. */
  private async assertWorkRefs(tenantId: string, projectId?: number, taskId?: number) {
    if (projectId !== undefined) {
      const [p] = await this.db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, projectId), eq(projects.tenantId, tenantId)))
        .limit(1);
      if (!p) throw new NotFoundException('Project not found');
    }
    if (taskId !== undefined) {
      const [t] = await this.db
        .select({ id: projectTasks.id })
        .from(projectTasks)
        .where(and(eq(projectTasks.id, taskId), eq(projectTasks.tenantId, tenantId)))
        .limit(1);
      if (!t) throw new NotFoundException('Task not found');
    }
  }

  /** Logs time for one day. A day cannot exceed 24 hours across all entries, and future dates are refused. */
  async logTime(
    tenantId: string,
    actor: string,
    ip: string,
    input: { employeeId: number; workDate: string; minutes: number; note?: string; projectId?: number; taskId?: number },
  ) {
    const emp = await this.getEmployee(tenantId, input.employeeId);
    if (emp.status === 'offboarded') throw new ConflictException('Offboarded employees cannot log time');
    if (!isIsoDate(input.workDate)) throw new BadRequestException('Work date must be a real date (YYYY-MM-DD)');
    if (input.workDate > todayIso()) throw new BadRequestException('Time cannot be logged for a future date');
    if (input.workDate < emp.startDate) throw new BadRequestException('Time cannot be logged before the start date');
    await this.assertWorkRefs(tenantId, input.projectId, input.taskId);

    return this.db.transaction(async (tx) => {
      await tx
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.id, emp.id), eq(employees.tenantId, tenantId)))
        .for('update');
      const [day] = await tx
        .select({ total: sql<number>`coalesce(sum(${timeEntries.minutes}), 0)::int` })
        .from(timeEntries)
        .where(
          and(
            eq(timeEntries.tenantId, tenantId),
            eq(timeEntries.employeeId, emp.id),
            eq(timeEntries.workDate, input.workDate),
          ),
        );
      if ((day?.total ?? 0) + input.minutes > MINUTES_PER_DAY) {
        throw new ConflictException(`That would exceed 24 hours on ${input.workDate}`);
      }
      const [row] = await tx
        .insert(timeEntries)
        .values({
          tenantId,
          employeeId: emp.id,
          workDate: input.workDate,
          minutes: input.minutes,
          note: input.note?.trim() || null,
          projectId: input.projectId ?? null,
          taskId: input.taskId ?? null,
        })
        .returning();
      await this.audit.record(actor, `Logged ${input.minutes} min for employee ${emp.id} on ${input.workDate}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /**
   * Planned utilisation for the week containing `week`. Covers every employee who is not offboarded.
   * Leave comes from approved requests only, so pending requests do not shrink capacity.
   */
  async workload(tenantId: string, week: string) {
    if (!isIsoDate(week)) throw new BadRequestException('Week must be a real date (YYYY-MM-DD)');
    const start = weekStart(week);
    const end = addDays(start, 6);

    const staff = await this.db
      .select({ id: employees.id, fullName: employees.fullName, jobTitle: employees.jobTitle, capacity: employees.weeklyCapacityHours })
      .from(employees)
      .where(and(eq(employees.tenantId, tenantId), inArray(employees.status, ['onboarding', 'active'])))
      .orderBy(asc(employees.fullName));

    const [timeRows, leaveRows] = await Promise.all([
      this.db
        .select({ employeeId: timeEntries.employeeId, minutes: sql<number>`coalesce(sum(${timeEntries.minutes}), 0)::int` })
        .from(timeEntries)
        .where(and(eq(timeEntries.tenantId, tenantId), gte(timeEntries.workDate, start), lte(timeEntries.workDate, end)))
        .groupBy(timeEntries.employeeId),
      this.db
        .select({ employeeId: leaveRequests.employeeId, startDate: leaveRequests.startDate, endDate: leaveRequests.endDate })
        .from(leaveRequests)
        .where(
          and(
            eq(leaveRequests.tenantId, tenantId),
            eq(leaveRequests.status, 'approved'),
            lte(leaveRequests.startDate, end),
            gte(leaveRequests.endDate, start),
          ),
        ),
    ]);

    const minutesBy = new Map<number, number>(timeRows.map((r): [number, number] => [r.employeeId, r.minutes]));
    return {
      weekStart: start,
      weekEnd: end,
      people: staff.map((p) => {
        const leaveDays = leaveRows
          .filter((l) => l.employeeId === p.id)
          .reduce((sum, l) => sum + overlapDays(l.startDate, l.endDate, start, end), 0);
        const loggedMinutes = minutesBy.get(p.id) ?? 0;
        return {
          employeeId: p.id,
          fullName: p.fullName,
          jobTitle: p.jobTitle,
          capacityHours: p.capacity,
          leaveDays,
          loggedMinutes,
          ...weeklyUtilisation(loggedMinutes, p.capacity, leaveDays),
        };
      }),
    };
  }

  /* ---------- announcements ---------- */

  listAnnouncements(tenantId: string) {
    return this.db
      .select()
      .from(announcements)
      .where(eq(announcements.tenantId, tenantId))
      .orderBy(desc(announcements.pinned), desc(announcements.createdAt), desc(announcements.id))
      .limit(100);
  }

  async createAnnouncement(tenantId: string, actor: string, ip: string, input: { title: string; body: string; pinned: boolean }) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(announcements)
        .values({ ...input, tenantId, title: input.title.trim(), author: actor })
        .returning();
      await this.audit.record(actor, `Posted announcement ${row.id}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  async setPinned(tenantId: string, actor: string, ip: string, id: number, pinned: boolean) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(announcements)
        .set({ pinned })
        .where(and(eq(announcements.id, id), eq(announcements.tenantId, tenantId)))
        .returning();
      if (!row) throw new NotFoundException('Announcement not found');
      await this.audit.record(actor, `Announcement ${id} pinned=${pinned}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /* ---------- headcount summary ---------- */

  async summary(tenantId: string) {
    const rows = await this.db
      .select({ status: employees.status, count: sql<number>`count(*)::int` })
      .from(employees)
      .where(eq(employees.tenantId, tenantId))
      .groupBy(employees.status);
    const pendingLeave = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(leaveRequests)
      .where(and(eq(leaveRequests.tenantId, tenantId), eq(leaveRequests.status, 'pending')));
    const byStatus: Record<string, number> = { onboarding: 0, active: 0, offboarded: 0 };
    for (const r of rows) byStatus[r.status] = r.count;
    return { byStatus, pendingLeave: pendingLeave[0]?.count ?? 0 };
  }
}

export type { EmployeeRow };
