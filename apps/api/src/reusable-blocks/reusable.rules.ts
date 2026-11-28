/**
 * Reusable content blocks (blueprint section 13: reusable content blocks). A reusable block is a named group of content
 * blocks that editors insert into any page. Validation reuses the CMS page rules, so a reusable block can hold exactly
 * what a page section can hold. Pure rules: no I/O, no framework imports.
 */
import { validateDocument } from '../cms/document.rules';

export type Result<T> = { ok: true; value: T } | { ok: false; problems: string[] };
export type ReusableInput = { name: string; description: string | null; blocks: unknown[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export function validateReusable(input: unknown): Result<ReusableInput> {
  if (!isObj(input)) return { ok: false, problems: ['The block must be an object'] };
  const problems: string[] = [];
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) problems.push('Name is required');
  if (name.length > 120) problems.push('Name must be at most 120 characters');
  const description = typeof input.description === 'string' && input.description.trim() !== '' ? input.description.trim() : null;
  if (description && description.length > 300) problems.push('Description must be at most 300 characters');

  // The page rules check every block, so the same limits and safety checks apply here as on a page.
  const probe = validateDocument('page', {
    version: 1,
    meta: { title: name || 'Reusable block' },
    sections: [{ id: 'block-1', kind: 'blocks', blocks: input.blocks ?? [] }],
  });
  if (!probe.ok) problems.push(...probe.problems);
  if (problems.length > 0 || !probe.ok) return { ok: false, problems };
  const sections = probe.value.sections as Array<{ blocks: unknown[] }>;
  return { ok: true, value: { name, description, blocks: sections[0].blocks } };
}
