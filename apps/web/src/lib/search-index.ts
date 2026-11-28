import { allServices } from '@/content/services';
import { caseStudies, faqs, industriesData } from '@/content/site-data';
import { glossaryTerms } from '@/content/glossary';
import type { SearchEntry } from './search';

/**
 * Built from the static content files, so the search page needs no API call and no database.
 * The service routes can be overridden by CMS content at request time. The index is a snapshot
 * of the static catalogue and is rebuilt on each deploy.
 */

const PAGES: SearchEntry[] = [
  { title: 'About Nova Horizon', href: '/about', section: 'Page', text: 'Company story, vision and mission' },
  { title: 'Our team', href: '/team', section: 'Page', text: 'Leadership and the people who build your product' },
  { title: 'Careers', href: '/careers', section: 'Page', text: 'Open roles and how to apply' },
  { title: 'Our process', href: '/process', section: 'Page', text: 'Development methodology and how a project runs' },
  { title: 'Services', href: '/services', section: 'Page', text: 'Complete service catalogue' },
  { title: 'Industries', href: '/industries', section: 'Page', text: 'Industry-specific solutions' },
  { title: 'Portfolio and case studies', href: '/work', section: 'Page', text: 'Project case studies and results' },
  { title: 'Client reviews', href: '/work/testimonials', section: 'Page', text: 'What clients say about working with us' },
  { title: 'Pricing', href: '/pricing', section: 'Page', text: 'Engagement models and pricing information' },
  { title: 'Project estimator', href: '/tools/estimator', section: 'Tool', text: 'Estimate the budget and timeline for a project' },
  { title: 'Website audit', href: '/tools/audit', section: 'Tool', text: 'Check a website for speed, SEO and accessibility' },
  { title: 'Locations', href: '/locations', section: 'Page', text: 'Where we work' },
  { title: 'Blog and insights', href: '/blog', section: 'Page', text: 'Articles about engineering, design and growth' },
  { title: 'Guides', href: '/guides', section: 'Page', text: 'Practical guides for buyers and builders' },
  { title: 'Resources and glossary', href: '/glossary', section: 'Page', text: 'Plain-language definitions of technical terms' },
  { title: 'FAQs', href: '/faq', section: 'Page', text: 'Frequently asked questions about pricing, timelines and process' },
  { title: 'Contact us', href: '/contact', section: 'Page', text: 'Start a project or ask a question' },
  { title: 'Security', href: '/security', section: 'Page', text: 'How we protect data and systems' },
  { title: 'Service level guarantee', href: '/sla-guarantee', section: 'Page', text: 'Response and uptime commitments' },
  { title: 'System status', href: '/status', section: 'Page', text: 'Current status of our services' },
  { title: 'Accessibility statement', href: '/accessibility', section: 'Legal', text: 'Accessibility commitments and standards' },
  { title: 'Privacy policy', href: '/privacy-policy', section: 'Legal', text: 'How we collect and use personal data' },
  { title: 'Terms of service', href: '/terms-of-service', section: 'Legal', text: 'Terms for using this website and our services' },
  { title: 'Cookie policy', href: '/cookie-policy', section: 'Legal', text: 'Cookies and similar technologies on this site' },
  { title: 'Sitemap', href: '/sitemap', section: 'Page', text: 'Every page on the site' },
];

const SERVICES: SearchEntry[] = allServices.map((s) => ({
  title: s.title,
  href: `/services/${s.slug}`,
  section: 'Service',
  text: [s.tagline, ...s.deliverables, ...s.tech].join(' '),
}));

const INDUSTRIES: SearchEntry[] = industriesData.map((i) => ({
  title: i.title,
  href: `/industries/${i.slug}`,
  section: 'Industry',
  text: [i.description, ...i.challenges, ...i.solutions].join(' '),
}));

const CASE_STUDIES: SearchEntry[] = caseStudies.map((c) => ({
  title: c.title,
  href: `/work/${c.slug}`,
  section: 'Case study',
  text: [c.client, c.sector, c.service, c.problem, c.solution, ...c.techStack].join(' '),
}));

const FAQS: SearchEntry[] = faqs.map((f) => ({
  title: f.q,
  href: '/faq',
  section: 'FAQ',
  text: `${f.category} ${f.a}`,
}));

const GLOSSARY: SearchEntry[] = glossaryTerms.map((g) => ({
  title: g.term,
  href: '/glossary',
  section: 'Glossary',
  text: `${g.category} ${g.definition}`,
}));

export const searchIndex: SearchEntry[] = [
  ...PAGES,
  ...SERVICES,
  ...INDUSTRIES,
  ...CASE_STUDIES,
  ...FAQS,
  ...GLOSSARY,
];
