import { requestTenant } from '../common/request-tenant';
import { BadRequestException, Body, Controller, Ip, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { AiService } from '../ai/ai.service';
import { buildPolishPrompt, generateScope, validateBrief } from './scope.rules';

@Controller('admin/scope')
@UseGuards(AdminGuard)
export class ScopeController {
  constructor(private readonly ai: AiService) {}

  /** Builds the scope document from a brief. Works without AI. */
  @Post('generate')
  generate(@Body() body: unknown) {
    const checked = validateBrief(body);
    if (!checked.ok) throw new BadRequestException(checked.errors.join('. '));
    return generateScope(checked.brief);
  }

  /**
   * Optional AI polish of the wording. The deterministic scope is always returned, so the caller
   * still has a complete document when no AI provider is configured.
   */
  @Post('polish')
  async polish(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const checked = validateBrief(body);
    if (!checked.ok) throw new BadRequestException(checked.errors.join('. '));
    const doc = generateScope(checked.brief);
    const row = await this.ai.request(requestTenant(req), 'scope_polish', buildPolishPrompt(doc), req.adminUser as string, ip);
    const polished = (row as { output?: string | null }).output ?? null;
    return {
      ...doc,
      polished,
      note: polished ? null : 'AI polish is not available right now. The scope above is complete without it.',
    };
  }
}
