import { BadRequestException, Body, Controller, Get, Ip, Param, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { idParam, parse } from '../common/validate';
import { BudgetsService } from './budgets.service';
import { validateBudgetLines } from './budgets.rules';

const replaceSchema = z.object({
  lines: z.unknown(),
  totpCode: z.string(),
});

@Controller('admin/projects')
@UseGuards(AdminGuard)
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService, private readonly auth: AuthService) {}

  @Get(':id/budget')
  get(@Param('id') id: string) {
    return this.budgets.get(idParam(id));
  }

  /** Replacing a budget changes what the business has allowed to be spent, so it needs a 2FA step-up. */
  @Put(':id/budget')
  async replace(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = parse(replaceSchema, body);
    const checked = validateBudgetLines(parsed.lines);
    if (!checked.ok) throw new BadRequestException(checked.error);
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.totpCode);
    return this.budgets.replace(actor, ip, idParam(id), checked.value);
  }
}
