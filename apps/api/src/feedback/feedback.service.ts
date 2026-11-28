import { Inject, Injectable } from '@nestjs/common';
import { gte } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { supportTickets } from '../db/schema';
import { CATEGORIES, TICKET_STATUSES } from '../support/sla';
import { SupportService } from '../support/support.service';
import { averageHours, countBy, csatSummary, feedbackBody, FeedbackType, slaSummary } from './feedback.rules';

const DAY_MS = 86_400_000;

@Injectable()
export class FeedbackService {
  constructor(@Inject(DB) private readonly db: Db, private readonly support: SupportService) {}

  /** Opens a support ticket in the bug or feature category. Returns the ticket number as the reference. */
  async submit(input: { type: FeedbackType; title: string; details: string; email?: string }, ip: string) {
    const ticket = await this.support.createTicket('default', 'public-form', ip, {
      subject: input.title,
      body: feedbackBody(input),
      category: input.type,
      priority: 'normal',
    });
    return { reference: ticket.number };
  }

  async analytics(days: number, now: Date = new Date()) {
    const since = new Date(now.getTime() - days * DAY_MS);
    const rows = await this.db
      .select({
        category: supportTickets.category,
        status: supportTickets.status,
        createdAt: supportTickets.createdAt,
        firstResponseAt: supportTickets.firstResponseAt,
        resolvedAt: supportTickets.resolvedAt,
        resolutionDueAt: supportTickets.resolutionDueAt,
        csatScore: supportTickets.csatScore,
      })
      .from(supportTickets)
      .where(gte(supportTickets.createdAt, since))
      .limit(10000);

    const firstResponse = rows.filter((r) => r.firstResponseAt).map((r) => ({ from: r.createdAt, to: r.firstResponseAt as Date }));
    const resolution = rows.filter((r) => r.resolvedAt).map((r) => ({ from: r.createdAt, to: r.resolvedAt as Date }));
    const scores = rows.map((r) => r.csatScore).filter((s): s is number => typeof s === 'number');
    const byCategory = countBy(rows.map((r) => r.category), CATEGORIES);
    const csat = csatSummary(scores);

    return {
      windowDays: days,
      from: since.toISOString(),
      to: now.toISOString(),
      total: rows.length,
      byCategory,
      byStatus: countBy(rows.map((r) => r.status), TICKET_STATUSES),
      sla: slaSummary(rows.map((r) => ({ status: r.status, resolutionDueAt: r.resolutionDueAt })), now),
      avgFirstResponseHours: averageHours(firstResponse),
      avgResolutionHours: averageHours(resolution),
      csat,
      csatAverage: csat.average,
      csatResponses: csat.responses,
      feedbackRequests: { bug: byCategory.bug ?? 0, feature: byCategory.feature ?? 0 },
    };
  }
}
