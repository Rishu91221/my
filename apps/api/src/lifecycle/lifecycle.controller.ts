import { BadRequestException, Body, Controller, Get, Ip, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { LifecycleService } from './lifecycle.service';
import { isStage, SUBJECT_TYPES, SubjectType } from './lifecycle.rules';
import { requestTenant } from '../common/request-tenant';

const advanceSchema = z.object({
  to: z.string(),
  reason: z.string().trim().max(300).optional(),
  totpCode: z.string(),
});

function subjectOf(type: string, id: string): { subjectType: SubjectType; subjectId: number } {
  if (!(SUBJECT_TYPES as readonly string[]).includes(type)) throw new BadRequestException('Unknown subject type');
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
  return { subjectType: type as SubjectType, subjectId: n };
}

@Controller('admin/lifecycle')
@UseGuards(AdminGuard)
export class LifecycleController {
  constructor(private readonly lifecycle: LifecycleService, private readonly auth: AuthService) {}

  @Get(':type/:id')
  get(@Param('type') type: string, @Param('id') id: string, @Req() req: Request & { tenantId?: string }) {
    const s = subjectOf(type, id);
    return this.lifecycle.get(requestTenant(req), s.subjectType, s.subjectId);
  }

  @Post(':type/:id/start')
  start(@Param('type') type: string, @Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const s = subjectOf(type, id);
    return this.lifecycle.start(requestTenant(req), s.subjectType, s.subjectId, req.adminUser as string, ip);
  }

  @Post(':type/:id/advance')
  async advance(
    @Param('type') type: string,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request & { adminUser?: string },
    @Ip() ip: string,
  ) {
    const s = subjectOf(type, id);
    const parsed = advanceSchema.safeParse(body);
    if (!parsed.success || !isStage(parsed.data.to)) throw new BadRequestException('Unknown stage');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.lifecycle.advance(requestTenant(req), s.subjectType, s.subjectId, parsed.data.to, actor, ip, parsed.data.reason);
  }
}
