import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { attendancePunches, employees, leaveRequests, offboardingItems, performanceReviews, workSchedules } from '../db/schema';
import {
  attendanceDays, canOffboard, canPunch, dailyMinutes, DEFAULT_SCHEDULE, leaveDays, OFFBOARDING_ITEMS, Punch, missingOffboardingItems, validateReportRange, WorkSchedule, effectiveSchedule, validateEmployeeSchedule,
} from './people.rules';
import { normalizeSkills, validReview } from './skills.rules';

/** Every method takes the tenant first. Reads are filtered by it and inserts record it. */
@Injectable()
export class PeopleService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  private async employee(tenantId: string, id: number) {
    const [row] = await this.db
      .select()
      .from(employees)
      .where(and(eq(employees.id, id), eq(employees.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new NotFoundException('Employee not found');
    return row;
  }

  async checklist(tenantId: string, employeeId: number) {
    await this.employee(tenantId, employeeId);
    const rows = await this.db
      .select()
      .from(offboardingItems)
      .where(and(eq(offboardingItems.employeeId, employeeId), eq(offboardingItems.tenantId, tenantId)));
    const done = rows.map((r) => r.item);
    return { items: OFFBOARDING_ITEMS, completed: rows, missing: missingOffboardingItems(done) };
  }

  async completeItem(tenantId: string, employeeId: number, item: string, actor: string, ip: string | null) {
    if (!(OFFBOARDING_ITEMS as readonly string[]).includes(item)) throw new BadRequestException('Unknown checklist item');
    await this.employee(tenantId, employeeId);
    return this.db.transaction(async (tx) => {
      await tx.insert(offboardingItems).values({ tenantId, employeeId, item, completedBy: actor }).onConflictDoNothing();
      await this.audit.record(actor, `offboarding.item:${employeeId}:${item}`, ip, tx, undefined, tenantId);
      return this.checklist(tenantId, employeeId);
    });
  }

  /** Refuses until every checklist item is done. The employee record is then marked offboarded. */
  async offboard(tenantId: string, employeeId: number, endDate: string, actor: string, ip: string | null) {
    const emp = await this.employee(tenantId, employeeId);
    if (emp.status !== 'active') throw new ConflictException('Only an active employee can be offboarded');
    const rows = await this.db
      .select({ item: offboardingItems.item })
      .from(offboardingItems)
      .where(and(eq(offboardingItems.employeeId, employeeId), eq(offboardingItems.tenantId, tenantId)));
    const check = canOffboard(rows.map((r) => r.item));
    if (!check.ok) throw new ConflictException(check.error);
    return this.db.transaction(async (tx) => {
      await this.audit.record(actor, `offboard:${employeeId}:${endDate}`, ip, tx, undefined, tenantId);
      const [updated] = await tx
        .update(employees)
        .set({ status: 'offboarded', endDate })
        .where(and(eq(employees.id, employeeId), eq(employees.tenantId, tenantId)))
        .returning();
      return updated;
    });
  }

  /** Records a clock in or out. Kinds must alternate, so a missed punch shows up as a refusal, not a wrong total. */
  async punch(tenantId: string, employeeId: number, kind: string, actor: string, ip: string | null) {
    const emp = await this.employee(tenantId, employeeId);
    if (emp.status !== 'active') throw new ConflictException('Only an active employee can clock in or out');
    return this.db.transaction(async (tx) => {
      // The latest punch decides what comes next, so read it newest first and lock the row.
      const [lastRow] = await tx
        .select()
        .from(attendancePunches)
        .where(and(eq(attendancePunches.employeeId, employeeId), eq(attendancePunches.tenantId, tenantId)))
        .orderBy(desc(attendancePunches.at))
        .limit(1)
        .for('update');
      const now = new Date();
      const check = canPunch(lastRow ? { kind: lastRow.kind as 'in' | 'out', at: lastRow.at } : null, kind, now, now);
      if (!check.ok) throw new ConflictException(check.error);
      const [row] = await tx
        .insert(attendancePunches)
        .values({ tenantId, employeeId, kind, at: now, recordedBy: actor })
        .returning();
      await this.audit.record(actor, `attendance.${kind}:${employeeId}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  async attendance(tenantId: string, employeeId: number, from: Date, to: Date) {
    await this.employee(tenantId, employeeId);
    const rows = await this.db
      .select()
      .from(attendancePunches)
      .where(
        and(
          eq(attendancePunches.employeeId, employeeId),
          eq(attendancePunches.tenantId, tenantId),
          gte(attendancePunches.at, from),
          lte(attendancePunches.at, to),
        ),
      )
      .orderBy(asc(attendancePunches.at));
    const punches: Punch[] = rows.map((r) => ({ kind: r.kind as 'in' | 'out', at: r.at }));
    return { days: dailyMinutes(punches), punches: rows.length };
  }

  /** The tenant's working schedule, or the default when none has been saved. */
  async getSchedule(tenantId: string): Promise<WorkSchedule> {
    const [row] = await this.db.select().from(workSchedules).where(eq(workSchedules.tenantId, tenantId)).limit(1);
    return row ? { timeZone: row.timeZone, startMinute: row.startMinute, graceMinutes: row.graceMinutes } : DEFAULT_SCHEDULE;
  }

  /** An employee's own override, the tenant schedule, and the schedule they actually work to. */
  async getEmployeeSchedule(tenantId: string, employeeId: number) {
    const emp = await this.employee(tenantId, employeeId);
    const override = { startMinute: emp.scheduleStartMinute, graceMinutes: emp.scheduleGraceMinutes };
    const tenant = await this.getSchedule(tenantId);
    return { override, tenant, effective: effectiveSchedule(tenant, override) };
  }

  /** Sets one employee's schedule override. Null fields clear the override for that field. */
  async setEmployeeSchedule(tenantId: string, employeeId: number, input: unknown, actor: string, ip: string | null) {
    const v = validateEmployeeSchedule(input);
    if (!v.ok) throw new BadRequestException(v.error);
    await this.employee(tenantId, employeeId);
    return this.db.transaction(async (tx) => {
      await tx
        .update(employees)
        .set({ scheduleStartMinute: v.value.startMinute, scheduleGraceMinutes: v.value.graceMinutes })
        .where(and(eq(employees.id, employeeId), eq(employees.tenantId, tenantId)));
      await this.audit.record(actor, `Employee ${employeeId} schedule: start ${v.value.startMinute ?? 'tenant'}, grace ${v.value.graceMinutes ?? 'tenant'}`, ip, tx, undefined, tenantId);
      return v.value;
    });
  }

  async setSchedule(tenantId: string, schedule: WorkSchedule, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(workSchedules)
        .values({ tenantId, ...schedule, updatedAt: new Date() })
        .onConflictDoUpdate({ target: workSchedules.tenantId, set: { ...schedule, updatedAt: new Date() } })
        .returning();
      await this.audit.record(actor, `Updated work schedule: ${schedule.timeZone}, start ${schedule.startMinute}, grace ${schedule.graceMinutes}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /**
   * Per active employee and local day: first check-in, worked time, late and missing check-out.
   * Punches are read one day wider on each side, so a day in the local time zone is never cut short.
   */
  async attendanceReport(tenantId: string, from: string, to: string) {
    const problem = validateReportRange(from, to);
    if (problem) throw new BadRequestException(problem);
    const schedule = await this.getSchedule(tenantId);
    const people = await this.db
      .select({ id: employees.id, fullName: employees.fullName })
      .from(employees)
      .where(and(eq(employees.tenantId, tenantId), eq(employees.status, 'active')));
    const lo = new Date(`${from}T00:00:00Z`);
    lo.setUTCDate(lo.getUTCDate() - 1);
    const hi = new Date(`${to}T23:59:59Z`);
    hi.setUTCDate(hi.getUTCDate() + 1);
    const rows = await this.db
      .select()
      .from(attendancePunches)
      .where(and(eq(attendancePunches.tenantId, tenantId), gte(attendancePunches.at, lo), lte(attendancePunches.at, hi)))
      .orderBy(asc(attendancePunches.at));
    const byPerson = new Map<number, Punch[]>();
    for (const r of rows) {
      const list = byPerson.get(r.employeeId) ?? [];
      list.push({ kind: r.kind as 'in' | 'out', at: r.at });
      byPerson.set(r.employeeId, list);
    }
    // Approved leave that overlaps the range, per person, so leave days are not counted as absence.
    const leaveByPerson = new Map<number, Array<{ startDate: string; endDate: string }>>();
    if (people.length > 0) {
      const leaves = await this.db
        .select({ employeeId: leaveRequests.employeeId, startDate: leaveRequests.startDate, endDate: leaveRequests.endDate })
        .from(leaveRequests)
        .where(and(
          eq(leaveRequests.tenantId, tenantId),
          eq(leaveRequests.status, 'approved'),
          inArray(leaveRequests.employeeId, people.map((p) => p.id)),
          lte(leaveRequests.startDate, to),
          gte(leaveRequests.endDate, from),
        ));
      for (const l of leaves) {
        const list = leaveByPerson.get(l.employeeId) ?? [];
        list.push({ startDate: l.startDate, endDate: l.endDate });
        leaveByPerson.set(l.employeeId, list);
      }
    }
    // Per-employee schedule overrides; a null field falls back to the tenant schedule.
    const overrideFor = new Map<number, { startMinute: number | null; graceMinutes: number | null }>();
    if (people.length > 0) {
      const overrides = await this.db
        .select({ id: employees.id, startMinute: employees.scheduleStartMinute, graceMinutes: employees.scheduleGraceMinutes })
        .from(employees)
        .where(and(eq(employees.tenantId, tenantId), inArray(employees.id, people.map((p) => p.id))));
      for (const o of overrides) overrideFor.set(o.id, { startMinute: o.startMinute, graceMinutes: o.graceMinutes });
    }
    const days = [];
    for (const person of people) {
      const onLeave = leaveDays(leaveByPerson.get(person.id) ?? [], from, to);
      const personSchedule = effectiveSchedule(schedule, overrideFor.get(person.id));
      for (const d of attendanceDays(byPerson.get(person.id) ?? [], personSchedule, onLeave)) {
        if (d.day < from || d.day > to) continue;
        days.push({ employeeId: person.id, name: person.fullName, ...d });
      }
    }
    return { schedule, days };
  }

  async setSkills(tenantId: string, employeeId: number, skills: unknown, actor: string, ip: string | null) {
    const n = normalizeSkills(skills);
    if (!n.ok) throw new BadRequestException(n.error);
    await this.employee(tenantId, employeeId);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(employees)
        .set({ skills: n.skills })
        .where(and(eq(employees.id, employeeId), eq(employees.tenantId, tenantId)))
        .returning({ id: employees.id, skills: employees.skills });
      await this.audit.record(actor, `skills.set:${employeeId}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /** Active employees who have the skill. `skill` must already be normalised. */
  findBySkill(tenantId: string, skill: string) {
    return this.db
      .select({ id: employees.id, fullName: employees.fullName, jobTitle: employees.jobTitle, skills: employees.skills })
      .from(employees)
      .where(
        and(
          eq(employees.tenantId, tenantId),
          eq(employees.status, 'active'),
          sql`${employees.skills} @> ${JSON.stringify([skill])}::jsonb`,
        ),
      )
      .orderBy(asc(employees.fullName));
  }

  async addReview(
    tenantId: string,
    employeeId: number,
    input: { period: string; rating: number; strengths?: string; growthAreas?: string },
    actor: string,
    ip: string | null,
  ) {
    const check = validReview(input);
    if (!check.ok) throw new BadRequestException(check.error);
    await this.employee(tenantId, employeeId);
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: performanceReviews.id })
        .from(performanceReviews)
        .where(
          and(
            eq(performanceReviews.employeeId, employeeId),
            eq(performanceReviews.tenantId, tenantId),
            eq(performanceReviews.period, input.period),
          ),
        )
        .limit(1);
      if (existing) throw new ConflictException('A review for this period already exists');
      const [row] = await tx
        .insert(performanceReviews)
        .values({
          tenantId,
          employeeId,
          period: input.period,
          rating: input.rating,
          strengths: input.strengths ?? null,
          growthAreas: input.growthAreas ?? null,
          reviewer: actor,
        })
        .returning();
      await this.audit.record(actor, `review.add:${employeeId}:${input.period}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  reviews(tenantId: string, employeeId: number) {
    return this.db
      .select()
      .from(performanceReviews)
      .where(and(eq(performanceReviews.employeeId, employeeId), eq(performanceReviews.tenantId, tenantId)))
      .orderBy(desc(performanceReviews.id));
  }
}
