/**
 * Client company profile rules (blueprint section 8). Pure.
 * GST numbers (GSTIN) are 15 characters: state code, PAN, entity number, check character.
 * The last character is a check digit, so a mistyped GSTIN is caught before it reaches an invoice.
 */
const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const GSTIN_SHAPE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Check character for the first 14 characters, using the GST mod-36 rule with weights 1 and 2 alternating. */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const value = GSTIN_CHARS.indexOf(first14[i]);
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36];
}

/** Returns null when valid, otherwise a message. Empty means the field is cleared, which is allowed. */
export function validateGstin(value: string | null | undefined): string | null {
  if (!value) return null;
  const v = value.trim().toUpperCase();
  if (!GSTIN_SHAPE.test(v)) return 'GST number must be 15 characters in the GSTIN format';
  if (gstinCheckChar(v.slice(0, 14)) !== v[14]) return 'GST number check character is wrong. Please check it';
  return null;
}

export function normalizePhone(value: string | null | undefined): string | null {
  if (!value || !value.trim()) return null;
  return value.trim();
}

export function validatePhone(value: string | null | undefined): string | null {
  const p = normalizePhone(value);
  if (p === null) return null;
  const digits = p.replace(/[\s()-]/g, '');
  if (!/^\+?[0-9]{10,15}$/.test(digits)) return 'Phone must have 10 to 15 digits, optionally starting with +';
  return null;
}
