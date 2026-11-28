/**
 * Unit checks for blueprint section 19 (documents): folders, retention clean-up, inline preview,
 * integrity verification and storage usage. Pure rules only.
 * Run: node scripts/unit-phase15.cjs   (uses the "typescript" package to read the TS sources)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const cache = new Map();
function load(relative) {
  const file = path.resolve(__dirname, '..', 'src', relative) + '.ts';
  if (cache.has(file)) return cache.get(file).exports;
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const m = { exports: {} };
  cache.set(file, m);
  const dir = path.dirname(file);
  const req = (request) => {
    if (!request.startsWith('.')) return require(request);
    return load(path.relative(path.resolve(__dirname, '..', 'src'), path.resolve(dir, request)));
  };
  new Function('module', 'exports', 'require', js)(m, m.exports, req);
  return m.exports;
}

const f = load('documents/folders.rules');
const r = load('documents/retention.rules');
const p = load('documents/preview.rules');
const i = load('documents/integrity.rules');
const s = load('documents/storage.rules');

let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
};

const NOW = new Date('2026-11-28T10:00:00Z');
const doc = (over = {}) => ({ createdAt: new Date('2019-01-01T00:00:00Z'), retentionPolicy: '3y', legalHold: false, purgedAt: null, ...over });

check('folder paths: valid shapes accepted', () => {
  for (const ok of ['/', '/a', '/contracts', '/a/b_c-1', '/a/b/c/d/e/f', '/' + 'a'.repeat(60)]) {
    assert.equal(f.validateFolder(ok).ok, true, ok);
  }
});

check('folder paths: depth, segments, characters and dots refused', () => {
  const bad = [
    'a', // no leading slash
    '/a/b/c/d/e/f/g', // depth 7
    '/a/../b', // dot dot
    '/a/', // trailing slash, empty segment
    '//', // empty segments
    '/a//b', // doubled slash
    '/A', // uppercase
    '/a.b', // dot inside a name
    '/a b', // space
    '/' + 'a'.repeat(61), // 61 characters
    '', // empty
  ];
  for (const b of bad) assert.equal(f.validateFolder(b).ok, false, JSON.stringify(b));
  assert.equal(f.validateFolder(42).ok, false);
  assert.equal(f.validateFolder(null).ok, false);
});

check('folder helpers: depth, parent, ancestors and containment', () => {
  assert.equal(f.folderDepth('/'), 0);
  assert.equal(f.folderDepth('/a/b'), 2);
  assert.equal(f.parentFolder('/a/b'), '/a');
  assert.equal(f.parentFolder('/a'), '/');
  assert.equal(f.parentFolder('/'), '/');
  assert.deepEqual(f.ancestorFolders('/a/b/c'), ['/a', '/a/b']);
  assert.equal(f.isWithinFolder('/a/b', '/a'), true);
  assert.equal(f.isWithinFolder('/ab', '/a'), false);
  assert.equal(f.isWithinFolder('/anything', '/'), true);
});

check('slugSegment makes a valid segment from free text', () => {
  assert.equal(f.slugSegment('  My Report 2026! '), 'my-report-2026');
  assert.equal(f.slugSegment('Ünïcode/..'), 'ncode');
  assert.equal(f.slugSegment('x'.repeat(80)).length, 60);
  assert.equal(f.validateFolder('/' + f.slugSegment('Client Contracts')).ok, true);
});

check('folder tree: counts roll up, empty ancestors appear, parent before child', () => {
  const tree = f.buildFolderTree([
    { folder: '/a/b', count: 2 },
    { folder: '/a', count: 1 },
    { folder: '/', count: 3 },
    { folder: '/c', count: 0 },
    { folder: 'bad path', count: 9 },
  ]);
  assert.deepEqual(
    tree.map((n) => n.path),
    ['/', '/a', '/a/b', '/c'],
  );
  const byPath = Object.fromEntries(tree.map((n) => [n.path, n]));
  assert.equal(byPath['/'].totalCount, 6);
  assert.equal(byPath['/a'].ownCount, 1);
  assert.equal(byPath['/a'].totalCount, 3);
  assert.equal(byPath['/a/b'].name, 'b');
  assert.equal(byPath['/a/b'].depth, 2);
  assert.equal(byPath['/c'].totalCount, 0);
});

check('folder tree: empty input still gives the root', () => {
  const tree = f.buildFolderTree([]);
  assert.equal(tree.length, 1);
  assert.equal(tree[0].path, '/');
  assert.equal(tree[0].totalCount, 0);
});

check('retention: a document past its period is due', () => {
  assert.equal(r.retentionStatus(doc(), NOW), 'due');
  assert.equal(r.canPurge(doc(), NOW).ok, true);
});

check('retention: a document inside its period is retained', () => {
  assert.equal(r.retentionStatus(doc({ createdAt: new Date('2026-01-01T00:00:00Z'), retentionPolicy: '1y' }), NOW), 'retained');
  assert.equal(r.canPurge(doc({ createdAt: new Date('2026-01-01T00:00:00Z'), retentionPolicy: '1y' }), NOW).ok, false);
});

check('retention: the end date itself counts as due, one moment before does not', () => {
  const created = new Date('2025-11-28T10:00:00Z');
  assert.equal(r.retentionStatus(doc({ createdAt: created, retentionPolicy: '1y' }), new Date('2026-11-28T09:59:59Z')), 'retained');
  assert.equal(r.retentionStatus(doc({ createdAt: created, retentionPolicy: '1y' }), new Date('2026-11-28T10:00:00Z')), 'due');
});

check('retention: a legal hold blocks purge even after the period', () => {
  assert.equal(r.retentionStatus(doc({ legalHold: true }), NOW), 'held');
  assert.equal(r.canPurge(doc({ legalHold: true }), NOW).ok, false);
});

check('retention: purged stays purged, permanent is never purged', () => {
  assert.equal(r.retentionStatus(doc({ purgedAt: new Date('2026-01-01') }), NOW), 'purged');
  assert.equal(r.retentionStatus(doc({ retentionPolicy: 'permanent' }), NOW), 'permanent');
  assert.equal(r.canPurge(doc({ retentionPolicy: 'permanent' }), NOW).ok, false);
});

check('retention: an unknown policy is never treated as due', () => {
  assert.equal(r.retentionStatus(doc({ retentionPolicy: '99y' }), NOW), 'unknown_policy');
  assert.equal(r.retentionStatus(doc({ retentionPolicy: '' }), NOW), 'unknown_policy');
  assert.equal(r.retentionEnd(doc({ retentionPolicy: 'bogus' })), null);
});

check('retention: end date and batch size', () => {
  assert.equal(r.retentionEnd(doc({ retentionPolicy: '7y' })).toISOString().slice(0, 10), '2026-01-01');
  assert.equal(r.retentionEnd(doc({ retentionPolicy: 'permanent' })), null);
  assert.equal(r.PURGE_BATCH_SIZE, 50);
});

check('preview: only the five previewable types are allowed inline', () => {
  for (const ok of ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif']) assert.equal(p.canPreview(ok), true, ok);
  for (const no of ['image/svg+xml', 'text/html', 'image/avif', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'video/mp4', 'application/zip']) {
    assert.equal(p.canPreview(no), false, no);
  }
});

check('preview: headers are inline, nosniff, sandboxed and never cached publicly', () => {
  const h = p.previewHeaders('application/pdf', 'contract-v2.pdf');
  assert.equal(h['Content-Disposition'], 'inline; filename="contract-v2.pdf"');
  assert.equal(h['X-Content-Type-Options'], 'nosniff');
  assert.match(h['Content-Security-Policy'], /default-src 'none'/);
  assert.match(h['Content-Security-Policy'], /sandbox/);
  assert.equal(h['Cache-Control'], 'private, no-store');
  assert.equal(h['Content-Type'], 'application/pdf');
});

check('preview: an unsafe filename is replaced, so it cannot break the header', () => {
  const h = p.previewHeaders('image/png', 'a"; evil=1\r\nX: y');
  assert.equal(h['Content-Disposition'], 'inline; filename="document"');
});

check('integrity: equal well-formed digests match, anything else does not', () => {
  const a = 'a'.repeat(64);
  const b = 'b'.repeat(64);
  assert.equal(i.checksumMatches(a, a), true);
  assert.equal(i.checksumMatches(a, b), false);
  assert.equal(i.checksumMatches('A'.repeat(64), 'A'.repeat(64)), false);
  assert.equal(i.checksumMatches('short', 'short'), false);
  assert.equal(i.checksumMatches(a, ''), false);
});

check('storage: categories map from MIME types', () => {
  assert.equal(s.mimeCategory('application/pdf'), 'pdf');
  assert.equal(s.mimeCategory('image/webp'), 'image');
  assert.equal(s.mimeCategory('video/quicktime'), 'video');
  assert.equal(s.mimeCategory('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), 'office');
  assert.equal(s.mimeCategory('text/plain'), 'text');
  assert.equal(s.mimeCategory('application/zip'), 'archive');
  assert.equal(s.mimeCategory('application/octet-stream'), 'other');
});

check('storage: totals, categories in fixed order, folders largest first', () => {
  const out = s.summarizeStorage([
    { mimeType: 'application/pdf', folder: '/a', sizeBytes: 100 },
    { mimeType: 'image/png', folder: '/b', sizeBytes: 300 },
    { mimeType: 'application/pdf', folder: '/b', sizeBytes: 50 },
  ]);
  assert.equal(out.totalBytes, 450);
  assert.equal(out.totalFiles, 3);
  assert.deepEqual(
    out.byCategory.map((c) => c.category),
    ['pdf', 'image', 'video', 'office', 'text', 'archive', 'other'],
  );
  assert.deepEqual(out.byCategory[0], { category: 'pdf', bytes: 150, files: 2 });
  assert.deepEqual(out.byFolder.map((x) => x.folder), ['/b', '/a']);
  assert.equal(out.byFolder[0].bytes, 350);
});

check('storage: empty input gives zeros', () => {
  const out = s.summarizeStorage([]);
  assert.equal(out.totalBytes, 0);
  assert.equal(out.byFolder.length, 0);
  assert.equal(out.byCategory.every((c) => c.bytes === 0 && c.files === 0), true);
});

console.log(`\n${passed} checks passed`);
