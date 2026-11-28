/**
 * Proposal template rules (blueprint section 7). Pure: no database, no I/O.
 * A template is text with {{placeholders}}. Saving refuses placeholders we do not know,
 * so a typo cannot silently reach a client.
 */
export const PROPOSAL_PLACEHOLDERS = ['client_name', 'company_name', 'quote_number', 'total', 'valid_until', 'items'] as const;
export type ProposalPlaceholder = (typeof PROPOSAL_PLACEHOLDERS)[number];

export const TEMPLATE_NAME_MIN = 3;
export const TEMPLATE_NAME_MAX = 120;
export const TEMPLATE_BODY_MIN = 20;
export const TEMPLATE_BODY_MAX = 20000;

const TOKEN = /\{\{\s*([a-zA-Z_]+)\s*\}\}/g;

/** Placeholders in the body that are not in the known list, each reported once. */
export function unknownPlaceholders(body: string): string[] {
  const found = new Set<string>();
  for (const match of body.matchAll(TOKEN)) {
    const key = match[1];
    if (!(PROPOSAL_PLACEHOLDERS as readonly string[]).includes(key)) found.add(key);
  }
  return [...found];
}

/** Replaces known placeholders with their values. Anything without a value is left visible, so a gap is obvious. */
export function renderTemplate(body: string, values: Partial<Record<ProposalPlaceholder, string>>): string {
  return body.replace(TOKEN, (whole, key: string) => {
    if (!(PROPOSAL_PLACEHOLDERS as readonly string[]).includes(key)) return whole;
    const value = values[key as ProposalPlaceholder];
    return value === undefined ? whole : value;
  });
}

/** Numbered list of quote lines for the {{items}} placeholder. `amountText` is already formatted. */
export function itemsText(lines: { description: string; quantity: number; amountText: string }[]): string {
  if (lines.length === 0) return 'No line items.';
  return lines.map((l, i) => `${i + 1}. ${l.description} (qty ${l.quantity}): ${l.amountText}`).join('\n');
}

/** Returns null when the template can be saved, otherwise the first problem found. */
export function validateTemplate(name: string, body: string): string | null {
  const n = name.trim();
  if (n.length < TEMPLATE_NAME_MIN || n.length > TEMPLATE_NAME_MAX) {
    return `The template name must be ${TEMPLATE_NAME_MIN} to ${TEMPLATE_NAME_MAX} characters`;
  }
  const b = body.trim();
  if (b.length < TEMPLATE_BODY_MIN) return `The template body needs at least ${TEMPLATE_BODY_MIN} characters`;
  if (b.length > TEMPLATE_BODY_MAX) return `The template body can be at most ${TEMPLATE_BODY_MAX} characters`;
  const unknown = unknownPlaceholders(b);
  if (unknown.length > 0) {
    return `Unknown placeholder${unknown.length > 1 ? 's' : ''}: ${unknown.map((u) => `{{${u}}}`).join(', ')}. Allowed: ${PROPOSAL_PLACEHOLDERS.map((p) => `{{${p}}}`).join(', ')}`;
  }
  return null;
}
