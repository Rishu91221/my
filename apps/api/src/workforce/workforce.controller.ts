import { Body, Controller, Get, HttpCode, Ip, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { idParam, parse } from '../common/validate';
import { requestTenant } from '../common/request-tenant';
import { LEAVE_KINDS, WorkforceService } from './workforce.service';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the date format YYYY-MM-DD');
const departmentSchema = z.object({ name: z.string().trim().min(2).max(80) });
const employeeSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  jobTitle: z.string().trim().min(2).max(120),
  departmentId: z.number().int().positive().optional(),
  startDate: isoDate,
  weeklyCapacityHours: z.number().int().min(1).max(80).default(40),
  skills: z.array(z.string().trim().min(1).max(60)).max(50).default([]),
});
const employeePatchSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    jobTitle: z.string().trim().min(2).max(120),
    departmentId: z.number().int().positive().nullable(),
    weeklyCapacityHours: z.number().int().min(1).max(80),
    skills: z.array(z.string().trim().min(1).max(60)).max(50),
  })
  .partial();
const statusSchema = z.object({
  status: z.enum(['active', 'offboarded']),
  endDate: isoDate.optional(),
});
const leaveSchema = z.object({
  employeeId: z.number().int().positive(),
  kind: z.enum(LEAVE_KINDS).default('annual'),
  startDate: isoDate,
  endDate: isoDate,
  reason: z.string().max(500).optional(),
});
const decisionSchema = z.object({ decision: z.enum(['approved', 'rejected']) });
const timeSchema = z.object({
  employeeId: z.number().int().positive(),
  workDate: isoDate,
  minutes: z.number().int().min(1).max(1440),
  note: z.string().max(300).optional(),
});
const announcementSchema = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(1).max(5000),
  pinned: z.boolean().default(false),
});
const pinSchema = z.object({ pinned: z.boolean() });

type AdminReq = Request & { adminUser?: string };

@Controller('admin/workforce')
@UseGuards(AdminGuard)
export class WorkforceController {
  constructor(private readonly workforce: WorkforceService) {}

  @Get('summary')
  summary(@Req() req: AdminReq) {
    return this.workforce.summary(requestTenant(req));
  }

  @Get('departments')
  departments(@Req() req: AdminReq) {
    return this.workforce.listDepartments(requestTenant(req));
  }

  @Post('departments')
  createDepartment(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.workforce.createDepartment(requestTenant(req), req.adminUser as string, ip, parse(departmentSchema, body).name);
  }

  @Get('employees')
  employees(@Query('status') status: string | undefined, @Query('departmentId') departmentId: string | undefined, @Req() req: AdminReq) {
    return this.workforce.listEmployees(requestTenant(req), {
      status,
      departmentId: departmentId ? idParam(departmentId) : undefined,
    });
  }

  @Post('employees')
  createEmployee(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.workforce.createEmployee(requestTenant(req), req.adminUser as string, ip, parse(employeeSchema, body));
  }

  @Patch('employees/:id')
  updateEmployee(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.workforce.updateEmployee(requestTenant(req), req.adminUser as string, ip, idParam(id), parse(employeePatchSchema, body));
  }

  @Post('employees/:id/status')
  @HttpCode(200)
  setStatus(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    const input = parse(statusSchema, body);
    return this.workforce.setEmployeeStatus(requestTenant(req), req.adminUser as string, ip, idParam(id), input.status, input.endDate);
  }

  @Get('leave')
  leave(@Query('status') status: string | undefined, @Query('employeeId') employeeId: string | undefined, @Req() req: AdminReq) {
    return this.workforce.listLeave(requestTenant(req), { status, employeeId: employeeId ? idParam(employeeId) : undefined });
  }

  @Post('leave')
  requestLeave(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.workforce.requestLeave(requestTenant(req), req.adminUser as string, ip, parse(leaveSchema, body));
  }

  @Post('leave/:id/decision')
  @HttpCode(200)
  decideLeave(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.workforce.decideLeave(requestTenant(req), req.adminUser as string, ip, idParam(id), parse(decisionSchema, body).decision);
  }

  @Get('time')
  time(@Query('employeeId') employeeId: string | undefined, @Query('from') from: string | undefined, @Query('to') to: string | undefined, @Req() req: AdminReq) {
    return this.workforce.listTime(requestTenant(req), {
      employeeId: employeeId ? idParam(employeeId) : undefined,
      from: from ? parse(isoDate, from) : undefined,
      to: to ? parse(isoDate, to) : undefined,
    });
  }

  @Post('time')
  logTime(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.workforce.logTime(requestTenant(req), req.adminUser as string, ip, parse(timeSchema, body));
  }

  @Get('workload')
  workload(@Query('week') week: string | undefined, @Req() req: AdminReq) {
    const day = week ?? new Date().toISOString().slice(0, 10);
    return this.workforce.workload(requestTenant(req), parse(isoDate, day));
  }

  @Get('announcements')
  announcements(@Req() req: AdminReq) {
    return this.workforce.listAnnouncements(requestTenant(req));
  }

  @Post('announcements')
  createAnnouncement(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.workforce.createAnnouncement(requestTenant(req), req.adminUser as string, ip, parse(announcementSchema, body));
  }

  @Post('announcements/:id/pin')
  @HttpCode(200)
  pin(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.workforce.setPinned(requestTenant(req), req.adminUser as string, ip, idParam(id), parse(pinSchema, body).pinned);
  }
}
