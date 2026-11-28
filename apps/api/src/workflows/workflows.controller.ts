import { BadRequestException, Body, Controller, Get, Ip, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { WorkflowsService } from './workflows.service';

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  definition: z.unknown(),
  totpCode: z.string(),
});
const enabledSchema = z.object({ enabled: z.boolean(), totpCode: z.string() });

function idOf(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
  return n;
}

@Controller('admin/workflows')
@UseGuards(AdminGuard)
export class WorkflowsController {
  constructor(private readonly workflows: WorkflowsService, private readonly auth: AuthService) {}

  @Get()
  list() {
    return this.workflows.list();
  }

  @Get('runs')
  runs() {
    return this.workflows.runs();
  }

  @Post()
  async create(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Name, definition and 2FA code are required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.workflows.create(parsed.data.name, parsed.data.definition, actor, ip);
  }

  @Post(':id/enabled')
  async setEnabled(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = enabledSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('enabled and 2FA code are required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.workflows.setEnabled(idOf(id), parsed.data.enabled, actor, ip);
  }

  @Post('process-due')
  async processDue() {
    return { processed: await this.workflows.processDue() };
  }
}
