import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { aiRequests, companies, contacts, kbArticles, leads, milestones, projects, projectTasks, projectWipBlocks, quoteItems, quotes, supportTickets } from '../db/schema';
import {
  AiTurn, budgetStatus, buildKnowledgeMessages, buildProposalFacts, buildSummaryPrompt, CATEGORISE_SYSTEM, CONSULTANT_SYSTEM,
  KB_SYSTEM, MAX_OUTPUT_CHARS, parseTicketCategory, pickTop, PROPOSAL_SYSTEM, sanitizeOutput, summariseUsage,
} from './ai.assist.rules';
import { AiStatus, canApprove, costMicros, initialStatus, redactPII, riskOf, Usage, withinBudget } from './ai.rules';
import { buildTaskMessages, FactValue, isTaskKind, openTasksByAssignee, taskHealth, TASKS } from './ai.tasks.rules';

export interface AiProvider {
  price: { inputPerMTok: number; outputPerMTok: number };
  complete(input: { system?: string; messages: AiTurn[]; maxTokens: number }): Promise<{ text: string; model: string; usage: Usage }>;
}
export const AI_PROVIDER = Symbol('AI_PROVIDER');

/** Used until a provider is configured. Every request fails cleanly with a clear message. */
export class UnconfiguredProvider implements AiProvider {
  price = { inputPerMTok: 0, outputPerMTok: 0 };
  async complete(): Promise<never> {
    throw new Error('No AI provider is configured');
  }
}

type Stored = { system?: string; messages: AiTurn[] };
const MAX_TURN = 8000;
const OUTPUT_TOKENS = 1000;

@Injectable()
export class AiService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService, @Inject(AI_PROVIDER) private readonly provider: AiProvider) {}

  /** A plain single-message request, kept for the existing admin screen. */
  request(tenantId: string, kind: string, prompt: string, actor: string, ip: string | null) {
    return this.submit(kind, { messages: [{ role: 'user', content: prompt }] }, actor, ip, tenantId);
  }

  /** The public consultant. Recorded as a low-risk request under a fixed actor, so it is visible to admins. */
  publicConsult(tenantId: string, turns: AiTurn[], ip: string) {
    return this.submit('consultant', { system: CONSULTANT_SYSTEM, messages: turns }, 'public-consultant', ip, tenantId);
  }

  async knowledge(tenantId: string, question: string, actor: string, ip: string | null) {
    const articles = await this.db
      .select({ slug: kbArticles.slug, title: kbArticles.title, body: kbArticles.body })
      .from(kbArticles)
      .where(and(eq(kbArticles.tenantId, tenantId), eq(kbArticles.published, true)))
      .limit(500);
    const top = pickTop(articles, question, 5);
    if (top.length === 0) return { status: 'no_match' as const, output: 'No published article matches that question. Try different words, or ask a team member.' };
    const built = buildKnowledgeMessages(question, top);
    if (!built.ok) throw new BadRequestException(built.error);
    return this.submit('knowledge_answer', { system: KB_SYSTEM, messages: built.value }, actor, ip, tenantId);
  }

  async summary(tenantId: string, transcript: string, actor: string, ip: string | null) {
    const built = buildSummaryPrompt(transcript);
    if (!built.ok) throw new BadRequestException(built.error);
    return this.submit('summarise_meeting', { messages: [{ role: 'user', content: built.value }] }, actor, ip, tenantId);
  }

  async proposal(tenantId: string, quoteId: number, actor: string, ip: string | null) {
    const [q] = await this.db.select().from(quotes).where(and(eq(quotes.tenantId, tenantId), eq(quotes.id, quoteId))).limit(1);
    if (!q) throw new NotFoundException('Quote not found');
    const items = await this.db.select().from(quoteItems).where(and(eq(quoteItems.tenantId, tenantId), eq(quoteItems.quoteId, quoteId)));
    const [c] = await this.db
      .select({ company: companies.name })
      .from(contacts)
      .leftJoin(companies, eq(companies.id, contacts.companyId))
      .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, q.contactId)))
      .limit(1);
    const facts = buildProposalFacts({
      number: q.number,
      company: c?.company ?? null,
      status: q.status,
      currency: q.currency,
      totalMinor: q.totalMinor,
      validUntil: q.validUntil ? q.validUntil.toISOString().slice(0, 10) : null,
      items: items.map((i) => ({ description: i.description, quantity: i.quantity, amountMinor: i.amountMinor })),
    });
    if (!facts.ok) throw new BadRequestException(facts.error);
    return this.submit('draft_proposal', { system: PROPOSAL_SYSTEM, messages: [{ role: 'user', content: facts.value }] }, actor, ip, tenantId);
  }

  async categorise(tenantId: string, ticketId: number, actor: string, ip: string | null) {
    const [t] = await this.db
      .select({ subject: supportTickets.subject, category: supportTickets.category })
      .from(supportTickets)
      .where(and(eq(supportTickets.tenantId, tenantId), eq(supportTickets.id, ticketId)))
      .limit(1);
    if (!t) throw new NotFoundException('Ticket not found');
    const row = await this.submit(
      'categorise_ticket',
      { system: CATEGORISE_SYSTEM, messages: [{ role: 'user', content: `Ticket subject: ${t.subject}\nCurrent category: ${t.category}` }] },
      actor,
      ip,
      tenantId,
    );
    return { ...row, suggestion: row.output ? parseTicketCategory(row.output) : null };
  }

  /** Spend and request counts for one month (UTC), with the budget position. */
  async usage(tenantId: string, month: string | undefined, now: Date = new Date()) {
    const m = month ?? now.toISOString().slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new BadRequestException('Month must be YYYY-MM');
    const start = new Date(`${m}-01T00:00:00Z`);
    const end = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1));
    const rows = await this.db
      .select({ kind: aiRequests.kind, model: aiRequests.model, costMicros: aiRequests.costMicros, status: aiRequests.status })
      .from(aiRequests)
      .where(and(eq(aiRequests.tenantId, tenantId), gte(aiRequests.createdAt, start), lt(aiRequests.createdAt, end)));
    const cap = Number(process.env.AI_MONTHLY_BUDGET_MICROS ?? '0');
    const spent = rows.reduce((s, r) => s + r.costMicros, 0);
    return { month: m, ...summariseUsage(rows), budget: budgetStatus(cap, spent) };
  }

  /** Low-risk kinds run now. Sensitive kinds wait for a second person to approve them. */
  private async submit(kind: string, stored: Stored, actor: string, ip: string | null, tenantId = 'default') {
    const clean: Stored = {
      ...(stored.system ? { system: stored.system } : {}),
      messages: stored.messages.map((m) => ({ role: m.role, content: redactPII(m.content).slice(0, MAX_TURN) })),
    };
    const status = initialStatus(kind);
    const [row] = await this.db
      .insert(aiRequests)
      .values({ tenantId, kind, risk: riskOf(kind), status, requestedBy: actor, input: clean })
      .returning();
    await this.audit.record(actor, `ai.request:${row.id}:${kind}`, ip, undefined, undefined, tenantId);
    if (status === 'approved') return this.run(tenantId, row.id);
    return row;
  }

  /**
   * Runs one of the section 16 tasks. Facts are read inside the caller's tenant only, then passed through the same
   * submit path as every other AI request: redaction, risk, four-eyes approval for sensitive kinds, and cost logging.
   */
  async task(tenantId: string, kind: string, input: { subjectId?: number; text?: string; question?: string }, actor: string, ip: string | null) {
    if (!isTaskKind(kind)) throw new BadRequestException('Unknown AI task');
    const facts = await this.factsFor(tenantId, kind, input);
    const built = buildTaskMessages(kind, facts);
    if (!built.ok) throw new BadRequestException(built.error);
    return this.submit(kind, { system: built.value.system, messages: built.value.messages }, actor, ip, tenantId);
  }

  private async factsFor(tenantId: string, kind: string, input: { subjectId?: number; text?: string; question?: string }): Promise<Record<string, FactValue>> {
    const id = input.subjectId ?? 0;
    const today = new Date().toISOString().slice(0, 10);
    switch (kind) {
      case 'lead_qualification': {
        const [l] = await this.db.select().from(leads).where(and(eq(leads.tenantId, tenantId), eq(leads.id, id))).limit(1);
        if (!l) throw new NotFoundException('Lead not found');
        return { budget: l.budget, source: l.source, utmSource: l.utmSource, score: l.score, status: l.status, createdOn: l.createdAt.toISOString().slice(0, 10) };
      }
      case 'project_brief':
      case 'project_risk':
      case 'resource_recommendation': {
        const [p] = await this.db.select().from(projects).where(and(eq(projects.tenantId, tenantId), eq(projects.id, id))).limit(1);
        if (!p) throw new NotFoundException('Project not found');
        const tasks = await this.db.select({ status: projectTasks.status, dueDate: projectTasks.dueDate, assignee: projectTasks.assignee }).from(projectTasks).where(and(eq(projectTasks.tenantId, tenantId), eq(projectTasks.projectId, id)));
        const mss = await this.db.select({ status: milestones.status }).from(milestones).where(and(eq(milestones.tenantId, tenantId), eq(milestones.projectId, id)));
        const h = taskHealth(tasks.map((t) => ({ status: t.status, dueDate: t.dueDate ? String(t.dueDate).slice(0, 10) : null })), today);
        const base: Record<string, FactValue> = {
          projectName: p.name, status: p.status, dueDate: p.dueDate ? p.dueDate.toISOString().slice(0, 10) : null,
          tasksTotal: h.total, tasksDone: h.done, tasksOverdue: h.overdue, tasksBlocked: h.blocked,
          milestonesAwaitingApproval: mss.filter((m) => m.status === 'awaiting_approval').length,
        };
        if (kind === 'project_risk') {
          const since = new Date(Date.now() - 30 * 86_400_000);
          const blocks = await this.db.select({ id: projectWipBlocks.id }).from(projectWipBlocks).where(and(eq(projectWipBlocks.tenantId, tenantId), eq(projectWipBlocks.projectId, id), gte(projectWipBlocks.createdAt, since)));
          base.wipBlocksLast30Days = blocks.length;
        }
        if (kind === 'resource_recommendation') {
          const load = openTasksByAssignee(tasks.map((t) => ({ assignee: t.assignee ?? null, status: t.status })));
          base.openTasksByAssignee = load.byAssignee;
          base.unassignedOpenTasks = load.unassigned;
        }
        return base;
      }
      case 'analytics_question': {
        const since = new Date(Date.now() - 30 * 86_400_000);
        const [lc] = await this.db.select({ n: sql<number>`count(*)::int` }).from(leads).where(and(eq(leads.tenantId, tenantId), gte(leads.createdAt, since)));
        const [qa] = await this.db.select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${quotes.totalMinor}), 0)::bigint` }).from(quotes).where(and(eq(quotes.tenantId, tenantId), eq(quotes.status, 'accepted')));
        return { question: input.question ?? '', leadsLast30Days: lc?.n ?? 0, quotesAcceptedCount: qa?.n ?? 0, quotesAcceptedTotal: Number(qa?.total ?? 0) };
      }
      case 'support_reply': {
        const [t] = await this.db.select().from(supportTickets).where(and(eq(supportTickets.tenantId, tenantId), eq(supportTickets.id, id))).limit(1);
        if (!t) throw new NotFoundException('Ticket not found');
        return { subject: t.subject, category: t.category, priority: t.priority };
      }
      case 'seo_assist':
      case 'content_assist':
        return { pageText: input.text ?? null, draft: input.text ?? null };
      case 'report_generation':
        return { purpose: input.question ?? null, data: input.text ?? null };
      default:
        throw new BadRequestException(`No facts defined for ${kind}`);
    }
  }

  async list(tenantId: string, limit = 50) {
    return this.db.select().from(aiRequests).where(eq(aiRequests.tenantId, tenantId)).orderBy(desc(aiRequests.id)).limit(limit);
  }

  async decide(tenantId: string, id: number, approve: boolean, actor: string, ip: string | null) {
    const [row] = await this.db.select().from(aiRequests).where(and(eq(aiRequests.tenantId, tenantId), eq(aiRequests.id, id))).limit(1);
    if (!row) throw new NotFoundException('Request not found');
    const check = canApprove(row.requestedBy, actor, row.status as AiStatus);
    if (!check.ok) throw new BadRequestException(check.error);
    await this.audit.record(actor, `ai.${approve ? 'approve' : 'reject'}:${id}`, ip);
    if (!approve) {
      const [updated] = await this.db
        .update(aiRequests)
        .set({ status: 'rejected', approvedBy: actor, decidedAt: new Date() })
        .where(and(eq(aiRequests.tenantId, tenantId), eq(aiRequests.id, id)))
        .returning();
      return updated;
    }
    await this.db.update(aiRequests).set({ status: 'approved', approvedBy: actor, decidedAt: new Date() }).where(and(eq(aiRequests.tenantId, tenantId), eq(aiRequests.id, id)));
    return this.run(tenantId, id);
  }

  private async spentThisMonth(tenantId: string): Promise<number> {
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [row] = await this.db
      .select({ total: sql<string>`coalesce(sum(${aiRequests.costMicros}), 0)` })
      .from(aiRequests)
      .where(and(eq(aiRequests.tenantId, tenantId), gte(aiRequests.createdAt, monthStart)));
    return Number(row?.total ?? 0);
  }

  /** Checks the monthly budget before calling the provider. Budget defaults to 0, so AI is off until set. */
  private async run(tenantId: string, id: number) {
    const [row] = await this.db.select().from(aiRequests).where(and(eq(aiRequests.tenantId, tenantId), eq(aiRequests.id, id))).limit(1);
    if (!row) throw new NotFoundException('Request not found');
    const stored = row.input as Partial<Stored> & { prompt?: string };
    const messages: AiTurn[] = stored.messages ?? [{ role: 'user', content: stored.prompt ?? '' }];
    const system = stored.system;
    const chars = messages.reduce((s, m) => s + m.content.length, 0) + (system?.length ?? 0);
    const cap = Number(process.env.AI_MONTHLY_BUDGET_MICROS ?? '0');
    const estimate = costMicros({ inputTokens: Math.ceil(chars / 4), outputTokens: OUTPUT_TOKENS }, this.provider.price);
    if (!withinBudget(await this.spentThisMonth(tenantId), cap, estimate)) {
      const [updated] = await this.db
        .update(aiRequests)
        .set({ status: 'failed', output: 'Monthly AI budget reached' })
        .where(and(eq(aiRequests.tenantId, tenantId), eq(aiRequests.id, id)))
        .returning();
      return updated;
    }
    try {
      const res = await this.provider.complete({ system, messages, maxTokens: OUTPUT_TOKENS });
      const [updated] = await this.db
        .update(aiRequests)
        .set({
          status: 'completed',
          output: sanitizeOutput(res.text, MAX_OUTPUT_CHARS),
          model: res.model,
          costMicros: costMicros(res.usage, this.provider.price),
        })
        .where(and(eq(aiRequests.tenantId, tenantId), eq(aiRequests.id, id)))
        .returning();
      return updated;
    } catch (e) {
      const [updated] = await this.db
        .update(aiRequests)
        .set({ status: 'failed', output: e instanceof Error ? e.message.slice(0, 300) : 'AI request failed' })
        .where(and(eq(aiRequests.tenantId, tenantId), eq(aiRequests.id, id)))
        .returning();
      return updated;
    }
  }
}
