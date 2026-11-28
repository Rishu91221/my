const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const b = load('blog/blog.rules');

const article = (extra = {}) => ({
  title: 'Shipping faster',
  slug: 'shipping-faster',
  authorId: 1,
  body: [{ kind: 'paragraph', text: 'Hello there.' }],
  ...extra,
});

test('a minimal valid article is accepted with null for the optional fields', () => {
  const r = b.validateArticle(article());
  assert.equal(r.ok, true, r.ok ? '' : r.problems.join(' | '));
  assert.equal(r.value.excerpt, null);
  assert.equal(r.value.categoryId, null);
  assert.equal(r.value.coverImage, null);
});

test('a bad slug, a missing author and a long title are each refused', () => {
  assert.equal(b.validateArticle(article({ slug: 'Bad Slug' })).ok, false);
  assert.equal(b.validateArticle(article({ authorId: undefined })).ok, false);
  assert.equal(b.validateArticle(article({ title: 'x'.repeat(161) })).ok, false);
});

test('an unknown block kind is refused, and so is a list with no items', () => {
  assert.equal(b.validateArticle(article({ body: [{ kind: 'script', text: 'x' }] })).ok, false);
  assert.equal(b.validateArticle(article({ body: [{ kind: 'list', ordered: false, items: [] }] })).ok, false);
});

test('heading levels are limited to 2 and 3', () => {
  assert.equal(b.validateArticle(article({ body: [{ kind: 'heading', level: 4, text: 'x' }] })).ok, false);
  assert.equal(b.validateArticle(article({ body: [{ kind: 'heading', level: 2, text: 'x' }] })).ok, true);
});

test('an image must be a path on this site or an https address', () => {
  assert.equal(b.validateArticle(article({ body: [{ kind: 'image', src: 'http://x.example/a.png', alt: 'a' }] })).ok, false);
  assert.equal(b.validateArticle(article({ body: [{ kind: 'image', src: 'javascript:alert(1)', alt: 'a' }] })).ok, false);
  assert.equal(b.validateArticle(article({ body: [{ kind: 'image', src: '/images/a.jpg', alt: 'a' }] })).ok, true);
});

test('an image needs a description for accessibility', () => {
  assert.equal(b.validateArticle(article({ body: [{ kind: 'image', src: '/images/a.jpg', alt: '' }] })).ok, false);
});

test('control characters in the body are refused', () => {
  assert.equal(b.validateArticle(article({ body: [{ kind: 'paragraph', text: 'a\u0007b' }] })).ok, false);
});

test('publishing now or within the grace period is published immediately', () => {
  const now = new Date('2026-06-01T10:00:00Z');
  assert.deepEqual(b.planPublish(now, null), { ok: true, value: { status: 'published', publishedAt: now } });
  const soon = new Date(now.getTime() + 30_000);
  assert.equal(b.planPublish(now, soon).value.status, 'published');
});

test('a later time schedules the article for that time', () => {
  const now = new Date('2026-06-01T10:00:00Z');
  const later = new Date('2026-06-02T09:00:00Z');
  const r = b.planPublish(now, later);
  assert.equal(r.value.status, 'scheduled');
  assert.equal(r.value.publishedAt.getTime(), later.getTime());
});

test('a time in the past and an invalid date are refused', () => {
  const now = new Date('2026-06-01T10:00:00Z');
  assert.equal(b.planPublish(now, new Date('2026-05-01T00:00:00Z')).ok, false);
  assert.equal(b.planPublish(now, new Date('nope')).ok, false);
});

test('scheduled articles become live by themselves once their time passes', () => {
  const at = new Date('2026-06-02T09:00:00Z');
  const scheduled = { status: 'scheduled', publishedAt: at };
  assert.equal(b.isLive(scheduled, new Date('2026-06-02T08:59:00Z')), false);
  assert.equal(b.isLive(scheduled, new Date('2026-06-02T09:00:00Z')), true);
});

test('drafts and archived articles are never live', () => {
  const now = new Date('2026-06-02T09:00:00Z');
  const past = new Date('2026-01-01T00:00:00Z');
  assert.equal(b.isLive({ status: 'draft', publishedAt: null }, now), false);
  assert.equal(b.isLive({ status: 'archived', publishedAt: past }, now), false);
  assert.equal(b.isLive({ status: 'published', publishedAt: past }, now), true);
});

test('editing a live or scheduled article returns it to draft; archived stays archived', () => {
  assert.equal(b.statusAfterEdit('published'), 'draft');
  assert.equal(b.statusAfterEdit('scheduled'), 'draft');
  assert.equal(b.statusAfterEdit('draft'), 'draft');
  assert.equal(b.statusAfterEdit('archived'), 'archived');
});

test('reading time is at least one minute and counts list items and captions', () => {
  assert.equal(b.readingMinutes([]), 1);
  const words = Array.from({ length: 440 }, () => 'word').join(' ');
  assert.equal(b.readingMinutes([{ kind: 'paragraph', text: words }]), 2);
  assert.equal(b.wordCount([{ kind: 'list', ordered: true, items: ['one two', 'three'] }]), 3);
});

test('a slug is suggested from a title', () => {
  assert.equal(b.suggestSlug('Hello, World 2026!'), 'hello-world-2026');
  assert.equal(b.suggestSlug('  Café Déjà vu  '), 'cafe-deja-vu');
  assert.equal(b.suggestSlug('!!!'), '');
});

test('query numbers fall back when missing, malformed or out of range', () => {
  assert.equal(b.parseIntInRange(undefined, 1, 50, 12), 12);
  assert.equal(b.parseIntInRange('abc', 1, 50, 12), 12);
  assert.equal(b.parseIntInRange('7', 1, 50, 12), 7);
  assert.equal(b.parseIntInRange('500', 1, 50, 12), 12);
});

test('categories and authors are validated', () => {
  assert.equal(b.validateCategory({ name: 'Engineering', slug: 'engineering' }).ok, true);
  assert.equal(b.validateCategory({ name: '', slug: 'engineering' }).ok, false);
  assert.equal(b.validateAuthor({ name: 'Asha', slug: 'asha', avatarUrl: 'http://x.example/a.png' }).ok, false);
  assert.equal(b.validateAuthor({ name: 'Asha', slug: 'asha', avatarUrl: '/team/asha.jpg' }).ok, true);
});
