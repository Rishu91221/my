import { Body, Controller, Get, HttpCode, Ip, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { idParam, parse } from '../common/validate';
import { requestTenant } from '../common/request-tenant';
import { CrmService } from './crm.service';

const companySchema = z.object({ name: z.string().trim().min(2).max(120), domain: z.string().max(200).optional(), industry: z.string().max(80).optional() });
const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(20).optional(),
  companyId: z.number().int().positive().optional(),
});
const opportunitySchema = z.object({
  contactId: z.number().int().positive(),
  title: z.string().trim().min(2).max(160),
  valueMinor: z.number().int().min(0).max(1e13).optional(),
  companyId: z.number().int().positive().optional(),
  source: z.string().max(80).optional(),
  owner: z.string().max(80).optional(),
});
const stageSchema = z.object({ stage: z.string(), lostReason: z.string().max(300).optional() });
const activitySchema = z.object({
  opportunityId: z.number().int().positive().optional(),
  contactId: z.number().int().positive().optional(),
  kind: z.string(),
  body: z.string().max(5000).optional(),
  dueAt: z.string().optional(),
});
const assignSchema = z.object({ owner: z.string().trim().min(1).max(80) });
const leadStatusSchema = z.object({ status: z.string() });

type AdminReq = Request & { adminUser?: string };

@Controller('admin/crm')
@UseGuards(AdminGuard)
export class CrmController {
  constructor(private readonly crm: CrmService) {}

  private actor(req: AdminReq) {
    return req.adminUser as string;
  }

  @Post('companies')
  createCompany(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.crm.createCompany(requestTenant(req), this.actor(req), ip, parse(companySchema, body));
  }

  @Get('contacts/duplicates')
  duplicates(@Query('email') email: string, @Req() req: AdminReq) {
    return this.crm.findDuplicates(requestTenant(req), String(email ?? ''));
  }

  @Post('contacts')
  createContact(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.crm.createContact(requestTenant(req), this.actor(req), ip, parse(contactSchema, body));
  }

  @Post('opportunities')
  createOpportunity(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.crm.createOpportunity(requestTenant(req), this.actor(req), ip, parse(opportunitySchema, body));
  }

  @Post('opportunities/:id/stage')
  @HttpCode(200)
  moveStage(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    const input = parse(stageSchema, body);
    return this.crm.moveStage(requestTenant(req), this.actor(req), ip, idParam(id), input.stage, input.lostReason);
  }

  @Get('contacts/:id')
  contactProfile(@Param('id') id: string, @Req() req: AdminReq) {
    return this.crm.contactProfile(requestTenant(req), idParam(id));
  }

  @Get('opportunities')
  listOpportunities(@Query('stage') stage: string | undefined, @Req() req: AdminReq) {
    return this.crm.listOpportunities(requestTenant(req), { stage });
  }

  @Get('pipeline')
  pipeline(@Req() req: AdminReq) {
    return this.crm.pipeline(requestTenant(req));
  }

  @Post('activities')
  addActivity(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.crm.addActivity(requestTenant(req), this.actor(req), ip, parse(activitySchema, body));
  }

  @Post('tasks/:id/complete')
  @HttpCode(200)
  completeTask(@Param('id') id: string, @Ip() ip: string, @Req() req: AdminReq) {
    return this.crm.completeTask(requestTenant(req), this.actor(req), ip, idParam(id));
  }

  @Get('tasks/due')
  dueTasks(@Req() req: AdminReq) {
    return this.crm.dueTasks(requestTenant(req));
  }

  @Get('leads')
  listLeads(@Query('status') status: string | undefined, @Query('owner') owner: string | undefined, @Req() req: AdminReq) {
    return this.crm.listLeads(requestTenant(req), { status, owner });
  }

  @Post('leads/:id/assign')
  @HttpCode(200)
  assign(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.crm.assignLead(requestTenant(req), this.actor(req), ip, idParam(id), parse(assignSchema, body).owner);
  }

  @Post('leads/:id/status')
  @HttpCode(200)
  leadStatus(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.crm.setLeadStatus(requestTenant(req), this.actor(req), ip, idParam(id), parse(leadStatusSchema, body).status);
  }

  @Post('leads/:id/convert')
  @HttpCode(200)
  convert(@Param('id') id: string, @Ip() ip: string, @Req() req: AdminReq) {
    return this.crm.convertLead(requestTenant(req), this.actor(req), ip, idParam(id));
  }
}
