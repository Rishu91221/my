/**
 * Tally Prime XML export (blueprint section 21, accounting). Pure. Builds one sales voucher per invoice in
 * Tally's import format. Amounts are in rupees with two decimals, as Tally expects.
 */
import { fail, ok, Result } from '../common.rules';

export function xmlEscape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export type VoucherInput = {
  company: string;
  voucherNumber: string;
  date: Date;
  partyName: string;
  lines: { description: string; amountMinor: number }[];
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
};

const rupees = (minor: number) => (minor / 100).toFixed(2);
const tallyDate = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');

export const TALLY_LEDGERS = { sales: 'Sales', gst: 'Output GST' } as const;

/** Checks the totals agree, then builds the import envelope. Refuses a voucher that would not balance. */
export function buildSalesVoucherXml(v: VoucherInput): Result<string> {
  if (!v.company.trim() || !v.partyName.trim()) return fail('Company and party names are required');
  if (!/^[A-Za-z0-9\/\-_]{1,40}$/.test(v.voucherNumber)) return fail('Voucher number has characters Tally does not accept');
  const lineSum = v.lines.reduce((s, l) => s + l.amountMinor, 0);
  if (lineSum !== v.subtotalMinor) return fail('Line amounts do not add up to the subtotal');
  if (v.subtotalMinor + v.taxMinor !== v.totalMinor) return fail('Subtotal and tax do not add up to the total');
  if (v.lines.some((l) => !Number.isInteger(l.amountMinor) || l.amountMinor < 0)) return fail('Line amounts must be whole, non-negative paise');

  const entries = [
    `<LEDGERENTRIES.LIST><LEDGERNAME>${xmlEscape(v.partyName)}</LEDGERNAME><ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><ISPARTYLEDGER>Yes</ISPARTYLEDGER><AMOUNT>-${rupees(v.totalMinor)}</AMOUNT></LEDGERENTRIES.LIST>`,
    `<LEDGERENTRIES.LIST><LEDGERNAME>${TALLY_LEDGERS.sales}</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${rupees(v.subtotalMinor)}</AMOUNT></LEDGERENTRIES.LIST>`,
  ];
  if (v.taxMinor > 0) {
    entries.push(`<LEDGERENTRIES.LIST><LEDGERNAME>${TALLY_LEDGERS.gst}</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${rupees(v.taxMinor)}</AMOUNT></LEDGERENTRIES.LIST>`);
  }

  const xml =
    `<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA>` +
    `<REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${xmlEscape(v.company)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC>` +
    `<REQUESTDATA><TALLYMESSAGE xmlns:UDF="TallyUDF">` +
    `<VOUCHER VCHTYPE="Sales" ACTION="Create" OBJVIEW="Accounting Voucher View">` +
    `<DATE>${tallyDate(v.date)}</DATE><VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>` +
    `<VOUCHERNUMBER>${xmlEscape(v.voucherNumber)}</VOUCHERNUMBER><PARTYLEDGERNAME>${xmlEscape(v.partyName)}</PARTYLEDGERNAME>` +
    `<NARRATION>${xmlEscape(v.lines.map((l) => l.description).join('; ').slice(0, 500))}</NARRATION>` +
    entries.join('') +
    `</VOUCHER></TALLYMESSAGE></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
  return ok(xml);
}
