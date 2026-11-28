// Pure checks for src/lib/documents-folders.ts. Run: node --experimental-strip-types scripts/unit-documents-folders.ts
import assert from 'node:assert/strict';
import {
  canPreviewMime,
  categoryLabel,
  childFolder,
  cleanTotp,
  folderDepth,
  folderError,
  formatBytes,
  isTotpShape,
  latestVersion,
  retentionStatusLabel,
  slugSegment,
} from '../src/lib/documents-folders.ts';

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

check('folder paths: valid ones have no error', () => {
  for (const ok of ['/', '/a', '/client-contracts/2026', '/a/b/c/d/e/f', '/' + 'a'.repeat(60)]) {
    assert.equal(folderError(ok), null, ok);
  }
});

check('folder paths: invalid ones give a message', () => {
  const bad = ['a', '/a/', '//', '/a//b', '/a/../b', '/A', '/a.b', '/a b', '/a/b/c/d/e/f/g', '/' + 'a'.repeat(61)];
  for (const b of bad) assert.notEqual(folderError(b), null, b);
});

check('child folder: slugs the name and joins it to the parent', () => {
  assert.deepEqual(childFolder('/', 'Client Contracts'), { ok: true, path: '/client-contracts' });
  assert.deepEqual(childFolder('/a', 'Q3 2026'), { ok: true, path: '/a/q3-2026' });
});

check('child folder: a name with no usable characters is refused', () => {
  const r = childFolder('/', '!!!');
  assert.equal(r.ok, false);
});

check('child folder: a full tree refuses a seventh level', () => {
  const deep = '/a/b/c/d/e/f';
  assert.equal(childFolder(deep, 'g').ok, false);
});

check('slugSegment: lowercase, spaces to hyphens, length capped', () => {
  assert.equal(slugSegment('  Hello World_1 '), 'hello-world_1');
  assert.equal(slugSegment('x'.repeat(90)).length, 60);
});

check('folder depth', () => {
  assert.equal(folderDepth('/'), 0);
  assert.equal(folderDepth('/a/b'), 2);
});

check('byte formatting', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
  assert.equal(formatBytes(3 * 1024 ** 3), '3.0 GB');
  assert.equal(formatBytes(Number.NaN), '0 B');
});

check('labels fall back safely for unknown keys', () => {
  assert.equal(retentionStatusLabel('due'), 'Due for clean-up');
  assert.equal(retentionStatusLabel('held'), 'Legal hold');
  assert.equal(retentionStatusLabel('mystery'), 'Unknown');
  assert.equal(categoryLabel('office'), 'Office files');
  assert.equal(categoryLabel('weird'), 'weird');
});

check('latest version is the highest number, null for none', () => {
  assert.equal(latestVersion([{ versionNo: 2 }, { versionNo: 5 }, { versionNo: 3 }])?.versionNo, 5);
  assert.equal(latestVersion([]), null);
});

check('preview offered only for the five inline types', () => {
  assert.equal(canPreviewMime('application/pdf'), true);
  assert.equal(canPreviewMime('image/webp'), true);
  assert.equal(canPreviewMime('image/svg+xml'), false);
  assert.equal(canPreviewMime('application/vnd.openxmlformats-officedocument.wordprocessingml.document'), false);
});

check('2FA input: digits only, six characters, shape check', () => {
  assert.equal(cleanTotp('12 34-56789'), '123456');
  assert.equal(isTotpShape('123456'), true);
  assert.equal(isTotpShape('12345'), false);
  assert.equal(isTotpShape('12345a'), false);
});

console.log(`\n${passed} checks passed`);
