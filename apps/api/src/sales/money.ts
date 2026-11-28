/** All money is stored as integer minor units (paise). Tax and discounts use basis points. */

export const MAX_DISCOUNT_BP = 10000;
export const MAX_TAX_BP = 3000;
/** Discounts above this need a second admin to approve (10%). */
export const DISCOUNT_APPROVAL_THRESHOLD_BP = 1000;

export type LineInput = { description: string; quantity: number; unitPriceMinor: number };

export function computeLines(items: LineInput[]) {
  return items.map((i) => ({
    description: i.description.trim(),
    quantity: i.quantity,
    unitPriceMinor: i.unitPriceMinor,
    amountMinor: i.quantity * i.unitPriceMinor,
  }));
}

/** Integer arithmetic only: no floating-point rounding surprises on invoices. */
export function computeTotals(subtotalMinor: number, discountBp: number, taxBp: number) {
  const discountMinor = Math.round((subtotalMinor * discountBp) / 10000);
  const taxable = subtotalMinor - discountMinor;
  const taxMinor = Math.round((taxable * taxBp) / 10000);
  return { subtotalMinor, discountMinor, taxMinor, totalMinor: taxable + taxMinor };
}

export function formatINR(minor: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(minor / 100);
}

export function assertLines(items: LineInput[]): void {
  if (!Array.isArray(items) || items.length === 0) throw new Error('At least one line item is required');
  if (items.length > 100) throw new Error('A quote can have at most 100 line items');
  for (const i of items) {
    if (!i.description || !i.description.trim() || i.description.length > 300) throw new Error('Each item needs a description up to 300 characters');
    if (!Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 10000) throw new Error('Quantity must be a whole number from 1 to 10000');
    if (!Number.isInteger(i.unitPriceMinor) || i.unitPriceMinor < 0 || i.unitPriceMinor > 1e11) throw new Error('Unit price must be a whole number of paise');
  }
}
