import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { DB, Db } from '../../db/db.module';
import { contacts, invoices, quoteItems } from '../../db/schema';
import { buildSalesVoucherXml } from './tally.rules';

@Injectable()
export class TallyService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** The sales voucher for one invoice, as Tally XML. Lines come from the linked quote, or one line for the total. */
  async invoiceXml(invoiceId: number): Promise<{ filename: string; xml: string }> {
    const [inv] = await this.db.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
    if (!inv) throw new NotFoundException('Invoice not found');
    const [contact] = await this.db.select({ name: contacts.name }).from(contacts).where(eq(contacts.id, inv.contactId)).limit(1);
    const items = inv.quoteId
      ? await this.db.select().from(quoteItems).where(eq(quoteItems.quoteId, inv.quoteId)).orderBy(asc(quoteItems.id))
      : [];
    const lines = items.length > 0
      ? items.map((i) => ({ description: i.description, amountMinor: i.amountMinor }))
      : [{ description: `Invoice ${inv.number}`, amountMinor: inv.subtotalMinor }];

    const company = process.env.TALLY_COMPANY_NAME;
    if (!company) throw new BadRequestException('TALLY_COMPANY_NAME is not set');
    const built = buildSalesVoucherXml({
      company,
      voucherNumber: inv.number,
      date: inv.createdAt,
      partyName: contact?.name ?? `Contact ${inv.contactId}`,
      lines,
      subtotalMinor: inv.subtotalMinor,
      taxMinor: inv.taxMinor,
      totalMinor: inv.totalMinor,
    });
    if (!built.ok) throw new BadRequestException(built.error);
    return { filename: `${inv.number}.xml`, xml: built.value };
  }
}
