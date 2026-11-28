import { requestTenant } from '../common/request-tenant';
import { BadRequestException, Body, Controller, Get, Ip, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { idParam, parse } from '../common/validate';
import { AiService } from './ai.service';

const requestSchema = z.object({
  kind: z.string().trim().min(2).max(60).regex(/^[a-z_]+$/),
  prompt: z.string().trim().min(1).max(8000),
});
const decisionSchema = z.object({ approve: z.boolean(), totpCode: z.string() });
const questionSchema = z.object({ question: z.string().trim().min(3).max(500) });
const transcriptSchema = z.object({ transcript: z.string().max(60_000) });
const quoteSchema = z.object({ quoteId: z.number().int().positive() });

@Controller('admin/ai')
@UseGuards(AdminGuard)
export class AiController {
  constructor(private readonly ai: AiService, private readonly auth: AuthService) {}

  private actor(req: Request & { adminUser?: string }) {
    return req.adminUser as string;
  }

  @Get('requests')
  list(@Req() req: Request & { adminUser?: string }) {
    return this.ai.list(requestTenant(req));
  }

  @Post('requests')
  request(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Kind and prompt are required');
    return this.ai.request(requestTenant(req), parsed.data.kind, parsed.data.prompt, this.actor(req), ip);
  }

  @Post('requests/:id/decision')
  async decide(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const n = Number(id);
    if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
    const parsed = decisionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('approve and 2FA code are required');
    await this.auth.requireStepUp(this.actor(req), parsed.data.totpCode);
    return this.ai.decide(requestTenant(req), n, parsed.data.approve, this.actor(req), ip);
  }

  /** Answers a question from published knowledge base articles only, and names the articles used. */
  /** Section 16 tasks. Sensitive by default, so each waits for a second person to approve it. */
  @Post('tasks')
  task(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const b = (body ?? {}) as Record<string, unknown>;
    if (typeof b.kind !== 'string') throw new BadRequestException('Choose a task');
    const subjectId = b.subjectId === undefined ? undefined : Number(b.subjectId);
    if (subjectId !== undefined && (!Number.isInteger(subjectId) || subjectId < 1)) throw new BadRequestException('Subject id is not valid');
    const text = typeof b.text === 'string' ? b.text.slice(0, 8000) : undefined;
    const question = typeof b.question === 'string' ? b.question.slice(0, 500) : undefined;
    return this.ai.task(requestTenant(req), b.kind, { subjectId, text, question }, this.actor(req), ip);
  }

  @Post('knowledge')
  knowledge(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.ai.knowledge(requestTenant(req), parse(questionSchema, body).question, this.actor(req), ip);
  }

  @Post('summaries')
  summary(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.ai.summary(requestTenant(req), parse(transcriptSchema, body).transcript, this.actor(req), ip);
  }

  @Post('proposals')
  proposal(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.ai.proposal(requestTenant(req), parse(quoteSchema, body).quoteId, this.actor(req), ip);
  }

  @Post('tickets/:id/categorise')
  categorise(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.ai.categorise(requestTenant(req), idParam(id), this.actor(req), ip);
  }

  @Get('usage')
  usage(@Query('month') month?: string, @Req() req?: Request & { tenantId?: string }) {
    return this.ai.usage(requestTenant(req ?? {}), month);
  }
}
