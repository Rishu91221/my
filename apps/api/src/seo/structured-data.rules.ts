/**
 * Structured data and on-page SEO audit (blueprint section 14). Pure: reads the HTML it is given and
 * returns problems. It does not fetch anything; the caller supplies the HTML.
 */
export type PageAudit = { jsonLdBlocks: number; problems: string[] };

const JSON_LD = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

export function extractJsonLd(html: string): { blocks: unknown[]; parseErrors: number } {
  const blocks: unknown[] = [];
  let parseErrors = 0;
  for (const match of html.matchAll(JSON_LD)) {
    try {
      blocks.push(JSON.parse(match[1]));
    } catch {
      parseErrors += 1;
    }
  }
  return { blocks, parseErrors };
}

function checkFaqPage(block: Record<string, unknown>, problems: string[]): void {
  const entries = block.mainEntity;
  if (!Array.isArray(entries) || entries.length === 0) {
    problems.push('FAQPage has no questions');
    return;
  }
  entries.forEach((q: Record<string, unknown>, i) => {
    const name = typeof q?.name === 'string' ? q.name.trim() : '';
    const answer = (q?.acceptedAnswer as { text?: unknown } | undefined)?.text;
    if (!name) problems.push(`FAQ question ${i + 1} has no name`);
    if (typeof answer !== 'string' || answer.trim() === '') problems.push(`FAQ question ${i + 1} has no answer text`);
  });
}

export function auditPage(html: string): PageAudit {
  const problems: string[] = [];

  if (!/<title>\s*[^<]+\s*<\/title>/i.test(html)) problems.push('page has no title');

  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  const description = metaTags.find((t) => /name=["']description["']/i.test(t) && /content=["'][^"']+["']/i.test(t));
  if (!description) problems.push('page has no meta description');

  if (!/<link\b[^>]*rel=["']canonical["'][^>]*>/i.test(html)) problems.push('page has no canonical URL');

  const h1Count = (html.match(/<h1\b/gi) ?? []).length;
  if (h1Count !== 1) problems.push(`page has ${h1Count} h1 headings, expected one`);

  const { blocks, parseErrors } = extractJsonLd(html);
  if (parseErrors > 0) problems.push(`${parseErrors} JSON-LD block(s) do not parse`);
  for (const block of blocks) {
    if (typeof block !== 'object' || block === null) {
      problems.push('JSON-LD block is not an object');
      continue;
    }
    const b = block as Record<string, unknown>;
    if (b['@context'] !== 'https://schema.org') problems.push('JSON-LD block has no schema.org context');
    if (typeof b['@type'] !== 'string') problems.push('JSON-LD block has no @type');
    if (b['@type'] === 'FAQPage') checkFaqPage(b, problems);
  }
  return { jsonLdBlocks: blocks.length, problems };
}

/** Only plain site paths are audited. A full URL or a protocol-relative path would let this fetch another host. */
export function safeSitePath(raw: string): string | null {
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || /[\u0000-\u001f\s]/.test(raw)) return null;
  return raw.length > 300 ? null : raw;
}
