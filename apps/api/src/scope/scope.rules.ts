/**
 * Project scope generator that works without AI (blueprint section 5).
 * Pure and deterministic: the same brief always produces the same scope document.
 * An AI pass may later polish the wording, but this output is complete on its own.
 */

export const BUDGET_BANDS = ['under_5k', '5k_15k', '15k_50k', '50k_plus', 'unsure'] as const;
export type BudgetBand = (typeof BUDGET_BANDS)[number];

export interface ScopeBrief {
  projectName: string;
  goals: string[];
  services: string[];
  features: string[];
  timelineWeeks: number;
  budgetBand: BudgetBand;
}

export interface ScopeSection {
  title: string;
  items: string[];
}

export interface ScopeDocument {
  title: string;
  summary: string;
  sections: ScopeSection[];
  warnings: string[];
}

export const TIMELINE_MIN_WEEKS = 4;
export const TIMELINE_MAX_WEEKS = 104;

const MAX_LIST = 20;
const MAX_TEXT = 200;

function cleanList(value: unknown, max: number): string[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_TEXT);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out.length <= max ? out : null;
}

/** Checks an untrusted brief. Returns every problem found, not just the first. */
export function validateBrief(input: unknown): { ok: true; brief: ScopeBrief } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, errors: ['Brief must be an object'] };
  }
  const b = input as Record<string, unknown>;

  const projectName = typeof b.projectName === 'string' ? b.projectName.trim().replace(/\s+/g, ' ') : '';
  if (projectName.length < 2 || projectName.length > 120) errors.push('Project name must be 2 to 120 characters');

  const goals = cleanList(b.goals, MAX_LIST);
  if (!goals || goals.length === 0) errors.push('Add at least one goal (max 20)');

  const services = cleanList(b.services, MAX_LIST);
  if (!services || services.length === 0) errors.push('Select at least one service (max 20)');

  const features = cleanList(b.features, 30);
  if (!features) errors.push('Features must be a list of up to 30 short items');

  const weeks = b.timelineWeeks;
  if (typeof weeks !== 'number' || !Number.isInteger(weeks) || weeks < TIMELINE_MIN_WEEKS || weeks > TIMELINE_MAX_WEEKS) {
    errors.push(`Timeline must be a whole number of weeks from ${TIMELINE_MIN_WEEKS} to ${TIMELINE_MAX_WEEKS}`);
  }

  const budgetBand = (BUDGET_BANDS as readonly string[]).includes(b.budgetBand as string)
    ? (b.budgetBand as BudgetBand)
    : null;
  if (!budgetBand) errors.push('Choose a budget band');

  if (errors.length > 0 || !goals || !services || !features || !budgetBand) return { ok: false, errors };
  return {
    ok: true,
    brief: { projectName, goals, services, features, timelineWeeks: weeks as number, budgetBand },
  };
}

interface Phase {
  name: string;
  weight: number;
  purpose: string;
}

const PHASES: Phase[] = [
  { name: 'Discovery', weight: 1, purpose: 'Confirm goals, users, integrations and success measures' },
  { name: 'Design', weight: 2, purpose: 'Information architecture, interface design and sign-off' },
  { name: 'Build', weight: 5, purpose: 'Implementation of the agreed features in weekly increments' },
  { name: 'Test and launch', weight: 2, purpose: 'QA, security review, deployment and handover' },
];

/** Splits the timeline into phases. Phase lengths follow the weights, and the last phase ends on the final week. */
export function phaseWeeks(timelineWeeks: number): { name: string; from: number; to: number; purpose: string }[] {
  const total = PHASES.reduce((sum, p) => sum + p.weight, 0);
  let cumulative = 0;
  let previousEnd = 0;
  return PHASES.map((phase, index) => {
    cumulative += phase.weight;
    const from = Math.min(previousEnd + 1, timelineWeeks);
    const isLast = index === PHASES.length - 1;
    const to = isLast ? timelineWeeks : Math.min(timelineWeeks, Math.max(from, Math.round((timelineWeeks * cumulative) / total)));
    previousEnd = to;
    return { name: phase.name, from, to, purpose: phase.purpose };
  });
}

const BUDGET_LABEL: Record<BudgetBand, string> = {
  under_5k: 'under 5,000',
  '5k_15k': '5,000 to 15,000',
  '15k_50k': '15,000 to 50,000',
  '50k_plus': '50,000 and above',
  unsure: 'not yet decided',
};

/** Builds the scope document from a validated brief. Warnings point out mismatches the client should resolve before proposing. */
export function generateScope(brief: ScopeBrief): ScopeDocument {
  const serviceCount = brief.services.length;
  const phases = phaseWeeks(brief.timelineWeeks);

  const sections: ScopeSection[] = [
    { title: 'Goals', items: brief.goals },
    { title: 'Services in scope', items: brief.services },
    { title: 'Features', items: brief.features.length > 0 ? brief.features : ['To be defined in discovery'] },
    {
      title: 'Delivery plan',
      items: phases.map((p) => `Weeks ${p.from}${p.to !== p.from ? `–${p.to}` : ''}: ${p.name}. ${p.purpose}.`),
    },
    {
      title: 'Assumptions',
      items: [
        'The client provides timely feedback and a single decision maker.',
        'Third-party accounts and API access are provided by the client when needed.',
        'Changes after sign-off follow the change request process and may affect timeline and cost.',
      ],
    },
    {
      title: 'Exclusions',
      items: [
        'Hosting and domain costs unless listed in the proposal.',
        'Content creation, copywriting and photography unless listed in the proposal.',
        'Ongoing maintenance after handover unless a maintenance plan is agreed.',
      ],
    },
  ];

  const warnings: string[] = [];
  if (brief.budgetBand === 'under_5k' && serviceCount > 2) {
    warnings.push('Several services are selected for an under 5,000 budget. Consider narrowing the scope.');
  }
  if (brief.budgetBand === '5k_15k' && serviceCount > 5) {
    warnings.push('Many services are selected for a 5,000 to 15,000 budget. Confirm priorities with the client.');
  }
  if (brief.timelineWeeks < 8 && serviceCount >= 3) {
    warnings.push('A timeline under eight weeks is tight for three or more services.');
  }

  return {
    title: `Project scope: ${brief.projectName}`,
    summary: `${brief.projectName} covers ${serviceCount} service${serviceCount === 1 ? '' : 's'} over ${brief.timelineWeeks} weeks. Indicative budget: ${BUDGET_LABEL[brief.budgetBand]}.`,
    sections,
    warnings,
  };
}

/**
 * Prompt for the optional AI polish step. The model may only reword the text. The numbers, phase weeks,
 * services, features and budget band are fixed by the generator, and the prompt says so.
 */
export function buildPolishPrompt(doc: ScopeDocument): string {
  return [
    'Rewrite the wording of this project scope so it reads clearly to a client.',
    'Keep every service name, feature, phase, week number and budget figure exactly as given.',
    'Do not add or remove items, sections or commitments. Reply with plain text only, no markdown.',
    '',
    JSON.stringify(doc),
  ].join('\n');
}
