const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const c = load('services-catalogue/service-catalogue.rules');
const { SERVICE_RECORDS } = load('services-catalogue/service-records');

test('every blueprint service has exactly one draft record', () => {
  const result = c.checkCatalogue(SERVICE_RECORDS);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.duplicates, []);
});

test('every draft service record passes the completeness rules', () => {
  const result = c.checkCatalogue(SERVICE_RECORDS);
  assert.deepEqual(result.invalid, []);
});

test('the record count matches the blueprint service list', () => {
  assert.equal(SERVICE_RECORDS.length, c.BLUEPRINT_SERVICES.length);
});

test('every record has a name that matches the blueprint wording', () => {
  for (const s of c.BLUEPRINT_SERVICES) {
    const rec = SERVICE_RECORDS.find((r) => r.slug === s.slug);
    assert.equal(rec.name, s.name, s.slug);
  }
});
