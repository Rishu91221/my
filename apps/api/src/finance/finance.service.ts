import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { contacts, expenses, invoices, payments, projects, quotes } from '../db/schema';
import { monthKeys, paiseToRupees, toCsv } from '../analytics/metrics';
import { EXPENSE_CATEGORIES, profitability, totals, validAmount } from './finance.math';
import { isIsoDate, todayIso } from '../workforce/dates';

const MONTH_EXPR = sql`to_char(${payments.createdAt} AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM')`;

@Injectable()
export class FinanceService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  /* ---------- quote and invoice lists ---------- */

  listQuotes(status?: string) {
    return this.db
      .select({
        id: quotes.id,
        number: quotes.number,
        status: quotes.status,
        contactId: quotes.contactId,
        contactName: contacts.name,
        totalMinor: quotes.totalMinor,
        discountBp: quotes.discountBp,
        approvedBy: quotes.approvedBy,
        sentAt: quotes.sentAt,
        decidedAt: quotes.decidedAt,
        createdAt: quotes.createdAt,
      })
      .from(quotes)
      .innerJoin(contacts, eq(contacts.id, quotes.contactId))
      .where(status ? eq(quotes.status, status) : undefined)
      .orderBy(desc(quotes.id))
      .limit(500);
  }

  /** Invoices with paid-to-date and outstanding balance. Refunds reduce what has been paid. */
  async listInvoices(status?: string) {
    const rows = await this.db
      .select({
        id: invoices.id,
        number: invoices.number,
        status: invoices.status,
        contactName: contacts.name,
        totalMinor: invoices.totalMinor,
        dueAt: invoices.dueAt,
        createdAt: invoices.createdAt,
      })
      .from(invoices)
      .innerJoin(contacts, eq(contacts.id, invoices.contactId))
      .where(status ? eq(invoices.status, status) : undefined)
      .orderBy(desc(invoices.id))
      .limit(500);
    if (rows.length === 0) return [];
    const net = await this.db
      .select({
        invoiceId: payments.invoiceId,
        net: sql<number>`coalesce(sum(case when ${payments.kind} = 'payment' then ${payments.amountMinor} else -${payments.amountMinor} end), 0)::float8`,
      })
      .from(payments)
      .where(inArray(payments.invoiceId, rows.map((r) => r.id)))
      .groupBy(payments.invoiceId);
    const netBy = new Map(net.map((n) => [n.invoiceId, Number(n.net)]));
    return rows.map((r) => {
      const paidMinor = netBy.get(r.id) ?? 0;
      return { ...r, paidMinor, outstandingMinor: Math.max(0, r.totalMinor - paidMinor) };
    });
  }

  /* ---------- expenses ---------- */

  listExpenses(filter: { from?: string; to?: string; category?: string }) {
    const conditions = [];
    if (filter.from) conditions.push(gte(expenses.expenseDate, filter.from));
    if (filter.to) conditions.push(lte(expenses.expenseDate, filter.to));
    if (filter.category) conditions.push(eq(expenses.category, filter.category));
    return this.db
      .select({
        id: expenses.id,
        expenseDate: expenses.expenseDate,
        category: expenses.category,
        vendor: expenses.vendor,
        amountMinor: expenses.amountMinor,
        projectId: expenses.projectId,
        projectName: projects.name,
        note: expenses.note,
        recordedBy: expenses.recordedBy,
      })
      .from(expenses)
      .leftJoin(projects, eq(projects.id, expenses.projectId))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(expenses.expenseDate), desc(expenses.id))
      .limit(1000);
  }

  async addExpense(
    actor: string,
    ip: string,
    input: { expenseDate: string; category: string; vendor?: string; amountMinor: number; projectId?: number; note?: string },
  ) {
    if (!isIsoDate(input.expenseDate)) throw new BadRequestException('Expense date must be a real date (YYYY-MM-DD)');
    if (input.expenseDate > todayIso()) throw new BadRequestException('Expenses cannot be dated in the future');
    if (!(EXPENSE_CATEGORIES as readonly string[]).includes(input.category)) throw new BadRequestException('Unknown expense category');
    if (!validAmount(input.amountMinor)) throw new BadRequestException('Amount must be a positive whole number of paise, up to ₹1 crore');
    if (input.projectId) {
      const [p] = await this.db.select({ id: projects.id }).from(projects).where(eq(projects.id, input.projectId)).limit(1);
      if (!p) throw new NotFoundException('Project not found');
    }
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(expenses)
        .values({
          expenseDate: input.expenseDate,
          category: input.category,
          vendor: input.vendor?.trim() || null,
          amountMinor: input.amountMinor,
          projectId: input.projectId ?? null,
          note: input.note?.trim() || null,
          recordedBy: actor,
        })
        .returning();
      await this.audit.record(actor, `Recorded expense ${row.id} (${input.category})`, ip, tx);
      return row;
    });
  }

  /* ---------- profitability ---------- */

  /** Monthly revenue (collected less refunds, Indian time) against expenses (by expense date). */
  async profitability(now: Date, months: number) {
    const keys = monthKeys(now, months);
    const first = `${keys[0]}-01`;
    const revenueRows = await this.db
      .select({
        month: MONTH_EXPR,
        net: sql<number>`coalesce(sum(case when ${payments.kind} = 'refund' then -${payments.amountMinor} else ${payments.amountMinor} end), 0)::float8`,
      })
      .from(payments)
      .where(gte(payments.createdAt, new Date(`${first}T00:00:00+05:30`)))
      .groupBy(MONTH_EXPR);
    const expenseRows = await this.db
      .select({
        month: sql<string>`substr(${expenses.expenseDate}, 1, 7)`,
        total: sql<number>`coalesce(sum(${expenses.amountMinor}), 0)::float8`,
      })
      .from(expenses)
      .where(gte(expenses.expenseDate, first))
      .groupBy(sql`substr(${expenses.expenseDate}, 1, 7)`);

    const rev = new Map(revenueRows.map((r) => [r.month, Number(r.net)]));
    const exp = new Map(expenseRows.map((r) => [r.month, Number(r.total)]));
    const rows = profitability(keys.map((m) => ({ month: m, revenueMinor: rev.get(m) ?? 0, expenseMinor: exp.get(m) ?? 0 })));
    return { months: rows, totals: totals(rows) };
  }

  /* ---------- exports ---------- */

  async exportCsv(name: string, now: Date = new Date()): Promise<{ filename: string; csv: string }> {
    const stamp = todayIso(now);
    if (name === 'quotes') {
      const rows = await this.listQuotes();
      return {
        filename: `nova-quotes-${stamp}.csv`,
        csv: toCsv(['quote', 'contact', 'status', 'total_inr', 'created'], rows.map((r) => [r.number, r.contactName, r.status, paiseToRupees(r.totalMinor), r.createdAt.toISOString().slice(0, 10)])),
      };
    }
    if (name === 'invoices') {
      const rows = await this.listInvoices();
      return {
        filename: `nova-invoices-${stamp}.csv`,
        csv: toCsv(['invoice', 'contact', 'status', 'total_inr', 'paid_inr', 'outstanding_inr', 'due'], rows.map((r) => [r.number, r.contactName, r.status, paiseToRupees(r.totalMinor), paiseToRupees(r.paidMinor), paiseToRupees(r.outstandingMinor), r.dueAt ? r.dueAt.toISOString().slice(0, 10) : ''])),
      };
    }
    if (name === 'expenses') {
      const rows = await this.listExpenses({});
      return {
        filename: `nova-expenses-${stamp}.csv`,
        csv: toCsv(['date', 'category', 'vendor', 'amount_inr', 'project', 'note'], rows.map((r) => [r.expenseDate, r.category, r.vendor ?? '', paiseToRupees(r.amountMinor), r.projectName ?? '', r.note ?? ''])),
      };
    }
    if (name === 'profitability') {
      const p = await this.profitability(now, 12);
      return {
        filename: `nova-profitability-${stamp}.csv`,
        csv: toCsv(['month', 'revenue_inr', 'expenses_inr', 'net_inr'], p.months.map((m) => [m.month, paiseToRupees(m.revenueMinor), paiseToRupees(m.expenseMinor), paiseToRupees(m.netMinor)])),
      };
    }
    throw new BadRequestException('Unknown export');
  }
}
