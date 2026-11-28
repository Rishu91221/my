import { approxWidth, PAGE_HEIGHT, PAGE_WIDTH, PdfWriter } from './pdf.writer';
import { formatMoney, wrapText } from './format';

export const ISSUER_NAME = 'Nova Horizon';
const MARGIN = 50;
const TOP = PAGE_HEIGHT - 56;
const BOTTOM = 70;
const RIGHT = PAGE_WIDTH - MARGIN;

export type DocParty = { name: string; company?: string | null; gstin?: string | null; address?: string | null; phone?: string | null };
export type DocLine = { description: string; quantity: number; unitPriceMinor: number; amountMinor: number };

export type QuoteDoc = {
  number: string;
  status: string;
  issuedOn: string | null;
  validUntil: string | null;
  party: DocParty;
  lines: DocLine[];
  subtotalMinor: number;
  discountMinor: number;
  taxBp: number;
  taxMinor: number;
  totalMinor: number;
  notes?: string | null;
};

export type InvoiceDoc = {
  number: string;
  status: string;
  issuedOn: string | null;
  dueOn: string | null;
  party: DocParty;
  lines: DocLine[];
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  paidMinor: number;
  balanceMinor: number;
};

/** Cursor that starts a new page when the next block would run into the footer. */
class Cursor {
  y = TOP;
  constructor(private readonly doc: PdfWriter) {}
  need(height: number): void {
    if (this.y - height < BOTTOM) {
      this.doc.newPage();
      this.y = TOP;
    }
  }
  advance(by: number): void {
    this.y -= by;
  }
}

function header(doc: PdfWriter, cursor: Cursor, title: string, number: string): void {
  doc.text(MARGIN, cursor.y, 18, ISSUER_NAME, true);
  doc.text(RIGHT - approxWidth(title, 16, true), cursor.y, 16, title, true);
  cursor.advance(18);
  doc.text(RIGHT - approxWidth(number, 10), cursor.y, 10, number);
  cursor.advance(10);
  doc.line(MARGIN, cursor.y, RIGHT, cursor.y, 1, 0.3);
  cursor.advance(22);
}

function metaRow(doc: PdfWriter, cursor: Cursor, label: string, value: string | null): void {
  if (!value) return;
  doc.text(MARGIN, cursor.y, 10, label, true);
  doc.text(MARGIN + 110, cursor.y, 10, value);
  cursor.advance(14);
}

function partyBlock(doc: PdfWriter, cursor: Cursor, party: DocParty): void {
  cursor.need(90);
  doc.text(MARGIN, cursor.y, 10, 'Bill to', true);
  cursor.advance(14);
  const rows = [party.name, party.company, party.address ? `Address: ${party.address}` : null, party.gstin ? `GSTIN: ${party.gstin}` : null, party.phone ? `Phone: ${party.phone}` : null];
  for (const row of rows) {
    if (!row) continue;
    for (const part of wrapText(row, 80)) {
      cursor.need(14);
      doc.text(MARGIN, cursor.y, 10, part);
      cursor.advance(14);
    }
  }
  cursor.advance(10);
}

/** Column x positions. Description is wide, amounts are right aligned. */
const COL = { desc: MARGIN, qty: 330, unitRight: 420, amount: RIGHT };

function itemsTable(doc: PdfWriter, cursor: Cursor, lines: DocLine[]): void {
  cursor.need(40);
  doc.rect(MARGIN, cursor.y - 4, RIGHT - MARGIN, 18, 0.9);
  doc.text(COL.desc + 4, cursor.y, 9, 'Description', true);
  doc.text(COL.qty, cursor.y, 9, 'Qty', true);
  doc.text(COL.unitRight - approxWidth('Unit price', 9, true), cursor.y, 9, 'Unit price', true);
  doc.text(COL.amount - approxWidth('Amount', 9, true), cursor.y, 9, 'Amount', true);
  cursor.advance(22);
  for (const line of lines) {
    const parts = wrapText(line.description, 58);
    cursor.need(16 * Math.max(1, parts.length));
    parts.forEach((part, i) => {
      doc.text(COL.desc + 4, cursor.y, 9, part);
      if (i === 0) {
        const qty = String(line.quantity);
        const unit = formatMoney(line.unitPriceMinor);
        const amount = formatMoney(line.amountMinor);
        doc.text(COL.qty, cursor.y, 9, qty);
        doc.text(COL.unitRight - approxWidth(unit, 9), cursor.y, 9, unit);
        doc.text(COL.amount - approxWidth(amount, 9), cursor.y, 9, amount);
      }
      cursor.advance(14);
    });
    doc.line(MARGIN, cursor.y + 8, RIGHT, cursor.y + 8, 0.3, 0.85);
    cursor.advance(4);
  }
  cursor.advance(10);
}

function totalRow(doc: PdfWriter, cursor: Cursor, label: string, value: string, bold = false): void {
  cursor.need(16);
  doc.text(COL.unitRight - approxWidth(label, 10, bold), cursor.y, 10, label, bold);
  doc.text(COL.amount - approxWidth(value, 10, bold), cursor.y, 10, value, bold);
  cursor.advance(15);
}

function notesBlock(doc: PdfWriter, cursor: Cursor, title: string, text: string): void {
  cursor.need(30);
  doc.text(MARGIN, cursor.y, 10, title, true);
  cursor.advance(14);
  for (const part of wrapText(text, 95)) {
    cursor.need(14);
    doc.text(MARGIN, cursor.y, 10, part);
    cursor.advance(13);
  }
}

export function renderQuote(q: QuoteDoc): Buffer {
  const doc = new PdfWriter();
  const cursor = new Cursor(doc);
  header(doc, cursor, 'QUOTATION', q.number);
  metaRow(doc, cursor, 'Status', q.status.replace(/_/g, ' '));
  metaRow(doc, cursor, 'Issued', q.issuedOn);
  metaRow(doc, cursor, 'Valid until', q.validUntil);
  cursor.advance(6);
  partyBlock(doc, cursor, q.party);
  itemsTable(doc, cursor, q.lines);
  totalRow(doc, cursor, 'Subtotal', formatMoney(q.subtotalMinor));
  if (q.discountMinor > 0) totalRow(doc, cursor, 'Discount', `-${formatMoney(q.discountMinor)}`);
  totalRow(doc, cursor, `GST (${(q.taxBp / 100).toFixed(2)}%)`, formatMoney(q.taxMinor));
  totalRow(doc, cursor, 'Total', formatMoney(q.totalMinor), true);
  cursor.advance(12);
  if (q.notes) notesBlock(doc, cursor, 'Notes', q.notes);
  return doc.build();
}

export function renderInvoice(i: InvoiceDoc): Buffer {
  const doc = new PdfWriter();
  const cursor = new Cursor(doc);
  header(doc, cursor, 'INVOICE', i.number);
  metaRow(doc, cursor, 'Status', i.status);
  metaRow(doc, cursor, 'Issued', i.issuedOn);
  metaRow(doc, cursor, 'Due', i.dueOn);
  cursor.advance(6);
  partyBlock(doc, cursor, i.party);
  itemsTable(doc, cursor, i.lines);
  totalRow(doc, cursor, 'Subtotal', formatMoney(i.subtotalMinor));
  totalRow(doc, cursor, 'GST', formatMoney(i.taxMinor));
  totalRow(doc, cursor, 'Total', formatMoney(i.totalMinor), true);
  totalRow(doc, cursor, 'Paid', formatMoney(i.paidMinor));
  totalRow(doc, cursor, 'Balance due', formatMoney(i.balanceMinor), true);
  return doc.build();
}

/** A proposal is text written from a template, so it is laid out as paragraphs under the quote's header. */
export function renderProposal(number: string, title: string, body: string): Buffer {
  const doc = new PdfWriter();
  const cursor = new Cursor(doc);
  header(doc, cursor, 'PROPOSAL', number);
  cursor.need(30);
  doc.text(MARGIN, cursor.y, 14, title, true);
  cursor.advance(24);
  for (const part of wrapText(body, 92)) {
    cursor.need(15);
    if (part === '') {
      cursor.advance(8);
      continue;
    }
    doc.text(MARGIN, cursor.y, 10, part);
    cursor.advance(14);
  }
  return doc.build();
}
