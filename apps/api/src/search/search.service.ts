import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { and, eq, ilike, or, sql } from 'drizzle-orm';
import { emailHash } from '../common/crypto';
import { DB, Db } from '../db/db.module';
import { companies, contacts, invoices, leads, projects, quotes, supportTickets } from '../db/schema';
import { likePattern, looksLikeEmail, normaliseQuery, RESULTS_PER_GROUP, SearchGroup } from './search.rules';

export type Hit = { id: number; label: string; sublabel: string; href: string };

/**
 * Searches the admin's records by name, number, domain or email. Contact emails are matched through the
 * stored hash, so no decrypted address is returned.
 */
@Injectable()
export class SearchService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async search(tenantId: string, raw: unknown) {
    const checked = normaliseQuery(raw);
    if (!checked.ok) throw new BadRequestException(checked.error);
    const term = checked.value;
    const pattern = likePattern(term);
    const email = looksLikeEmail(term);
    const lim = RESULTS_PER_GROUP;

    const [contactRows, companyRows, projectRows, quoteRows, invoiceRows, ticketRows, leadRows] = await Promise.all([
      this.db
        .select({ id: contacts.id, name: contacts.name })
        .from(contacts)
        .where(and(eq(contacts.tenantId, tenantId), or(ilike(contacts.name, pattern), email ? eq(contacts.emailHash, emailHash(term)) : sql`false`)))
        .limit(lim),
      this.db
        .select({ id: companies.id, name: companies.name, domain: companies.domain })
        .from(companies)
        .where(and(eq(companies.tenantId, tenantId), or(ilike(companies.name, pattern), ilike(companies.domain, pattern))))
        .limit(lim),
      this.db.select({ id: projects.id, name: projects.name, status: projects.status }).from(projects).where(and(eq(projects.tenantId, tenantId), ilike(projects.name, pattern))).limit(lim),
      this.db.select({ id: quotes.id, number: quotes.number, status: quotes.status }).from(quotes).where(and(eq(quotes.tenantId, tenantId), ilike(quotes.number, pattern))).limit(lim),
      this.db.select({ id: invoices.id, number: invoices.number, status: invoices.status }).from(invoices).where(and(eq(invoices.tenantId, tenantId), ilike(invoices.number, pattern))).limit(lim),
      this.db
        .select({ id: supportTickets.id, number: supportTickets.number, subject: supportTickets.subject, status: supportTickets.status })
        .from(supportTickets)
        .where(and(eq(supportTickets.tenantId, tenantId), or(ilike(supportTickets.number, pattern), ilike(supportTickets.subject, pattern))))
        .limit(lim),
      this.db
        .select({ id: leads.id, name: leads.name, status: leads.status })
        .from(leads)
        .where(and(eq(leads.tenantId, tenantId), or(ilike(leads.name, pattern), email ? eq(leads.emailHash, emailHash(term)) : sql`false`)))
        .limit(lim),
    ]);

    const groups: Record<SearchGroup, Hit[]> = {
      contacts: contactRows.map((r) => ({ id: r.id, label: r.name, sublabel: 'Contact', href: `/admin/dashboard/crm/contacts/${r.id}` })),
      companies: companyRows.map((r) => ({ id: r.id, label: r.name, sublabel: r.domain ?? 'Company', href: '/admin/dashboard/crm' })),
      projects: projectRows.map((r) => ({ id: r.id, label: r.name, sublabel: `Project · ${r.status}`, href: `/admin/dashboard/projects/${r.id}` })),
      quotes: quoteRows.map((r) => ({ id: r.id, label: r.number, sublabel: `Quote · ${r.status}`, href: '/admin/dashboard/sales' })),
      invoices: invoiceRows.map((r) => ({ id: r.id, label: r.number, sublabel: `Invoice · ${r.status}`, href: '/admin/dashboard/sales' })),
      tickets: ticketRows.map((r) => ({ id: r.id, label: `${r.number} ${r.subject}`, sublabel: `Ticket · ${r.status}`, href: '/admin/dashboard/support' })),
      leads: leadRows.map((r) => ({ id: r.id, label: r.name, sublabel: `Enquiry · ${r.status}`, href: '/admin/dashboard/crm' })),
    };
    const total = Object.values(groups).reduce((n, g) => n + g.length, 0);
    return { query: term, total, groups };
  }
}
