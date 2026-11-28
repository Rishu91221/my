import { Body, Controller, Delete, Get, HttpCode, Ip, Param, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { idParam, parse } from '../common/validate';
import { requestTenant } from '../common/request-tenant';
import { ProjectOpsService } from './project-ops.service';

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the date format YYYY-MM-DD');
const PRIORITY = z.enum(['low', 'normal', 'high', 'urgent']);
const TASK_STATUS = z.enum(['todo', 'doing', 'blocked', 'done']);

const projectPatch = z.object({
  name: z.string().trim().min(3).max(160).optional(),
  status: z.enum(['planning', 'active', 'on_hold', 'done']).optional(),
  dueDate: dateString.nullable().optional(),
});
const taskCreate = z.object({
  title: z.string().trim().min(2).max(200),
  priority: PRIORITY.default('normal'),
  assignee: z.string().trim().min(1).max(80).nullable().optional(),
  startDate: dateString.nullable().optional(),
  dueDate: dateString.nullable().optional(),
  milestoneId: z.number().int().positive().nullable().optional(),
  parentTaskId: z.number().int().positive().nullable().optional(),
});
const taskPatch = taskCreate.omit({ parentTaskId: true }).partial().extend({ position: z.number().int().min(0).max(100000).optional() });
const statusSchema = z.object({ status: TASK_STATUS });
const depSchema = z.object({ dependsOnId: z.number().int().positive() });
const timeSchema = z.object({
  employeeId: z.number().int().positive(),
  workDate: dateString,
  minutes: z.number().int().min(1).max(1440),
  note: z.string().max(300).optional(),
});

type AdminReq = Request & { adminUser?: string };

/** Project management: project list with progress, task board, dependencies and time against tasks. */
@Controller('admin/projects')
@UseGuards(AdminGuard)
export class ProjectOpsController {
  constructor(private readonly ops: ProjectOpsService) {}

  @Get()
  list() {
    return this.ops.listProjects();
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.ops.updateProject(requestTenant(req), req.adminUser as string, ip, idParam(id), parse(projectPatch, body));
  }

  @Get(':id/wip-blocks')
  wipBlocks(@Param('id') id: string, @Req() req: AdminReq) {
    return this.ops.wipBlocks(requestTenant(req), idParam(id));
  }

  @Get(':id/wip-limits')
  wipLimits(@Param('id') id: string, @Req() req: AdminReq) {
    return this.ops.wipLimits(requestTenant(req), idParam(id));
  }

  @Put(':id/wip-limits/:status')
  setWipLimit(@Param('id') id: string, @Param('status') status: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    const max = (body as { max?: unknown } | null)?.max ?? null;
    return this.ops.setWipLimit(requestTenant(req), req.adminUser as string, ip, { projectId: idParam(id), status, max });
  }

  @Get(':id/tasks')
  tasks(@Param('id') id: string) {
    return this.ops.listTasks(idParam(id));
  }

  @Get(':id/timeline')
  timeline(@Param('id') id: string) {
    return this.ops.timeline(idParam(id));
  }

  @Post(':id/tasks')
  createTask(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.ops.createTask(req.adminUser as string, ip, idParam(id), parse(taskCreate, body));
  }

  @Patch('tasks/:taskId')
  updateTask(@Param('taskId') taskId: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.ops.updateTask(req.adminUser as string, ip, idParam(taskId), parse(taskPatch, body));
  }

  @Post('tasks/:taskId/status')
  @HttpCode(200)
  setStatus(@Param('taskId') taskId: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.ops.setStatus(requestTenant(req), req.adminUser as string, ip, idParam(taskId), parse(statusSchema, body).status);
  }

  @Post('tasks/:taskId/dependencies')
  @HttpCode(200)
  addDependency(@Param('taskId') taskId: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.ops.addDependency(req.adminUser as string, ip, idParam(taskId), parse(depSchema, body).dependsOnId);
  }

  @Delete('tasks/:taskId/dependencies/:dependsOnId')
  removeDependency(@Param('taskId') taskId: string, @Param('dependsOnId') dependsOnId: string, @Ip() ip: string, @Req() req: AdminReq) {
    return this.ops.removeDependency(req.adminUser as string, ip, idParam(taskId), idParam(dependsOnId));
  }

  @Post('tasks/:taskId/time')
  @HttpCode(200)
  logTime(@Param('taskId') taskId: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.ops.logTaskTime(requestTenant(req), req.adminUser as string, ip, idParam(taskId), parse(timeSchema, body));
  }
}
