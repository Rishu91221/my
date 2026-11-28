/**
 * AI assistance rules (blueprint section 16): message shapes, provider payloads, output cleaning, article
 * retrieval, prompts for each assistant, and usage summaries. Pure: no I/O and no framework imports.
 */
import { fail, ok, Result } from '../integrations/common.rules';
import { redactPII, Usage } from './ai.rules';

export type AiTurn = { role: 'user' | 'assistant'; content: string };

export const MAX_HISTORY_TURNS = 6;
export const MAX_TURN_CHARS = 1000;
export const MAX_OUTPUT_CHARS = 4000;
export const MAX_KB_EXCERPT_CHARS = 1500;
export const TICKET_CATEGORIES = ['general', 'billing', 'bug', 'feature', 'access', 'project'] as const;

export const CONSULTANT_SYSTEM =
  'You help a visitor describe a software project for Nova Horizon, a digital engineering company. ' +
  'Ask one question at a time about the goal, the users, the main features, the timeline and a budget range. ' +
  'Never quote a price or promise a delivery date. If the visitor wants a person, suggest booking a consultation at /book. ' +
  'Keep each reply under 120 words. Do not ask for personal contact details; the booking form collects them.';

export const KB_SYSTEM =
  'Answer the question using only the articles provided. If the articles do not contain the answer, say so plainly. ' +
  'Name the slug of each article you used in square brackets, like [billing-faq]. Keep the answer under 200 words.';

export const PROPOSAL_SYSTEM =
  'Draft a short proposal introduction and a plain-English scope summary from the facts given. ' +
  'State only the total given; do not add prices, discounts or dates that are not in the facts. Do not name any person.';

export const CATEGORISE_SYSTEM = `Reply with exactly one word from: ${TICKET_CATEGORIES.join(', ')}.`;

const ROLES = new Set(['user', 'assistant']);

/** An Anthropic Messages API request body. The system prompt is optional and sent separately. */
export function buildMessagesBody(input: { model: string; system?: string; messages: AiTurn[]; maxTokens: number }): Result<Record<string, unknown>> {
  if (!input.model || input.model.length > 100) return fail('Model name is not set');
  if (input.messages.length === 0) return fail('At least one message is needed');
  for (const m of input.messages) {
    if (!ROLES.has(m.role)) return fail('Message role is not valid');
    if (typeof m.content !== 'string' || m.content.trim().length === 0) return fail('Message content is empty');
  }
  if (!Number.isInteger(input.maxTokens) || input.maxTokens < 1 || input.maxTokens > 4096) return fail('Output limit is out of range');
  return ok({
    model: input.model,
    max_tokens: input.maxTokens,
    ...(input.system ? { system: input.system } : {}),
    messages: input.messages.map((m) => ({ role: m.role, content: m.content })),
  });
}

/** Reads the reply text and token counts. A reply with no text is an error, not an empty answer. */
export function parseMessagesResponse(json: unknown): Result<{ text: string; model: string; usage: Usage }> {
  if (json === null || typeof json !== 'object') return fail('Provider reply was not an object');
  const j = json as { content?: unknown; model?: unknown; usage?: { input_tokens?: unknown; output_tokens?: unknown } };
  const blocks = Array.isArray(j.content) ? (j.content as Array<{ type?: unknown; text?: unknown }>) : [];
  const text = blocks.filter((b) => b.type === 'text' && typeof b.text === 'string').map((b) => b.text as string).join('\n').trim();
  if (!text) return fail('Provider reply had no text');
  return ok({
    text,
    model: typeof j.model === 'string' ? j.model : 'unknown',
    usage: {
      inputTokens: Number(j.usage?.input_tokens ?? 0) || 0,
      outputTokens: Number(j.usage?.output_tokens ?? 0) || 0,
    },
  });
}

/** Removes markup and contact details from model output, then caps its length. Output is shown as plain text. */
export function sanitizeOutput(text: string, max = MAX_OUTPUT_CHARS): string {
  const noTags = text.replace(/<[^>]*>/g, '');
  return redactPII(noTags).trim().slice(0, max);
}

/** The public consultant's history and new message. Roles are fixed, lengths are capped, the count is limited. */
export function validateConsultantTurns(history: unknown, message: unknown): Result<AiTurn[]> {
  if (typeof message !== 'string' || message.trim().length === 0) return fail('Write a message first');
  if (message.length > MAX_TURN_CHARS) return fail(`Keep each message under ${MAX_TURN_CHARS} characters`);
  const past = history ?? [];
  if (!Array.isArray(past)) return fail('History must be a list');
  if (past.length > MAX_HISTORY_TURNS) return fail(`Keep at most ${MAX_HISTORY_TURNS} earlier messages`);
  const turns: AiTurn[] = [];
  for (const t of past as Array<{ role?: unknown; content?: unknown }>) {
    if (typeof t.role !== 'string' || !ROLES.has(t.role)) return fail('History role is not valid');
    if (typeof t.content !== 'string' || t.content.trim().length === 0 || t.content.length > MAX_TURN_CHARS) return fail('History message is not valid');
    turns.push({ role: t.role as 'user' | 'assistant', content: t.content });
  }
  turns.push({ role: 'user', content: message.trim() });
  return ok(turns);
}

const STOPWORDS = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'how', 'what', 'can', 'you', 'are', 'our', 'from', 'into', 'your', 'does', 'have', 'has', 'when', 'where', 'why', 'who', 'not', 'but', 'all', 'any', 'use']);

/** Lower-case words of three or more letters or digits, without stop words. */
export function tokenize(text: string): string[] {
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return Array.from(new Set(words));
}

/** Title matches count three times, body matches once. Only articles that match at least one word are kept. */
export function scoreArticle(article: { title: string; body: string }, terms: string[]): number {
  const titleWords = new Set(tokenize(article.title));
  const bodyWords = new Set(tokenize(article.body));
  let score = 0;
  for (const t of terms) {
    if (titleWords.has(t)) score += 3;
    if (bodyWords.has(t)) score += 1;
  }
  return score;
}

/** The best matches, highest score first, ties broken by slug so the order is stable. */
export function pickTop<T extends { slug: string; title: string; body: string }>(articles: T[], question: string, n = 5): T[] {
  const terms = tokenize(question);
  if (terms.length === 0) return [];
  return articles
    .map((a) => ({ a, score: scoreArticle(a, terms) }))
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score || x.a.slug.localeCompare(y.a.slug))
    .slice(0, n)
    .map((x) => x.a);
}

export function buildKnowledgeMessages(question: string, articles: Array<{ slug: string; title: string; body: string }>): Result<AiTurn[]> {
  const q = question.trim();
  if (q.length < 3 || q.length > 500) return fail('Question must be 3 to 500 characters');
  if (articles.length === 0) return fail('No articles to answer from');
  const context = articles.map((a) => `[${a.slug}] ${a.title}\n${a.body.slice(0, MAX_KB_EXCERPT_CHARS)}`).join('\n\n---\n\n');
  return ok([{ role: 'user', content: `Question: ${q}\n\nArticles:\n${context}` }]);
}

export const SUMMARY_MIN_CHARS = 200;
export const SUMMARY_MAX_CHARS = 60_000;

export function buildSummaryPrompt(transcript: string): Result<string> {
  const t = transcript.trim();
  if (t.length < SUMMARY_MIN_CHARS) return fail(`A transcript needs at least ${SUMMARY_MIN_CHARS} characters`);
  if (t.length > SUMMARY_MAX_CHARS) return fail(`A transcript can be at most ${SUMMARY_MAX_CHARS} characters`);
  return ok(
    'Summarise this meeting transcript for the team. Use these headings: Decisions, Action items (with the owner, only if the transcript names one), Open questions, Risks. Do not invent names or dates.\n\n' +
      t,
  );
}

/** Facts for a proposal draft. Only the company name, quote number, status, total and line items are included, never a person's name or contact details. */
export function buildProposalFacts(input: {
  number: string;
  company: string | null;
  status: string;
  currency: string;
  totalMinor: number;
  validUntil: string | null;
  items: Array<{ description: string; quantity: number; amountMinor: number }>;
}): Result<string> {
  if (input.items.length === 0) return fail('A quote needs at least one line item to draft a proposal');
  const rupees = (minor: number) => (minor / 100).toFixed(2);
  const lines = input.items.map((i) => `- ${i.description} (qty ${i.quantity}): ${input.currency} ${rupees(i.amountMinor)}`);
  return ok(
    [
      `Quote number: ${input.number}`,
      `Client company: ${input.company ?? 'not recorded'}`,
      `Status: ${input.status}`,
      `Valid until: ${input.validUntil ?? 'not set'}`,
      `Total: ${input.currency} ${rupees(input.totalMinor)}`,
      'Line items:',
      ...lines,
    ].join('\n'),
  );
}

/** A category reply is accepted only when it is exactly one allowed word. Anything else is no suggestion. */
export function parseTicketCategory(text: string): string | null {
  const word = text.trim().toLowerCase().replace(/[^a-z]/g, '');
  return (TICKET_CATEGORIES as readonly string[]).includes(word) ? word : null;
}

export type UsageRow = { kind: string; model: string | null; costMicros: number; status: string };

export function summariseUsage(rows: UsageRow[]) {
  const group = <K extends keyof UsageRow>(key: K) => {
    const map = new Map<string, { requests: number; costMicros: number }>();
    for (const r of rows) {
      const k = String(r[key] ?? 'unknown');
      const g = map.get(k) ?? { requests: 0, costMicros: 0 };
      g.requests += 1;
      g.costMicros += r.costMicros;
      map.set(k, g);
    }
    return Array.from(map.entries())
      .map(([name, g]) => ({ name, ...g }))
      .sort((a, b) => b.costMicros - a.costMicros || a.name.localeCompare(b.name));
  };
  return {
    total: { requests: rows.length, costMicros: rows.reduce((s, r) => s + r.costMicros, 0), failed: rows.filter((r) => r.status === 'failed').length },
    byKind: group('kind'),
    byModel: group('model'),
  };
}

export function budgetStatus(capMicros: number, spentMicros: number) {
  return {
    capMicros,
    spentMicros,
    remainingMicros: Math.max(0, capMicros - spentMicros),
    percentUsed: capMicros > 0 ? Math.round((spentMicros / capMicros) * 100) : 0,
    exhausted: spentMicros >= capMicros,
  };
}
