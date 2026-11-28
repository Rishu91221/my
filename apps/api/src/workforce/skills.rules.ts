/** Skill inventory and performance reviews (blueprint section 10). Pure rules. */

export const MAX_SKILLS = 50;
export type Result = { ok: true } | { ok: false; error: string };
export type SkillsResult = { ok: true; skills: string[] } | { ok: false; error: string };

const SKILL = /^[a-z0-9][a-z0-9 .+#-]*$/;
const PERIOD = /^\d{4}(-H[12]|-Q[1-4])?$/;

/** Lowercases, trims, collapses spaces, removes duplicates and sorts. Stored and searched in this form. */
export function normalizeSkills(input: unknown): SkillsResult {
  if (!Array.isArray(input)) return { ok: false, error: 'Skills must be a list' };
  if (input.length > MAX_SKILLS) return { ok: false, error: `At most ${MAX_SKILLS} skills` };
  const out = new Set<string>();
  for (const raw of input) {
    if (typeof raw !== 'string') return { ok: false, error: 'Each skill must be text' };
    const s = raw.trim().toLowerCase().replace(/\s+/g, ' ');
    if (s.length < 1 || s.length > 40) return { ok: false, error: 'Each skill must be 1 to 40 characters' };
    if (!SKILL.test(s)) return { ok: false, error: 'Skills may use letters, digits, spaces and . + # -' };
    out.add(s);
  }
  return { ok: true, skills: [...out].sort() };
}

/** Period is a year, a half (2026-H1) or a quarter (2026-Q3). Ratings are whole numbers from 1 to 5. */
export function validReview(input: { period: string; rating: number; strengths?: string; growthAreas?: string }): Result {
  if (!PERIOD.test(input.period)) return { ok: false, error: 'Period must be 2026, 2026-H1 or 2026-Q3' };
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) return { ok: false, error: 'Rating must be a whole number from 1 to 5' };
  if ((input.strengths ?? '').length > 2000 || (input.growthAreas ?? '').length > 2000) return { ok: false, error: 'Notes are limited to 2000 characters' };
  return { ok: true };
}
