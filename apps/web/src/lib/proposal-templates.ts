/**
 * Browser-side mirror of apps/api/src/proposals/proposal.rules.ts. The screen uses it to show
 * problems before saving. The server checks again and is the final authority.
 */
export const PROPOSAL_PLACEHOLDERS = ['client_name', 'company_name', 'quote_number', 'total', 'valid_until', 'items'] as const;
export const NAME_MIN = 3;
export const NAME_MAX = 120;
export const BODY_MIN = 20;
export const BODY_MAX = 20000;

const TOKEN = /\{\{\s*([a-zA-Z_]+)\s*\}\}/g;

export function unknownPlaceholders(body: string): string[] {
  const found = new Set<string>();
  for (const m of body.matchAll(TOKEN)) {
    if (!(PROPOSAL_PLACEHOLDERS as readonly string[]).includes(m[1])) found.add(m[1]);
  }
  return [...found];
}

/** Null when the template is acceptable, otherwise the first problem. */
export function templateProblem(name: string, body: string): string | null {
  const n = name.trim();
  if (n.length < NAME_MIN || n.length > NAME_MAX) return `The name must be ${NAME_MIN} to ${NAME_MAX} characters.`;
  const b = body.trim();
  if (b.length < BODY_MIN) return `The body needs at least ${BODY_MIN} characters.`;
  if (b.length > BODY_MAX) return `The body can be at most ${BODY_MAX} characters.`;
  const unknown = unknownPlaceholders(b);
  if (unknown.length > 0) {
    return `Unknown placeholder${unknown.length > 1 ? 's' : ''}: ${unknown.map((u) => `{{${u}}}`).join(', ')}. Allowed: ${PROPOSAL_PLACEHOLDERS.map((p) => `{{${p}}}`).join(', ')}.`;
  }
  return null;
}
