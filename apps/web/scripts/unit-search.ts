// Pure-rule checks for site search. Run with: node --experimental-strip-types scripts/unit-search.ts
import assert from 'node:assert/strict';
import { tokenize, scoreEntry, searchEntries, type SearchEntry } from '../src/lib/search.ts';

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

const entries: SearchEntry[] = [
  { title: 'Web Development', href: '/services/web-development', section: 'Service', text: 'Next.js sites' },
  { title: 'Mobile App Development', href: '/services/app-development', section: 'Service', text: 'iOS and Android' },
  { title: 'Pricing', href: '/pricing', section: 'Page', text: 'Engagement models and web projects' },
  { title: 'GST invoice', href: '/glossary', section: 'Glossary', text: 'Tax document for billing' },
];

check('tokenize lowercases, folds accents and drops punctuation', () => {
  assert.deepEqual(tokenize('  Café, WEB-dev!  '), ['cafe', 'web', 'dev']);
});

check('tokenize returns nothing for blank or symbol-only input', () => {
  assert.deepEqual(tokenize('   '), []);
  assert.deepEqual(tokenize('!!! ---'), []);
});

check('tokenize caps the number of words', () => {
  assert.equal(tokenize('a b c d e f g h i j k').length, 8);
});

check('scoreEntry returns 0 when any word is missing (AND semantics)', () => {
  assert.equal(scoreEntry(entries[0], ['web', 'android']), 0);
});

check('scoreEntry ranks a title hit above a body-only hit', () => {
  const titleHit = scoreEntry(entries[0], ['web']);
  const bodyHit = scoreEntry(entries[2], ['web']);
  assert.ok(titleHit > bodyHit, `title ${titleHit} should beat body ${bodyHit}`);
});

check('searchEntries returns nothing for an empty query', () => {
  assert.deepEqual(searchEntries(entries, '   '), []);
});

check('searchEntries finds entries that contain every word', () => {
  const hits = searchEntries(entries, 'development app');
  assert.deepEqual(hits.map((h) => h.href), ['/services/app-development']);
});

check('searchEntries sorts by score, then title', () => {
  const hits = searchEntries(entries, 'web');
  assert.equal(hits[0].href, '/services/web-development');
  assert.equal(hits[1].href, '/pricing');
});

check('searchEntries respects the limit', () => {
  const many: SearchEntry[] = Array.from({ length: 30 }, (_, i) => ({
    title: `Item ${i}`,
    href: `/item/${i}`,
    section: 'Page',
  }));
  assert.equal(searchEntries(many, 'item', 5).length, 5);
});

check('searchEntries is stable for identical input', () => {
  const a = searchEntries(entries, 'development').map((h) => h.href);
  const b = searchEntries(entries, 'development').map((h) => h.href);
  assert.deepEqual(a, b);
});

console.log(`\n${passed} search checks passed`);
