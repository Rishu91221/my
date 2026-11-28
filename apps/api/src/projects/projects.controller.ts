import { Body, Controller, Get, HttpCode, Ip, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { idParam, parse } from '../common/validate';
import { ProjectsService } from './projects.service';
import { requestTenant } from '../common/request-tenant';

const projectSchema = z.object({
  contactId: z.number().int().positive(),
  quoteId: z.number().int().positive().optional(),
  name: z.string().trim().min(2).max(160),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
});
const milestoneSchema = z.object({ title: z.string().trim().min(2).max(160), dueDate: z.string().optional() });
const milestoneStatusSchema = z.object({ status: z.string() });
const deliverableSchema = z.object({
  title: z.string().trim().min(2).max(160),
  fileUrl: z.string().max(2000),
  milestoneId: z.number().int().positive().optional(),
});
const messageSchema = z.object({ body: z.string().trim().min(1).max(4000) });
const archiveSchema = z.object({ totpCode: z.string().min(6).max(20) });

@Controller('admin/projects')
@UseGuards(AdminGuard)
export class ProjectsController {
  constructor(private readonly projects: ProjectsService, private readonly auth: AuthService) {}

  private actor(req: Request & { adminUser?: string }) {
    return req.adminUser as string;
  }

  @Post()
  create(@Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    return this.projects.create(requestTenant(req), this.actor(req), ip, parse(projectSchema, body));
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.projects.get(idParam(id));
  }

  @Post(':id/archive')
  @HttpCode(200)
  async archive(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(archiveSchema, body);
    await this.auth.requireStepUp(this.actor(req), input.totpCode);
    return this.projects.setArchived(this.actor(req), ip, idParam(id), true);
  }

  @Post(':id/unarchive')
  @HttpCode(200)
  async unarchive(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(archiveSchema, body);
    await this.auth.requireStepUp(this.actor(req), input.totpCode);
    return this.projects.setArchived(this.actor(req), ip, idParam(id), false);
  }

  @Post(':id/milestones')
  addMilestone(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    return this.projects.addMilestone(this.actor(req), ip, idParam(id), parse(milestoneSchema, body));
  }

  @Post('milestones/:id/status')
  @HttpCode(200)
  milestoneStatus(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    return this.projects.setMilestoneStatus(this.actor(req), ip, idParam(id), parse(milestoneStatusSchema, body).status);
  }

  @Post(':id/deliverables')
  addDeliverable(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    return this.projects.addDeliverable(this.actor(req), ip, idParam(id), parse(deliverableSchema, body));
  }

  @Post(':id/messages')
  message(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }) {
    return this.projects.addMessage(this.actor(req), idParam(id), parse(messageSchema, body).body);
  }
}
