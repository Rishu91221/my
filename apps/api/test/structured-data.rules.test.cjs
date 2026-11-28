const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const sd = load('seo/structured-data.rules');

const lb = load('telemetry/latency-budget.rules');

const goodPage = `<html><head><title>Website development</title>
<meta name="description" content="We build fast websites."><link rel="canonical" href="https://x.test/services/website">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"How long?","acceptedAnswer":{"@type":"Answer","text":"Six weeks."}}]}</script>
</head><body><h1>Website</h1></body></html>`;

test('a well-formed page has no problems', () => {
  assert.deepEqual(sd.auditPage(goodPage).problems, []);
  assert.equal(sd.auditPage(goodPage).jsonLdBlocks, 1);
});

test('missing title, description, canonical and h1 are each reported', () => {
  const bare = '<html><head></head><body></body></html>';
  const problems = sd.auditPage(bare).problems;
  assert.ok(problems.includes('page has no title'));
  assert.ok(problems.includes('page has no meta description'));
  assert.ok(problems.includes('page has no canonical URL'));
  assert.ok(problems.some((p) => p.includes('expected one')));
});

test('an empty meta description is not counted', () => {
  const html = goodPage.replace('content="We build fast websites."', 'content=""');
  assert.ok(sd.auditPage(html).problems.includes('page has no meta description'));
});

test('broken JSON-LD and an FAQ with no answer are reported', () => {
  const broken = goodPage.replace('{"@context"', '{"@context"') .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '<script type="application/ld+json">{not json</script>');
  assert.ok(sd.auditPage(broken).problems.some((p) => p.includes('do not parse')));
  const noAnswer = goodPage.replace('"text":"Six weeks."', '"text":""');
  assert.ok(sd.auditPage(noAnswer).problems.some((p) => p.includes('no answer text')));
});

test('the audit only fetches plain site paths', () => {
  assert.equal(sd.safeSitePath('/services/website'), '/services/website');
  for (const bad of ['//evil.test/x', 'https://evil.test', 'services', '/a b', '/\\evil']) {
    assert.equal(sd.safeSitePath(bad), null, bad);
  }
});

test('budget evaluation runs on a fixed cadence', () => {
  assert.equal(lb.isEvaluationTick(0), false);
  assert.equal(lb.isEvaluationTick(lb.EVALUATE_EVERY), true);
  assert.equal(lb.isEvaluationTick(lb.EVALUATE_EVERY + 1), false);
});
