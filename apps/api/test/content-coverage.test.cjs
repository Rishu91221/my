/**
 * Checks the public catalogue against blueprint sections 3 and 4 by reading the web content files.
 * Services: the blueprint lists 29 services. Each one must map to a real slug in the catalogue,
 * and every catalogue service must have a detail entry (pricing, enquiry workflow and FAQs).
 * Sectors: the blueprint lists 15 sectors, each with a slug in site-data.ts.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CONTENT = path.resolve(__dirname, '..', '..', 'web', 'src', 'content');
const read = (f) => fs.readFileSync(path.join(CONTENT, f), 'utf8');
const slugsIn = (text) => [...text.matchAll(/slug: ["']([a-z0-9-]+)["']/g)].map((m) => m[1]);

const catalogue = [...slugsIn(read('services.ts')), ...slugsIn(read('services-extra.ts'))];
const detailBody = read('service-details.ts').slice(read('service-details.ts').indexOf('export const serviceDetails'));
const detailKeys = new Set([...detailBody.matchAll(/^  ['"]?([a-z0-9-]+)['"]?: \{/gm)].map((m) => m[1]));

const BLUEPRINT_SERVICES = {
  'Website development': 'web-development',
  'Web application development': 'software-development',
  'E-commerce development': 'ecommerce',
  'Mobile application development': 'app-development',
  'Android development': 'android-development',
  'iOS development': 'ios-development',
  'Cross-platform development': 'cross-platform-development',
  'Desktop software and EXE development': 'desktop-software',
  'SaaS platform development': 'saas-development',
  'Enterprise software': 'enterprise-software',
  'CRM development': 'crm-development',
  'ERP development': 'erp-development',
  'HRMS and LMS': 'hrms-lms',
  'Custom dashboards': 'custom-dashboards',
  'AI application development': 'ai-application-development',
  'AI agents and automation': 'ai-automation',
  'API development and integration': 'api-development',
  'UI/UX design': 'ui-ux',
  'Product design': 'product-design',
  'Branding and digital identity': 'branding',
  'SEO and technical SEO': 'seo',
  'Digital marketing': 'digital-marketing',
  'Cloud engineering': 'cloud-engineering',
  'DevOps and deployment': 'devops',
  'Database engineering': 'database-engineering',
  Cybersecurity: 'cybersecurity',
  'Software testing and QA': 'software-testing-qa',
  'Maintenance and support': 'maintenance',
  'Legacy software modernization': 'legacy-modernization',
};

const BLUEPRINT_SECTORS = {
  Startups: 'startups',
  'Small and medium businesses': 'smb',
  'Large enterprises': 'enterprise',
  'Finance and FinTech': 'fintech',
  Healthcare: 'healthcare',
  Education: 'education',
  Retail: 'retail',
  'E-commerce': 'ecommerce',
  'Real estate': 'real-estate',
  Manufacturing: 'manufacturing',
  Logistics: 'logistics',
  Hospitality: 'hospitality',
  'Media and entertainment': 'media-entertainment',
  'Professional services': 'professional-services',
  'Government and public-sector solutions': 'government',
};

test('the blueprint lists 29 services and each one maps to a catalogue slug', () => {
  assert.equal(Object.keys(BLUEPRINT_SERVICES).length, 29);
  for (const [name, slug] of Object.entries(BLUEPRINT_SERVICES)) {
    assert.ok(catalogue.includes(slug), `${name} has no catalogue entry (${slug})`);
  }
});

test('every catalogue service has a detail entry with pricing, enquiry workflow and FAQs', () => {
  for (const slug of catalogue) {
    assert.ok(detailKeys.has(slug), `${slug} has no detail entry`);
  }
  const blocks = detailBody.split(/^  ['"]?[a-z0-9-]+['"]?: \{/m).slice(1);
  assert.equal(blocks.length, detailKeys.size);
  blocks.forEach((b, i) => {
    assert.match(b, /pricingModel:/, `detail ${i} has no pricingModel`);
    assert.match(b, /enquiryWorkflow:/, `detail ${i} has no enquiryWorkflow`);
    assert.match(b, /faqs:/, `detail ${i} has no faqs`);
  });
});

test('the blueprint lists 15 sectors and each one has a slug in site-data.ts', () => {
  assert.equal(Object.keys(BLUEPRINT_SECTORS).length, 15);
  const sectors = slugsIn(read('site-data.ts'));
  for (const [name, slug] of Object.entries(BLUEPRINT_SECTORS)) {
    assert.ok(sectors.includes(slug), `${name} has no sector entry (${slug})`);
  }
});
