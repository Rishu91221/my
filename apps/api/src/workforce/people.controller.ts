import { BadRequestException, Body, Controller, Get, Ip, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { PeopleService } from './people.service';
import { normalizeSkills } from './skills.rules';
import { validateSchedule } from './people.rules';
import { requestTenant } from '../common/request-tenant';

const itemSchema = z.object({ item: z.string() });
const offboardSchema = z.object({ endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), totpCode: z.string() });
const punchSchema = z.object({ kind: z.enum(['in', 'out']) });
const skillsSchema = z.object({ skills: z.array(z.string()).max(200) });
const reviewSchema = z.object({
  period: z.string().max(20),
  rating: z.number(),
  strengths: z.string().max(2000).optional(),
  growthAreas: z.string().max(2000).optional(),
  totpCode: z.string(),
});

function idOf(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
  return n;
}

@Controller('admin/people')
@UseGuards(AdminGuard)
export class PeopleController {
  constructor(private readonly people: PeopleService, private readonly auth: AuthService) {}

  /** An employee's override, the tenant schedule, and the effective schedule. */
  @Get(':id/schedule')
  employeeSchedule(@Param('id') id: string, @Req() req: Request & { adminUser?: string }) {
    const n = Number(id);
    if (!Number.isInteger(n) || n < 1) throw new BadRequestException('Employee id is not valid');
    return this.people.getEmployeeSchedule(requestTenant(req), n);
  }

  /** Sets one employee's working-hours override. Null fields fall back to the tenant schedule. */
  @Put(':id/schedule')
  async setEmployeeSchedule(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const n = Number(id);
    if (!Number.isInteger(n) || n < 1) throw new BadRequestException('Employee id is not valid');
    return this.people.setEmployeeSchedule(requestTenant(req), n, body, req.adminUser as string, ip);
  }

  @Get(':id/offboarding')
  checklist(@Param('id') id: string, @Req() req: Request & { adminUser?: string }) {
    return this.people.checklist(requestTenant(req), idOf(id));
  }

  @Post(':id/offboarding/items')
  complete(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = itemSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Item is required');
    return this.people.completeItem(requestTenant(req), idOf(id), parsed.data.item, req.adminUser as string, ip);
  }

  @Post(':id/offboard')
  async offboard(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = offboardSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('End date (YYYY-MM-DD) and 2FA code are required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.people.offboard(requestTenant(req), idOf(id), parsed.data.endDate, actor, ip);
  }

  @Post(':id/attendance')
  punch(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = punchSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('kind must be in or out');
    return this.people.punch(requestTenant(req), idOf(id), parsed.data.kind, req.adminUser as string, ip);
  }

  @Get('schedule')
  schedule(@Req() req: Request) {
    return this.people.getSchedule(requestTenant(req));
  }

  @Put('schedule')
  setSchedule(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const checked = validateSchedule(body);
    if (!checked.ok) throw new BadRequestException(checked.error);
    return this.people.setSchedule(requestTenant(req), checked.value, req.adminUser as string, ip);
  }

  /** Late arrival, worked time and missing check-outs for every active employee, for up to 31 days. */
  @Get('attendance-report')
  attendanceReport(@Query('from') from: string, @Query('to') to: string, @Req() req: Request) {
    return this.people.attendanceReport(requestTenant(req), from, to);
  }

  @Get(':id/attendance')
  attendance(@Param('id') id: string, @Query('from') from: string, @Query('to') to: string, @Req() req: Request & { adminUser?: string }) {
    const f = new Date(from);
    const t = new Date(to);
    if (Number.isNaN(f.getTime()) || Number.isNaN(t.getTime()) || t < f) throw new BadRequestException('Valid from and to dates are required');
    return this.people.attendance(requestTenant(req), idOf(id), f, t);
  }

  @Post(':id/skills')
  setSkills(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = skillsSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('A list of skills is required');
    return this.people.setSkills(requestTenant(req), idOf(id), parsed.data.skills, req.adminUser as string, ip);
  }

  /** Active employees with one skill. The query is normalised the same way as stored skills. */
  @Get('skills/search')
  findBySkill(@Query('skill') skill: string | undefined, @Req() req: Request & { adminUser?: string }) {
    const n = normalizeSkills([skill ?? '']);
    if (!n.ok || n.skills.length !== 1) throw new BadRequestException('Enter one skill to search for');
    return this.people.findBySkill(requestTenant(req), n.skills[0]);
  }

  @Get(':id/reviews')
  reviews(@Param('id') id: string, @Req() req: Request & { adminUser?: string }) {
    return this.people.reviews(requestTenant(req), idOf(id));
  }

  /** Reviews are sensitive, so adding one needs a 2FA code. */
  @Post(':id/reviews')
  async addReview(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Period, rating (1 to 5) and 2FA code are required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    const { totpCode: _code, ...review } = parsed.data;
    return this.people.addReview(requestTenant(req), idOf(id), review, actor, ip);
  }
}
