/**
 * Service recommendations for the budget estimator (blueprint section 5, "service recommendation engine").
 * Pure: no I/O and no framework imports. Slugs match the service catalogue used by the consultant tool.
 *
 * The project type sets the primary services (scored higher). Each feature the visitor picks adds the service
 * that delivers it, so a visitor who asks for payments is also pointed at e-commerce work. Duplicates are
 * merged and the list is capped, so the sales team gets a short, explainable set.
 */
import type { FeatureId, ProjectTypeId } from './estimator.rules';

export const MAX_RECOMMENDATIONS = 4;

const TYPE_SERVICES: Record<ProjectTypeId, { slug: string; label: string }[]> = {
  website: [
    { slug: 'web-development', label: 'Website development' },
    { slug: 'website-redesign', label: 'Website redesign' },
    { slug: 'seo', label: 'SEO' },
  ],
  ecommerce: [
    { slug: 'ecommerce', label: 'E-commerce development' },
    { slug: 'digital-marketing', label: 'Digital marketing' },
  ],
  software: [
    { slug: 'software-development', label: 'Custom software development' },
    { slug: 'saas-development', label: 'SaaS platform development' },
  ],
  ai: [
    { slug: 'ai-automation', label: 'AI agents and automation' },
    { slug: 'api-development', label: 'API development and integration' },
  ],
};

const FEATURE_SERVICES: Record<FeatureId, { slug: string; label: string }> = {
  cms: { slug: 'seo', label: 'SEO' },
  auth: { slug: 'saas-development', label: 'SaaS platform development' },
  payments: { slug: 'ecommerce', label: 'E-commerce development' },
  dashboard: { slug: 'custom-dashboards', label: 'Custom dashboards' },
  ai_chat: { slug: 'ai-automation', label: 'AI agents and automation' },
  api: { slug: 'api-development', label: 'API development and integration' },
};

export type ServiceRecommendation = { slug: string; label: string; score: number; reason: string };

/** Returns up to MAX_RECOMMENDATIONS services, highest score first. Ties keep the order they were found. */
export function recommendServices(type: ProjectTypeId, features: readonly FeatureId[]): ServiceRecommendation[] {
  const bySlug = new Map<string, ServiceRecommendation>();

  const add = (slug: string, label: string, points: number, reason: string) => {
    const existing = bySlug.get(slug);
    if (existing) {
      existing.score += points;
      if (!existing.reason.includes(reason)) existing.reason = `${existing.reason}; ${reason}`;
    } else {
      bySlug.set(slug, { slug, label, score: points, reason });
    }
  };

  for (const s of TYPE_SERVICES[type] ?? []) {
    add(s.slug, s.label, 2, 'matches the project type');
  }
  for (const f of features) {
    const s = FEATURE_SERVICES[f];
    if (s) add(s.slug, s.label, 1, 'covers a feature you chose');
  }

  return [...bySlug.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RECOMMENDATIONS);
}

/** One line for the lead message, so the sales team sees the same suggestions the visitor saw. */
export function recommendationText(recs: readonly ServiceRecommendation[]): string {
  if (recs.length === 0) return 'Recommended services: none';
  return `Recommended services: ${recs.map((r) => r.label).join(', ')}`;
}
