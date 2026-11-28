const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const d = load('cms/document.rules');

const page = (sections, meta = { title: 'About us' }) => ({ version: 1, meta, sections });
const ok = (r) => assert.equal(r.ok, true, r.ok ? '' : r.problems.join(' | '));
const fails = (r, fragment) => {
  assert.equal(r.ok, false, 'expected a refusal');
  assert.ok(r.problems.some((p) => p.includes(fragment)), `no problem mentions "${fragment}": ${r.problems.join(' | ')}`);
};

test('a page with every fixed section kind and free-form blocks is accepted', () => {
  ok(d.validatePage(page([
    { id: 'intro', kind: 'hero', heading: 'Welcome', subheading: 'Hello', cta: { label: 'Start', href: '/contact' } },
    { id: 'services', kind: 'cards', heading: 'What we do', items: [{ title: 'Design', text: 'Visual work', href: '/services/design' }] },
    { id: 'questions', kind: 'faq', items: [{ question: 'Price?', answer: 'Fixed.' }] },
    { id: 'signup', kind: 'cta', heading: 'Talk to us', button: { label: 'Contact', href: 'mailto:hello@example.com' } },
    { id: 'body', kind: 'blocks', blocks: [
      { kind: 'heading', level: 2, text: 'Our story' },
      { kind: 'paragraph', text: 'Plain text only.' },
      { kind: 'list', ordered: true, items: ['One', 'Two'] },
      { kind: 'image', src: '/images/team.jpg', alt: 'The team' },
      { kind: 'button', label: 'More', href: 'https://example.com' },
      { kind: 'quote', text: 'Good work.', cite: 'A client' },
      { kind: 'divider' },
    ] },
  ])));
});

test('an empty page is valid, so a new page can be saved before any section exists', () => {
  ok(d.validatePage(page([])));
});

test('an unknown section kind is refused', () => {
  fails(d.validatePage(page([{ id: 'x', kind: 'script', heading: 'x' }])), 'unknown section kind');
});

test('an unknown block kind is refused', () => {
  fails(d.validatePage(page([{ id: 'b', kind: 'blocks', blocks: [{ kind: 'html', text: '<b>x</b>' }] }])), 'not a known block kind');
});

test('dangerous and unexpected link forms are refused', () => {
  for (const href of ['javascript:alert(1)', '//evil.example', '/\\evil.example', 'http://insecure.example', 'data:text/html,x']) {
    assert.equal(d.isSafeHref(href), false, href);
  }
  for (const href of ['/contact', '#faq', 'https://example.com/a?b=1', 'mailto:a@b.co']) {
    assert.equal(d.isSafeHref(href), true, href);
  }
  fails(d.validatePage(page([{ id: 'h', kind: 'hero', heading: 'Hi', cta: { label: 'Go', href: 'javascript:alert(1)' } }])), 'must be a path on this site');
});

test('images must be a site path or https; plain http is refused', () => {
  fails(d.validatePage(page([{ id: 'b', kind: 'blocks', blocks: [{ kind: 'image', src: 'http://x.example/a.jpg', alt: 'a' }] }])), 'source must start with / or https://');
});

test('section ids must be unique within a page and well formed', () => {
  fails(d.validatePage(page([{ id: 'same', kind: 'blocks', blocks: [] }, { id: 'same', kind: 'blocks', blocks: [] }])), 'used more than once');
  fails(d.validatePage(page([{ id: 'Bad Id', kind: 'blocks', blocks: [] }])), 'needs an id');
});

test('text over its limit is refused', () => {
  fails(d.validatePage(page([{ id: 'b', kind: 'blocks', blocks: [{ kind: 'paragraph', text: 'x'.repeat(4001) }] }])), 'must be 4000 characters or fewer');
});

test('control characters are refused in text', () => {
  fails(d.validatePage(page([{ id: 'b', kind: 'blocks', blocks: [{ kind: 'paragraph', text: 'a\u0007b' }] }])), 'not allowed');
});

test('a page needs a title and the right version', () => {
  fails(d.validatePage({ version: 1, meta: {}, sections: [] }), 'Title is required');
  fails(d.validatePage({ version: 2, meta: { title: 'x' }, sections: [] }), 'version must be 1');
});

test('slugs are lowercase, hyphen separated and at most 80 characters', () => {
  assert.equal(d.validateSlug('about-us'), 'about-us');
  assert.equal(d.validateSlug(' pricing '), 'pricing');
  for (const bad of ['About Us', '-x', 'a--b', 'a/b', '', 'x'.repeat(81)]) assert.equal(d.validateSlug(bad), null, bad);
});

test('the site settings validate, and a bad colour is refused', () => {
  ok(d.validateSite({ version: 1, siteName: 'Acme', navigation: [{ label: 'Home', href: '/' }], footer: { links: [] }, theme: { primaryColor: '#1a2b3c' } }));
  fails(d.validateSite({ version: 1, siteName: 'Acme', navigation: [], footer: {}, theme: { primaryColor: 'red' } }), 'hex color');
});

test('the starting documents are themselves valid', () => {
  ok(d.validatePage(d.emptyPage('Home')));
  ok(d.validateSite(d.emptySite()));
});
