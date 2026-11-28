import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { companies, contacts, invoices, proposalTemplates, quoteItems, quotes } from '../db/schema';
import { renderInvoice, renderProposal, renderQuote, DocLine, DocParty, InvoiceDoc, QuoteDoc } from '../pdf/documents';
import { formatDate, formatMoney } from '../pdf/format';
import { itemsText, renderTemplate } from '../proposals/proposal.rules';
import { SalesService } from './sales.service';

/** Builds the PDF documents for quotes, invoices and proposals from stored records. */
@Injectable()
export class SalesDocumentsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly sales: SalesService) {}

  private async partyFor(contactId: number): Promise<{ party: DocParty; companyName: string | null }> {
    const [row] = await this.db
      .select({
        contactName: contacts.name,
        companyName: companies.name,
        address: companies.address,
        gstin: companies.gstin,
        phone: companies.phone,
      })
      .from(contacts)
      .leftJoin(companies, eq(contacts.companyId, companies.id))
      .where(eq(contacts.id, contactId))
      .limit(1);
    if (!row) throw new NotFoundException('Contact not found');
    return {
      companyName: row.companyName ?? null,
      party: {
        name: row.contactName,
        company: row.companyName ?? null,
        address: row.address ?? null,
        gstin: row.gstin ?? null,
        phone: row.phone ?? null,
      },
    };
  }

  private toLines(items: { description: string; quantity: number; unitPriceMinor: number; amountMinor: number }[]): DocLine[] {
    return items.map((i) => ({
      description: i.description,
      quantity: i.quantity,
      unitPriceMinor: Number(i.unitPriceMinor),
      amountMinor: Number(i.amountMinor),
    }));
  }

  async quoteDocument(id: number): Promise<{ buffer: Buffer; number: string }> {
    const quote = await this.sales.getQuote(id);
    const { party } = await this.partyFor(quote.contactId);
    const doc: QuoteDoc = {
      number: quote.number,
      status: quote.status,
      issuedOn: formatDate(quote.sentAt ?? quote.createdAt),
      validUntil: formatDate(quote.validUntil),
      party,
      lines: this.toLines(quote.items),
      subtotalMinor: Number(quote.subtotalMinor),
      discountMinor: Number(quote.discountMinor),
      taxBp: quote.taxBp,
      taxMinor: Number(quote.taxMinor),
      totalMinor: Number(quote.totalMinor),
      notes: quote.notes,
    };
    return { buffer: renderQuote(doc), number: quote.number };
  }

  async invoiceDocument(id: number): Promise<{ buffer: Buffer; number: string }> {
    const inv = await this.sales.getInvoice(id);
    const { party } = await this.partyFor(inv.contactId);
    // Invoices carry totals only. Lines come from the linked quote when there is one.
    let lines: DocLine[] = [];
    if (inv.quoteId) {
      const items = await this.db.select().from(quoteItems).where(eq(quoteItems.quoteId, inv.quoteId));
      lines = this.toLines(items);
    }
    if (lines.length === 0) {
      lines = [{ description: 'Services as agreed', quantity: 1, unitPriceMinor: Number(inv.subtotalMinor), amountMinor: Number(inv.subtotalMinor) }];
    }
    const doc: InvoiceDoc = {
      number: inv.number,
      status: inv.status,
      issuedOn: formatDate(inv.createdAt),
      dueOn: formatDate(inv.dueAt),
      party,
      lines,
      subtotalMinor: Number(inv.subtotalMinor),
      taxMinor: Number(inv.taxMinor),
      totalMinor: Number(inv.totalMinor),
      paidMinor: inv.paidMinor,
      balanceMinor: inv.balanceMinor,
    };
    return { buffer: renderInvoice(doc), number: inv.number };
  }

  /** Renders an active template against one quote. Only the placeholders in proposal.rules.ts are filled. */
  async proposalDocument(quoteId: number, templateId: number): Promise<{ buffer: Buffer; number: string }> {
    const [template] = await this.db.select().from(proposalTemplates).where(eq(proposalTemplates.id, templateId)).limit(1);
    if (!template) throw new NotFoundException('Proposal template not found');
    if (!template.active) throw new NotFoundException('This proposal template is no longer active');
    const quote = await this.sales.getQuote(quoteId);
    const { party, companyName } = await this.partyFor(quote.contactId);
    const lines = this.toLines(quote.items);
    const text = renderTemplate(template.body, {
      client_name: party.name,
      company_name: companyName ?? party.name,
      quote_number: quote.number,
      total: formatMoney(Number(quote.totalMinor)),
      valid_until: formatDate(quote.validUntil) ?? 'on acceptance',
      items: itemsText(lines.map((l) => ({ description: l.description, quantity: l.quantity, amountText: formatMoney(l.amountMinor) }))),
    });
    return { buffer: renderProposal(quote.number, template.name, text), number: quote.number };
  }
}
