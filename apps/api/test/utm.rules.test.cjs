const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const u = load('leads/utm.rules');

test('cleanUtmValue trims, lower-cases and caps length', () => {
  assert.equal(u.cleanUtmValue('  Google_Ads  '), 'google_ads');
  assert.equal(u.cleanUtmValue('a'.repeat(300)).length, u.UTM_MAX_LENGTH);
});

test('cleanUtmValue rejects empty, non-string and unsafe values', () => {
  assert.equal(u.cleanUtmValue('   '), undefined);
  assert.equal(u.cleanUtmValue(42), undefined);
  assert.equal(u.cleanUtmValue('<script>x</script>'), undefined);
  assert.equal(u.cleanUtmValue("' OR 1=1 --"), undefined);
});

test('sanitizeUtm keeps only the five standard fields', () => {
  const out = u.sanitizeUtm({ utm_source: 'linkedin', utm_medium: 'Social', password: 'x', utm_term: '<b>' });
  assert.deepEqual(out, { utm_source: 'linkedin', utm_medium: 'social' });
});

test('sanitizeUtm ignores non-objects and arrays', () => {
  assert.deepEqual(u.sanitizeUtm(null), {});
  assert.deepEqual(u.sanitizeUtm('utm_source=x'), {});
  assert.deepEqual(u.sanitizeUtm(['utm_source']), {});
});

test('utmFromQuery reads a query string with or without the leading question mark', () => {
  assert.deepEqual(u.utmFromQuery('?utm_source=news&utm_campaign=spring-26&ref=abc'), {
    utm_source: 'news',
    utm_campaign: 'spring-26',
  });
  assert.deepEqual(u.utmFromQuery('utm_content=hero'), { utm_content: 'hero' });
});

test('utmColumns maps every field, using null for missing ones', () => {
  assert.deepEqual(u.utmColumns({ utm_source: 'x', utm_term: 'y' }), {
    utmSource: 'x',
    utmMedium: null,
    utmCampaign: null,
    utmTerm: 'y',
    utmContent: null,
  });
});
