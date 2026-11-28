const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const c = load('services-catalogue/service-catalogue.rules');

function validRecord(overrides = {}) {
  return {
    slug: 'website',
    name: 'Website',
    summary: 'Marketing and corporate websites',
    description:
      'We design and build fast, accessible marketing and corporate websites with a content management system the client can run without a developer.',
    deliverables: ['Sitemap', 'Responsive design', 'Content model'],
    features: ['Server-rendered pages', 'Structured data', 'Contact forms'],
    technologies: ['Next.js', 'TypeScript'],
    faqs: [
      { question: 'How long does a website take?', answer: 'Usually six to ten weeks.' },
      { question: 'Can we edit content ourselves?', answer: 'Yes, through the CMS.' },
      { question: 'Do you handle hosting?', answer: 'We can set it up and hand it over.' },
      { question: 'Is SEO included?', answer: 'Technical SEO is included.' },
    ],
    caseStudy: { kind: 'none' },
    pricing: { model: 'fixed', basis: 'Fixed price after a scoping workshop' },
    enquiry: { form: 'contact', ownerRole: 'sales lead', firstResponseHours: 24 },
    ...overrides,
  };
}

test('a complete record has no problems', () => {
  assert.deepEqual(c.validateServiceRecord(validRecord()), []);
});

test('a record with fewer than four FAQs is refused', () => {
  const rec = validRecord({ faqs: validRecord().faqs.slice(0, 3) });
  assert.ok(c.validateServiceRecord(rec).some((p) => p.includes('at least 4 FAQs')));
});

test('an FAQ question must end with a question mark', () => {
  const rec = validRecord();
  rec.faqs[0].question = 'How long does a website take';
  assert.ok(c.validateServiceRecord(rec).some((p) => p.includes('FAQ 1')));
});

test('a linked case study needs a work item id', () => {
  const ok = validRecord({ caseStudy: { kind: 'linked', workItemId: 'wi_1' } });
  assert.deepEqual(c.validateServiceRecord(ok), []);
  const bad = validRecord({ caseStudy: { kind: 'linked', workItemId: '' } });
  assert.ok(c.validateServiceRecord(bad).some((p) => p.includes('work item id')));
});

test('case study must be explicitly linked or none', () => {
  assert.ok(c.validateServiceRecord(validRecord({ caseStudy: undefined })).length > 0);
  assert.ok(c.validateServiceRecord(validRecord({ caseStudy: { kind: 'maybe' } })).length > 0);
});

test('pricing model must be one of the four allowed models and needs a basis', () => {
  for (const model of c.PRICING_MODELS) {
    assert.deepEqual(c.validateServiceRecord(validRecord({ pricing: { model, basis: 'stated' } })), []);
  }
  assert.ok(c.validateServiceRecord(validRecord({ pricing: { model: 'hourly', basis: 'x' } })).length > 0);
  assert.ok(c.validateServiceRecord(validRecord({ pricing: { model: 'fixed', basis: '  ' } })).length > 0);
});

test('first response time must be a whole number of hours within the limit', () => {
  const limit = c.MAX_FIRST_RESPONSE_HOURS;
  assert.deepEqual(c.validateServiceRecord(validRecord({ enquiry: { form: 'f', ownerRole: 'r', firstResponseHours: limit } })), []);
  for (const bad of [0, -1, 1.5, limit + 1, '24']) {
    const rec = validRecord({ enquiry: { form: 'f', ownerRole: 'r', firstResponseHours: bad } });
    assert.ok(c.validateServiceRecord(rec).length > 0, `expected ${bad} to be refused`);
  }
});

test('slugs must be lowercase with single hyphens', () => {
  assert.equal(c.isValidSlug('web-app'), true);
  for (const bad of ['Web-App', 'web--app', '-web', 'web app', '', 'web/app']) {
    assert.equal(c.isValidSlug(bad), false, bad);
  }
});

test('non-object input is refused without throwing', () => {
  assert.deepEqual(c.validateServiceRecord(null), ['record is not an object']);
  assert.deepEqual(c.validateServiceRecord('website'), ['record is not an object']);
});

test('the blueprint list has unique slugs', () => {
  const slugs = c.BLUEPRINT_SERVICES.map((s) => s.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const s of slugs) assert.equal(c.isValidSlug(s), true, s);
});

test('checkCatalogue reports missing, duplicate and invalid records', () => {
  const all = c.BLUEPRINT_SERVICES.map((s) => validRecord({ slug: s.slug, name: s.name }));
  const complete = c.checkCatalogue(all);
  assert.deepEqual(complete.missing, []);
  assert.deepEqual(complete.duplicates, []);
  assert.deepEqual(complete.invalid, []);

  const partial = c.checkCatalogue(all.slice(1).concat([validRecord({ slug: 'seo', faqs: [] })]));
  assert.deepEqual(partial.missing, ['website']);
  assert.deepEqual(partial.duplicates, ['seo']);
  assert.equal(partial.invalid.length, 1);
  assert.equal(partial.invalid[0].slug, 'seo');
});

test('the service list matches blueprint section 3 (29 entries)', () => {
  assert.equal(c.BLUEPRINT_SERVICES.length, 29);
  assert.equal(c.BLUEPRINT_SERVICES[0].name, 'Website development');
  assert.equal(c.BLUEPRINT_SERVICES[28].name, 'Legacy software modernization');
});

test('the industry list matches blueprint section 4 (15 entries) and is unique', () => {
  assert.equal(c.BLUEPRINT_INDUSTRIES.length, 15);
  const slugs = c.BLUEPRINT_INDUSTRIES.map((i) => i.slug);
  assert.equal(new Set(slugs).size, 15);
  for (const s of slugs) assert.equal(c.isValidSlug(s), true, s);
});

test('checkIndustries reports missing and unknown industry slugs', () => {
  const all = c.BLUEPRINT_INDUSTRIES.map((i) => i.slug);
  assert.deepEqual(c.checkIndustries(all), { missing: [], unknown: [] });
  const r = c.checkIndustries(all.slice(1).concat(['space-tourism']));
  assert.deepEqual(r.missing, ['startups']);
  assert.deepEqual(r.unknown, ['space-tourism']);
});

test('slugFromName produces valid slugs for names with punctuation and accents', () => {
  assert.equal(c.slugFromName('UI/UX design'), 'ui-ux-design');
  assert.equal(c.slugFromName('  Légacy   modernisation! '), 'legacy-modernisation');
  assert.equal(c.slugFromName('Web app'), 'web-app');
  assert.equal(c.slugFromName('SaaS product'), 'saas-product');
});
