import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, GoneException } from '@nestjs/common';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { AuditService } from '../common/audit.service';
import { CrmService } from '../crm/crm.service';
import { LifecycleService } from '../lifecycle/lifecycle.service';
import { WorkflowsService } from '../workflows/workflows.service';
import { DB, Db } from '../db/db.module';
import { contacts, invoices, opportunities, payments, quoteItems, quotes, taxSettings } from '../db/schema';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import {
  assertLines, computeLines, computeTotals, DISCOUNT_APPROVAL_THRESHOLD_BP, LineInput, MAX_DISCOUNT_BP, MAX_TAX_BP,
} from './money';

const DEFAULT_TAX_BP = 1800; // 18% GST
const QUOTE_VALID_DAYS = 14;
const INVOICE_DUE_DAYS = 14;

type QuoteInput = {
  contactId?: number;
  opportunityId?: number;
  items: LineInput[];
  discountBp?: number;
  taxBp?: number;
  notes?: string;
  currency?: string;
  validDays?: number;
};

@Injectable()
export class SalesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ConfigToken) private readonly env: Env,
    private readonly audit: AuditService,
    private readonly crm: CrmService,
    private readonly lifecycle: LifecycleService,
    private readonly workflows: WorkflowsService,
  ) {}

  private validateMoney(items: LineInput[], discountBp: number, taxBp: number) {
    try {
      assertLines(items);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    if (!Number.isInteger(discountBp) || discountBp < 0 || discountBp > MAX_DISCOUNT_BP) throw new BadRequestException('Discount must be 0% to 100%');
    if (!Number.isInteger(taxBp) || taxBp < 0 || taxBp > MAX_TAX_BP) throw new BadRequestException('Tax rate is not valid');
  }

  /** Numbers come from the row id, so they are unique without a counter that can race. */
  private numberFor(prefix: string, id: number) {
    return `${prefix}-${new Date().getFullYear()}-${String(id).padStart(4, '0')}`;
  }

  async tax(tenantId: string) {
    const [row] = await this.db.select().from(taxSettings).where(eq(taxSettings.tenantId, tenantId)).limit(1);
    return row ?? { tenantId, taxName: 'GST', defaultTaxBp: DEFAULT_TAX_BP, gstin: null, legalName: 'Nova Horizon', address: null, updatedAt: null };
  }

  async updateTax(tenantId: string, actor: string, ip: string, input: { taxName: string; defaultTaxBp: number; gstin?: string | null; legalName?: string | null; address?: string | null }) {
    const taxName = input.taxName.trim();
    if (!taxName || taxName.length > 40) throw new BadRequestException('Tax name is required');
    if (!Number.isInteger(input.defaultTaxBp) || input.defaultTaxBp < 0 || input.defaultTaxBp > 100000) throw new BadRequestException('Tax rate must be from 0% to 1000%');
    const gstin = input.gstin?.trim() || null;
    if (gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(gstin)) throw new BadRequestException('GSTIN is not valid');
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(taxSettings).values({
        tenantId,
        taxName,
        defaultTaxBp: input.defaultTaxBp,
        gstin,
        legalName: input.legalName?.trim() || null,
        address: input.address?.trim() || null,
        updatedAt: new Date(),
      }).onConflictDoUpdate({
        target: taxSettings.tenantId,
        set: { taxName, defaultTaxBp: input.defaultTaxBp, gstin, legalName: input.legalName?.trim() || null, address: input.address?.trim() || null, updatedAt: new Date() },
      }).returning();
      await this.audit.record(actor, 'Updated tax settings', ip, tx, undefined, tenantId);
      return row;
    });
  }

  async signQuote(tenantId: string, actor: string, ip: string, id: number, input: { name: string; accepted: boolean }) {
    const [quote] = await this.db.select().from(quotes).where(and(eq(quotes.tenantId, tenantId), eq(quotes.id, id))).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    if (quote.status !== 'sent') throw new ConflictException('Only a sent quote can be signed');
    if (!input.accepted) throw new BadRequestException('The signature requires acceptance');
    const name = input.name.trim();
    if (name.length < 2 || name.length > 120) throw new BadRequestException('Signer name is required');
    const hash = createHash('sha256').update(JSON.stringify({
      tenantId, quoteId: id, number: quote.number, totalMinor: quote.totalMinor, signer: name, ip,
    })).digest('hex');
    await this.db.transaction(async (tx) => {
      await tx.update(quotes).set({
        status: 'accepted',
        signatureName: name,
        signatureIp: ip,
        signatureHash: hash,
        signatureAt: new Date(),
        decidedAt: new Date(),
        decisionNote: `E-signed by ${name}`,
        updatedAt: new Date(),
      }).where(and(eq(quotes.tenantId, tenantId), eq(quotes.id, id)));
      await this.audit.record(actor, `E-signed quote ${id} with SHA-256 fingerprint ${hash}`, ip, tx, undefined, tenantId);
    });
    await this.lifecycle.applyEvent(quote.tenantId, 'contact', quote.contactId, 'quote.accepted');
    await this.workflows.emit('quote.accepted', `quote-${id}-signed`, {
      quote: { id, totalMinor: quote.totalMinor, contactId: quote.contactId },
      contactId: quote.contactId,
    });
    return this.getQuote(id);
  }

  async getQuote(id: number) {
    const [quote] = await this.db.select().from(quotes).where(eq(quotes.id, id)).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    const items = await this.db.select().from(quoteItems).where(eq(quoteItems.quoteId, id)).orderBy(asc(quoteItems.id));
    return { ...quote, items };
  }

  async createQuote(tenantId: string, actor: string, ip: string, input: QuoteInput) {
    if (!input.contactId) throw new BadRequestException('A contact is required');
    await this.crm.assertContact(tenantId, input.contactId);
    const discountBp = input.discountBp ?? 0;
    const [tax] = await this.db.select({ defaultTaxBp: taxSettings.defaultTaxBp }).from(taxSettings).where(eq(taxSettings.tenantId, tenantId)).limit(1);
    const taxBp = input.taxBp ?? tax?.defaultTaxBp ?? DEFAULT_TAX_BP;
    this.validateMoney(input.items, discountBp, taxBp);

    const lines = computeLines(input.items);
    const totals = computeTotals(lines.reduce((s, l) => s + l.amountMinor, 0), discountBp, taxBp);
    const needsApproval = discountBp > DISCOUNT_APPROVAL_THRESHOLD_BP;
    const validUntil = new Date(Date.now() + (input.validDays ?? QUOTE_VALID_DAYS) * 86400_000);

    const id = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(quotes)
        .values({
          tenantId,
          number: `tmp-${crypto.randomUUID()}`,
          contactId: input.contactId!,
          opportunityId: input.opportunityId ?? null,
          status: needsApproval ? 'pending_approval' : 'draft',
          currency: input.currency ?? 'INR',
          subtotalMinor: totals.subtotalMinor,
          discountBp,
          discountMinor: totals.discountMinor,
          taxBp,
          taxMinor: totals.taxMinor,
          totalMinor: totals.totalMinor,
          notes: input.notes ?? null,
          validUntil,
          createdBy: actor,
        })
        .returning();
      await tx.update(quotes).set({ number: this.numberFor('Q', row.id) }).where(eq(quotes.id, row.id));
      await tx.insert(quoteItems).values(lines.map((l) => ({ ...l, quoteId: row.id, tenantId })));
      await this.audit.record(actor, `Created quote ${row.id}`, ip, tx, undefined, tenantId);
      return row.id;
    });
    return this.getQuote(id);
  }

  /** Only drafts and quotes awaiting approval can change. Changing a discount needs approval again. */
  async replaceItems(actor: string, ip: string, id: number, input: { items: LineInput[]; discountBp?: number; taxBp?: number; notes?: string }) {
    const quote = await this.getQuote(id);
    if (quote.status !== 'draft' && quote.status !== 'pending_approval') throw new ConflictException('Only draft quotes can be edited');
    const discountBp = input.discountBp ?? quote.discountBp;
    const taxBp = input.taxBp ?? quote.taxBp;
    this.validateMoney(input.items, discountBp, taxBp);

    const lines = computeLines(input.items);
    const totals = computeTotals(lines.reduce((s, l) => s + l.amountMinor, 0), discountBp, taxBp);
    const needsApproval = discountBp > DISCOUNT_APPROVAL_THRESHOLD_BP;

    await this.db.transaction(async (tx) => {
      await this.audit.record(actor, `Edited quote ${id}`, ip, tx);
      await tx.delete(quoteItems).where(eq(quoteItems.quoteId, id));
      await tx.insert(quoteItems).values(lines.map((l) => ({ ...l, quoteId: id })));
      await tx
        .update(quotes)
        .set({
          status: needsApproval ? 'pending_approval' : 'draft',
          approvedBy: null,
          subtotalMinor: totals.subtotalMinor,
          discountBp,
          discountMinor: totals.discountMinor,
          taxBp,
          taxMinor: totals.taxMinor,
          totalMinor: totals.totalMinor,
          notes: input.notes ?? quote.notes,
          updatedAt: new Date(),
        })
        .where(eq(quotes.id, id));
    });
    return this.getQuote(id);
  }

  /** The person who created a quote cannot approve its discount. A second admin must. */
  async approveDiscount(actor: string, ip: string, id: number) {
    const quote = await this.getQuote(id);
    if (quote.status !== 'pending_approval') throw new ConflictException('This quote does not need discount approval');
    if (quote.createdBy === actor) throw new ForbiddenException('Another admin must approve this discount');
    await this.db.transaction(async (tx) => {
      await this.audit.record(actor, `Approved discount on quote ${id}`, ip, tx);
      await tx.update(quotes).set({ status: 'draft', approvedBy: actor, updatedAt: new Date() }).where(eq(quotes.id, id));
    });
    return this.getQuote(id);
  }

  async sendQuote(actor: string, ip: string, id: number) {
    const quote = await this.getQuote(id);
    if (quote.status !== 'draft') throw new ConflictException('Only an approved draft can be sent');
    await this.db.transaction(async (tx) => {
      await this.audit.record(actor, `Sent quote ${id}`, ip, tx);
      await tx.update(quotes).set({ status: 'sent', sentAt: new Date(), updatedAt: new Date() }).where(eq(quotes.id, id));
    });
    if (quote.contactId) await this.lifecycle.applyEvent(quote.tenantId, 'contact', quote.contactId, 'quote.sent');
    return this.getQuote(id);
  }

  /**
   * Accepting or rejecting a sent quote. Used by the admin (for offline decisions) and by the
   * client portal. An accepted quote moves its deal to won. An expired quote cannot be accepted.
   */
  async decide(by: string, ip: string, id: number, outcome: 'accepted' | 'rejected', note?: string) {
    const quote = await this.getQuote(id);
    if (quote.status !== 'sent') throw new ConflictException('Only a sent quote can be accepted or rejected');
    if (outcome === 'accepted' && quote.validUntil && quote.validUntil.getTime() < Date.now()) {
      throw new GoneException('This quote has expired. Ask for a new one.');
    }
    await this.db.transaction(async (tx) => {
      await this.audit.record(by, `Quote ${id} ${outcome}`, ip, tx);
      await tx
        .update(quotes)
        .set({ status: outcome, decidedAt: new Date(), decisionNote: note?.trim() || null, updatedAt: new Date() })
        .where(eq(quotes.id, id));
    });
    if (quote.opportunityId) {
      const [opp] = await this.db.select().from(opportunities).where(eq(opportunities.id, quote.opportunityId)).limit(1);
      if (opp && opp.stage !== 'won' && opp.stage !== 'lost') {
        // The deal belongs to the same tenant as the quote, so the quote's tenant is the one to use.
        if (outcome === 'accepted') await this.crm.moveStage(quote.tenantId, by, ip, opp.id, 'won');
        else await this.crm.moveStage(quote.tenantId, by, ip, opp.id, 'lost', note?.trim() || 'Quote rejected');
      }
    }
    if (outcome === 'accepted') {
      await this.lifecycle.applyEvent(quote.tenantId, 'contact', quote.contactId, 'quote.accepted');
      // Renewal: a client who already reached delivery or support and signs again moves to 'grow'.
      const rec = await this.lifecycle.get(quote.tenantId, 'contact', quote.contactId).catch(() => null);
      if (rec && (rec.stage === 'deliver' || rec.stage === 'support')) {
        await this.lifecycle.applyEvent(quote.tenantId, 'contact', quote.contactId, 'renewal.signed');
      }
      await this.workflows.emit('quote.accepted', `quote-${id}-accepted`, {
        quote: { id, totalMinor: quote.totalMinor, contactId: quote.contactId },
        contactId: quote.contactId,
      });
    }
    return this.getQuote(id);
  }

  /* ---------- invoices ---------- */

  async createInvoice(actor: string, ip: string, quoteId: number) {
    const quote = await this.getQuote(quoteId);
    if (quote.status !== 'accepted') throw new ConflictException('Only an accepted quote can be invoiced');
    const [existing] = await this.db.select({ id: invoices.id }).from(invoices).where(eq(invoices.quoteId, quoteId)).limit(1);
    if (existing) throw new ConflictException('This quote already has an invoice');

    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(invoices)
        .values({
          number: `tmp-${crypto.randomUUID()}`,
          contactId: quote.contactId,
          quoteId,
          currency: quote.currency,
          subtotalMinor: quote.subtotalMinor - quote.discountMinor,
          taxMinor: quote.taxMinor,
          totalMinor: quote.totalMinor,
          dueAt: new Date(Date.now() + INVOICE_DUE_DAYS * 86400_000),
          createdBy: actor,
        })
        .returning();
      await tx.update(invoices).set({ number: this.numberFor('INV', row.id) }).where(eq(invoices.id, row.id));
      await this.audit.record(actor, `Created invoice ${row.id} from quote ${quoteId}`, ip, tx);
      return row.id;
    }).then((id) => this.getInvoice(id));
  }

  /** Net paid = payments minus refunds. */
  private async netPaid(invoiceId: number): Promise<number> {
    const [row] = await this.db
      .select({ net: sql<string>`coalesce(sum(case when ${payments.kind} = 'refund' then -${payments.amountMinor} else ${payments.amountMinor} end), 0)` })
      .from(payments)
      .where(eq(payments.invoiceId, invoiceId));
    return Number(row?.net ?? 0);
  }

  async getInvoice(id: number) {
    const [inv] = await this.db.select().from(invoices).where(eq(invoices.id, id)).limit(1);
    if (!inv) throw new NotFoundException('Invoice not found');
    const paid = await this.netPaid(id);
    const history = await this.db.select().from(payments).where(eq(payments.invoiceId, id)).orderBy(asc(payments.id));
    return { ...inv, paidMinor: paid, balanceMinor: inv.totalMinor - paid, payments: history };
  }

  async recordPayment(actor: string, ip: string, invoiceId: number, input: { amountMinor: number; method?: string; reference?: string }) {
    const inv = await this.getInvoice(invoiceId);
    if (inv.status !== 'open') throw new ConflictException(`This invoice is ${inv.status}`);
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) throw new BadRequestException('Amount must be a positive whole number of paise');
    if (input.amountMinor > inv.balanceMinor) throw new BadRequestException('Payment is more than the balance due');

    await this.db.transaction(async (tx) => {
      await tx.insert(payments).values({
        invoiceId,
        kind: 'payment',
        amountMinor: input.amountMinor,
        method: input.method ?? null,
        reference: input.reference ?? null,
        recordedBy: actor,
      });
      if (input.amountMinor === inv.balanceMinor) {
        await tx.update(invoices).set({ status: 'paid' }).where(eq(invoices.id, invoiceId));
      }
      await this.audit.record(actor, `Payment ${input.amountMinor} on invoice ${invoiceId}`, ip, tx);
    });
    return this.getInvoice(invoiceId);
  }

  async refund(actor: string, ip: string, invoiceId: number, input: { amountMinor: number; reason: string }) {
    const inv = await this.getInvoice(invoiceId);
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) throw new BadRequestException('Amount must be a positive whole number of paise');
    if (!input.reason.trim()) throw new BadRequestException('A reason is needed for a refund');
    if (input.amountMinor > inv.paidMinor) throw new BadRequestException('Refund is more than the amount paid');

    await this.db.transaction(async (tx) => {
      await tx.insert(payments).values({
        invoiceId,
        kind: 'refund',
        amountMinor: input.amountMinor,
        reference: input.reason.trim(),
        recordedBy: actor,
      });
      if (inv.status === 'paid') await tx.update(invoices).set({ status: 'open' }).where(eq(invoices.id, invoiceId));
      await this.audit.record(actor, `Refund ${input.amountMinor} on invoice ${invoiceId}`, ip, tx);
    });
    return this.getInvoice(invoiceId);
  }

  async voidInvoice(actor: string, ip: string, invoiceId: number) {
    const inv = await this.getInvoice(invoiceId);
    if (inv.status !== 'open') throw new ConflictException(`This invoice is already ${inv.status}`);
    if (inv.paidMinor !== 0) throw new ConflictException('Refund the payments before voiding this invoice');
    await this.db.transaction(async (tx) => {
      await this.audit.record(actor, `Voided invoice ${invoiceId}`, ip, tx);
      await tx.update(invoices).set({ status: 'void' }).where(eq(invoices.id, invoiceId));
    });
    return this.getInvoice(invoiceId);
  }

  /** Net revenue per month, in paise. Refunds reduce the month they were issued in. */
  async revenueByMonth() {
    return this.db
      .select({
        month: sql<string>`to_char(${payments.createdAt}, 'YYYY-MM')`,
        netMinor: sql<string>`sum(case when ${payments.kind} = 'refund' then -${payments.amountMinor} else ${payments.amountMinor} end)`,
      })
      .from(payments)
      .groupBy(sql`to_char(${payments.createdAt}, 'YYYY-MM')`)
      .orderBy(sql`to_char(${payments.createdAt}, 'YYYY-MM')`)
      .then((rows) => rows.map((r) => ({ month: r.month, netMinor: Number(r.netMinor) })));
  }
}
