/**
 * The guided project consultant (blueprint section 5: project consultant, interactive estimator, scope generator, service
 * recommendation engine). It uses fixed rules, not a language model: a project type and a budget and timeline map to the
 * services that fit, ranked by budget fit and timeline fit, and the answers become a scope document the visitor can keep.
 * Pure: no React, so the rules are tested directly.
 */
import { allServices } from '../content/services';

export type ProjectType = 'web' | 'app' | 'software' | 'ai' | 'design' | 'marketing' | 'maintain';
export type Budget = 'under-50k' | '50k-150k' | '150k-500k' | 'over-500k';
export type Timeline = 'asap' | '1-3m' | '3-6m' | 'flexible';

export const PROJECT_TYPES: { value: ProjectType; label: string; slugs: string[] }[] = [
  { value: 'web', label: 'A website or web application', slugs: ['web-development', 'website-redesign', 'ecommerce'] },
  { value: 'app', label: 'A mobile app', slugs: ['app-development', 'android-development', 'ios-development', 'cross-platform-development', 'mvp-development'] },
  { value: 'software', label: 'Internal software or a SaaS product', slugs: ['software-development', 'saas-development', 'enterprise-software', 'crm-development', 'erp-development', 'custom-dashboards', 'api-development'] },
  { value: 'ai', label: 'AI or automation', slugs: ['ai-automation', 'api-development', 'custom-dashboards'] },
  { value: 'design', label: 'Design or brand', slugs: ['ui-ux', 'product-design', 'branding'] },
  { value: 'marketing', label: 'Search and marketing', slugs: ['seo', 'digital-marketing'] },
  { value: 'maintain', label: 'Support, security or modernisation', slugs: ['maintenance', 'devops', 'cloud-engineering', 'cybersecurity', 'software-testing-qa', 'legacy-modernization', 'database-engineering'] },
];

export const BUDGETS: { value: Budget; label: string; maxInr: number }[] = [
  { value: 'under-50k', label: 'Under ₹50,000', maxInr: 50_000 },
  { value: '50k-150k', label: '₹50,000 to ₹1,50,000', maxInr: 150_000 },
  { value: '150k-500k', label: '₹1,50,000 to ₹5,00,000', maxInr: 500_000 },
  { value: 'over-500k', label: 'Over ₹5,00,000', maxInr: Number.POSITIVE_INFINITY },
];

export const TIMELINES: { value: Timeline; label: string }[] = [
  { value: 'asap', label: 'As soon as possible (under a month)' },
  { value: '1-3m', label: 'One to three months' },
  { value: '3-6m', label: 'Three to six months' },
  { value: 'flexible', label: 'Flexible' },
];

/** "3-8 weeks" becomes { min: 3, max: 8 }. Anything unreadable returns null rather than a guess. */
export function parseWeeks(text: string): { min: number; max: number } | null {
  const m = text.match(/(\d+)\s*-\s*(\d+)\s*weeks/i);
  if (!m) return null;
  return { min: Number(m[1]), max: Number(m[2]) };
}

export type Recommendation = { slug: string; title: string; tagline: string; priceInr: number; timeline: string; fitsBudget: boolean; reason: string; score: number };

/** The best three services for the answers, ranked by budget fit first and timeline fit second. */
export function recommend(type: ProjectType, budget: Budget, timeline: Timeline): Recommendation[] {
  const projectType = PROJECT_TYPES.find((p) => p.value === type);
  const budgetRow = BUDGETS.find((b) => b.value === budget);
  if (!projectType || !budgetRow) return [];
  const order = projectType.slugs;
  const out: Recommendation[] = [];
  for (const svc of allServices) {
    if (!order.includes(svc.slug)) continue;
    const fitsBudget = svc.priceRange.inr <= budgetRow.maxInr;
    const weeks = parseWeeks(svc.timeline);
    let timelineScore = 0;
    if (weeks) {
      if (timeline === 'asap' && weeks.min <= 4) timelineScore = 1;
      if (timeline === '1-3m' && weeks.min <= 12) timelineScore = 1;
      if (timeline === '3-6m') timelineScore = 1;
      if (timeline === 'flexible') timelineScore = 0;
    }
    const score = (fitsBudget ? 2 : 0) + timelineScore;
    const timelineLabel = TIMELINES.find((t) => t.value === timeline)?.label ?? '';
    out.push({
      slug: svc.slug,
      title: svc.title,
      tagline: svc.tagline,
      priceInr: svc.priceRange.inr,
      timeline: svc.timeline,
      fitsBudget,
      score,
      reason: fitsBudget
        ? `Typically fits your budget. Usual timeline: ${svc.timeline}. You wanted: ${timelineLabel.toLowerCase()}.`
        : `Usually above your budget, worth a conversation about a phased start. Usual timeline: ${svc.timeline}.`,
    });
  }
  return out
    .sort((a, b) => b.score - a.score || order.indexOf(a.slug) - order.indexOf(b.slug))
    .slice(0, 3);
}

export function scopeDocument(input: { type: ProjectType; budget: Budget; timeline: Timeline; goals: string }, picks: Recommendation[]): string {
  const type = PROJECT_TYPES.find((p) => p.value === input.type)?.label ?? '';
  const budget = BUDGETS.find((b) => b.value === input.budget)?.label ?? '';
  const timeline = TIMELINES.find((t) => t.value === input.timeline)?.label ?? '';
  const lines = [
    '# Project scope (draft)',
    '',
    `**Project:** ${type}`,
    `**Budget:** ${budget}`,
    `**Timeline:** ${timeline}`,
    '',
    '## Goals',
    input.goals.trim() || 'To be confirmed in discovery.',
    '',
    '## Suggested services',
    ...(picks.length === 0
      ? ['To be confirmed in discovery.']
      : picks.map((p) => `- ${p.title}: ${p.tagline}. ${p.reason}`)),
    '',
    '## Next steps',
    '1. Send this draft to us through the contact page.',
    '2. We reply within one business day with questions that shape the scope.',
    '3. We send a fixed-scope proposal with timeline and price.',
    '',
    '_This draft is a starting point. The proposal we send is the binding scope._',
  ];
  return lines.join('\n');
}
