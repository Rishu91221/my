const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./load-ts.cjs');
const p = load('leads/proposal.rules');

const catalogueSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'services-catalogue', 'service-records.ts'), 'utf8');

test('the proposal service list is exactly the catalogue slugs (29), so the two cannot drift apart', () => {
  const catalogueSlugs = [...catalogueSrc.matchAll(/slug: "([a-z0-9-]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(p.PROPOSAL_SERVICE_SLUGS).size, 29);
  assert.deepEqual([...p.PROPOSAL_SERVICE_SLUGS].sort(), [...new Set(catalogueSlugs)].sort());
});

test('unknown and repeated services are dropped, the order picked is kept, and the list is capped', () => {
  assert.deepEqual(p.cleanServiceSlugs(['crm', 'nope', 'crm', 'seo']), ['crm', 'seo']);
  assert.deepEqual(p.cleanServiceSlugs(['<script>', 'website']), ['website']);
  assert.equal(p.cleanServiceSlugs(p.PROPOSAL_SERVICE_SLUGS.slice(0, 10)).length, p.MAX_PROPOSAL_SERVICES);
  assert.deepEqual(p.cleanServiceSlugs([]), []);
});

test('the stored message carries the services and timeline above the visitor text', () => {
  const m = p.proposalMessage(['crm', 'seo'], '1-3-months', 'We need a pipeline.');
  assert.equal(m, 'Proposal request\nServices: crm, seo\nTimeline: 1 to 3 months\n\nWe need a pipeline.');
});

test('every timeline has a readable label', () => {
  for (const [key, label] of Object.entries(p.PROPOSAL_TIMELINES)) assert.ok(label.length > 3, key);
});
