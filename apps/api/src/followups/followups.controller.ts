import { BadRequestException, Body, Controller, Get, Ip, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { FollowUpsService } from './followups.service';

const createSchema = z.object({
  contactId: z.number().int().positive(),
  opportunityId: z.number().int().positive().optional(),
  owner: z.string().trim().min(1).max(80),
  dueAt: z.string(),
  note: z.string().trim().max(2000).optional(),
});
const snoozeSchema = z.object({ dueAt: z.string() });

function idOf(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
  return n;
}

@Controller('admin/follow-ups')
@UseGuards(AdminGuard)
export class FollowUpsController {
  constructor(private readonly followUps: FollowUpsService) {}

  @Get()
  list(@Query('owner') owner?: string) {
    return this.followUps.list(owner);
  }

  @Post()
  create(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Contact, owner and due date are required');
    const dueAt = new Date(parsed.data.dueAt);
    if (Number.isNaN(dueAt.getTime())) throw new BadRequestException('Invalid due date');
    return this.followUps.create({ ...parsed.data, dueAt }, req.adminUser as string, ip);
  }

  @Post(':id/complete')
  complete(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.followUps.complete(idOf(id), req.adminUser as string, ip);
  }

  @Post(':id/snooze')
  snooze(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = snoozeSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('New due date is required');
    const dueAt = new Date(parsed.data.dueAt);
    if (Number.isNaN(dueAt.getTime())) throw new BadRequestException('Invalid due date');
    return this.followUps.snooze(idOf(id), dueAt, req.adminUser as string, ip);
  }
}
