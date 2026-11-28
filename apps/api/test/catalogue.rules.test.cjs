const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const r = load('services-catalogue/catalogue.rules');
const { SERVICE_RECORDS } = load('services-catalogue/service-records');
const { INDUSTRY_RECORDS } = load('services-catalogue/industry-records');

const industry = () => ({
  slug: 'healthcare', name: 'Healthcare', summary: 'Patient software',
  description: 'We build healthcare software for patient communication and staff workflows with strong privacy controls in place.',
  challenges: ['a', 'b', 'c'], solutions: ['a', 'b', 'c'],
  faqs: [{ question: 'Q1?', answer: 'A' }, { question: 'Q2?', answer: 'A' }, { question: 'Q3?', answer: 'A' }, { question: 'Q4?', answer: 'A' }],
  relatedServices: ['web-app'],
});

test('a complete industry record has no problems', () => {
  assert.deepEqual(r.validateIndustryRecord(industry()), []);
});

test('industry records need three challenges, three solutions and four FAQs', () => {
  assert.ok(r.validateIndustryRecord({ ...industry(), challenges: ['a', 'b'] }).length > 0);
  assert.ok(r.validateIndustryRecord({ ...industry(), solutions: ['a'] }).length > 0);
  assert.ok(r.validateIndustryRecord({ ...industry(), faqs: industry().faqs.slice(0, 3) }).length > 0);
});

test('related services must name known blueprint services', () => {
  assert.ok(r.validateIndustryRecord({ ...industry(), relatedServices: ['space-tourism'] }).length > 0);
  assert.ok(r.validateIndustryRecord({ ...industry(), relatedServices: [] }).length > 0);
});

test('non-object industry input is refused without throwing', () => {
  assert.deepEqual(r.validateIndustryRecord(null), ['record is not an object']);
});

test('content keys separate services from industries', () => {
  assert.equal(r.contentKey('services', 'seo'), 'service.seo');
  assert.equal(r.contentKey('industries', 'healthcare'), 'industry.healthcare');
});

test('only the two known kinds are accepted', () => {
  assert.equal(r.isCatalogueKind('services'), true);
  assert.equal(r.isCatalogueKind('industries'), true);
  assert.equal(r.isCatalogueKind('blog'), false);
  assert.equal(r.isCatalogueKind(undefined), false);
});

test('isBlueprintSlug accepts only listed slugs of the right kind', () => {
  assert.equal(r.isBlueprintSlug('services', 'seo'), true);
  assert.equal(r.isBlueprintSlug('services', 'healthcare'), false);
  assert.equal(r.isBlueprintSlug('industries', 'healthcare'), true);
  assert.equal(r.isBlueprintSlug('services', '../etc'), false);
});

test('parseStored accepts a valid envelope and refuses malformed data', () => {
  assert.deepEqual(r.parseStored({ status: 'published', record: industry() }).status, 'published');
  assert.equal(r.parseStored({ status: 'live', record: industry() }), null);
  assert.equal(r.parseStored({ status: 'draft' }), null);
  assert.equal(r.parseStored(null), null);
  assert.equal(r.parseStored('x'), null);
});

test('public service view hides the enquiry owner and the linked work item', () => {
  const rec = JSON.parse(JSON.stringify(SERVICE_RECORDS[0]));
  rec.caseStudy = { kind: 'linked', workItemId: 'wi_secret' };
  const pub = r.toPublicRecord('services', rec);
  assert.equal(JSON.stringify(pub).includes('sales lead'), false);
  assert.equal(JSON.stringify(pub).includes('wi_secret'), false);
  assert.deepEqual(pub.caseStudy, { kind: 'linked' });
  assert.deepEqual(pub.enquiry, { firstResponseHours: rec.enquiry.firstResponseHours });
});

test('public industry view keeps the full record', () => {
  assert.deepEqual(r.toPublicRecord('industries', industry()), industry());
});

test('planSave refuses an incomplete record and a slug that does not match the URL', () => {
  const plan = r.planSave('industries', 'healthcare', { ...industry(), challenges: [] });
  assert.equal(plan.ok, false);
  const mismatch = r.planSave('industries', 'retail', industry());
  assert.equal(mismatch.ok, false);
  assert.ok(mismatch.problems.some((p) => p.includes('must match the URL')));
  assert.deepEqual(r.planSave('industries', 'healthcare', industry()), { ok: true });
});

test('saving always returns the entry to draft', () => {
  assert.equal(r.statusAfterSave(), 'draft');
});

test('every seeded industry record is complete', () => {
  for (const rec of INDUSTRY_RECORDS) {
    assert.deepEqual(r.validateIndustryRecord(rec), [], rec.slug);
  }
  assert.equal(INDUSTRY_RECORDS.length, 15);
});
