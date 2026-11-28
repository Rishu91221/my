import { Body, Controller, Get, HttpCode, Ip, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { idParam, parse } from '../common/validate';
import { CATEGORIES, PRIORITIES, TICKET_STATUSES } from './sla';
import { SupportService } from './support.service';
import { requestTenant } from '../common/request-tenant';

const priorityEnum = z.enum(PRIORITIES);
const categoryEnum = z.enum(CATEGORIES);
const statusEnum = z.enum(TICKET_STATUSES);

const createSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  body: z.string().trim().min(1).max(5000),
  contactId: z.number().int().positive().optional(),
  category: categoryEnum.default('general'),
  priority: priorityEnum.default('normal'),
  assignee: z.string().trim().min(1).max(80).optional(),
});
const noteSchema = z.object({ kind: z.enum(['internal', 'reply']), body: z.string().trim().min(1).max(5000) });
const statusSchema = z.object({ status: statusEnum });
const assignSchema = z.object({ assignee: z.string().trim().min(1).max(80).nullable() });
const prioritySchema = z.object({ priority: priorityEnum });
const articleSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{3,80}$/, 'Use lowercase letters, numbers and dashes'),
  title: z.string().trim().min(3).max(160),
  category: z.string().trim().min(2).max(60).default('general'),
  body: z.string().trim().min(1).max(50000),
  published: z.boolean().default(false),
});
const articlePatchSchema = articleSchema.partial();

type AdminReq = Request & { adminUser?: string };

@Controller('admin/support')
@UseGuards(AdminGuard)
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Post('tickets')
  create(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.support.createTicket(requestTenant(req), req.adminUser as string, ip, parse(createSchema, body));
  }

  @Get('tickets')
  list(
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('assignee') assignee?: string,
    @Query('category') category?: string,
    @Query('q') q?: string,
  ) {
    return this.support.listTickets({ status, priority, assignee, category, q });
  }

  @Get('tickets/:id')
  get(@Param('id') id: string) {
    return this.support.getTicket(idParam(id));
  }

  @Post('tickets/:id/notes')
  @HttpCode(200)
  note(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.support.addNote(req.adminUser as string, ip, idParam(id), parse(noteSchema, body));
  }

  @Post('tickets/:id/status')
  @HttpCode(200)
  status(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.support.setStatus(req.adminUser as string, ip, idParam(id), parse(statusSchema, body).status);
  }

  @Post('tickets/:id/assign')
  @HttpCode(200)
  assign(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.support.assign(req.adminUser as string, ip, idParam(id), parse(assignSchema, body).assignee);
  }

  @Post('tickets/:id/priority')
  @HttpCode(200)
  priority(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.support.setPriority(req.adminUser as string, ip, idParam(id), parse(prioritySchema, body).priority);
  }

  @Post('escalate')
  @HttpCode(200)
  escalate(@Ip() ip: string, @Req() req: AdminReq) {
    return this.support.escalateBreaches(req.adminUser as string, ip);
  }

  @Get('summary')
  summary() {
    return this.support.summary();
  }

  @Get('kb')
  listArticles() {
    return this.support.listArticles(false);
  }

  @Post('kb')
  createArticle(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.support.createArticle(req.adminUser as string, ip, parse(articleSchema, body));
  }

  @Put('kb/:id')
  updateArticle(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.support.updateArticle(req.adminUser as string, ip, idParam(id), parse(articlePatchSchema, body));
  }
}

