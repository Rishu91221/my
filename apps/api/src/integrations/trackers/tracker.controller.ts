import { BadRequestException, Controller, Headers, HttpCode, Ip, Param, Post, Req, UseGuards, ForbiddenException, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../../auth/admin.guard';
import { AuditService } from '../../common/audit.service';
import { RateLimitService } from '../../common/rate-limit.service';
import { idParam } from '../../common/validate';
import { DB, Db } from '../../db/db.module';
import { integrationEvents } from '../../db/schema';
import { guardWebhook } from '../webhook-guard';
import { linkIssue, TrackerService } from './tracker.service';
import { deliveryId, verifyGithubSignature, verifyGitlabToken } from './tracker.rules';

@Controller()
export class TrackerController {
  constructor(
    private readonly tracker: TrackerService,
    private readonly audit: AuditService,
    private readonly limiter: RateLimitService,
    @Inject(DB) private readonly db: Db,
  ) {}

  @Post('admin/integrations/github/tickets/:id/issue')
  @UseGuards(AdminGuard)
  async github(@Param('id') id: string, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const actor = req.adminUser as string;
    const out = await this.tracker.createGithubIssue(idParam(id));
    await linkIssue(this.db, idParam(id), actor, 'GitHub', out.url);
    await this.audit.record(actor, `Created GitHub issue for ticket ${id}`, ip);
    return out;
  }

  @Post('admin/integrations/gitlab/tickets/:id/issue')
  @UseGuards(AdminGuard)
  async gitlab(@Param('id') id: string, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const actor = req.adminUser as string;
    const out = await this.tracker.createGitlabIssue(idParam(id));
    await linkIssue(this.db, idParam(id), actor, 'GitLab', out.url);
    await this.audit.record(actor, `Created GitLab issue for ticket ${id}`, ip);
    return out;
  }

  @Post('public/integrations/github/webhook')
  @HttpCode(200)
  async githubHook(
    @Req() req: Request & { rawBody?: Buffer },
    @Ip() ip: string,
    @Headers('x-hub-signature-256') sig: string | undefined,
    @Headers('x-github-delivery') delivery: string | undefined,
    @Headers('x-github-event') event: string | undefined,
  ) {
    await guardWebhook(this.limiter, 'github', ip);
    const secret = process.env.GITHUB_WEBHOOK_SECRET;
    if (!secret) throw new ServiceUnavailableException('GitHub webhook is not configured');
    if (!req.rawBody) throw new BadRequestException('Raw body was not captured');
    if (!verifyGithubSignature(req.rawBody, sig, secret)) throw new ForbiddenException('Signature does not match');
    return this.store('github', delivery, event ?? 'unknown', req.body);
  }

  @Post('public/integrations/gitlab/webhook')
  @HttpCode(200)
  async gitlabHook(@Req() req: Request, @Ip() ip: string, @Headers('x-gitlab-token') token: string | undefined, @Headers('x-gitlab-event') event: string | undefined) {
    await guardWebhook(this.limiter, 'gitlab', ip);
    const secret = process.env.GITLAB_WEBHOOK_SECRET;
    if (!secret) throw new ServiceUnavailableException('GitLab webhook is not configured');
    if (!verifyGitlabToken(token, secret)) throw new ForbiddenException('Token does not match');
    const id = req.headers['x-gitlab-event-uuid'] ?? req.headers['idempotency-key'];
    return this.store('gitlab', typeof id === 'string' ? id : undefined, event ?? 'unknown', req.body);
  }

  private async store(provider: string, delivery: string | undefined, type: string, payload: unknown) {
    const id = deliveryId(delivery);
    if (!id.ok) throw new BadRequestException(id.error);
    const rows = await this.db
      .insert(integrationEvents)
      .values({ id: `${provider}:${id.value}`, provider, type, payload: payload as Record<string, unknown> })
      .onConflictDoNothing()
      .returning({ id: integrationEvents.id });
    return { stored: rows.length > 0 };
  }
}
