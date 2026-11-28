const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const media = load('media/media.rules');
const videos = load('videos/videos.rules');
const reusable = load('reusable-blocks/reusable.rules');
const cases = load('case-studies/case-study.rules');
const errors = load('infra/monitoring/error-tracker');
const metrics = load('infra/monitoring/metrics.rules');

const HASH = 'a'.repeat(64);

test('media: a description is required unless the image is decorative', () => {
  assert.equal(media.validateMediaMeta({ alt: '' }).ok, false);
  const decorative = media.validateMediaMeta({ alt: 'ignored', decorative: true });
  assert.equal(decorative.ok, true);
  assert.equal(decorative.value.alt, '');
});

test('media: folders are slugs and default to general', () => {
  assert.equal(media.validateMediaMeta({ alt: 'x', folder: 'Team Photos' }).ok, false);
  assert.equal(media.validateMediaMeta({ alt: 'x' }).value.folder, 'general');
});

test('media: a stored image must be https with a checksum and an allowed type', () => {
  const ok = { url: 'https://cdn.example.com/a.jpg', mimeType: 'image/jpeg', sizeBytes: 100, sha256: HASH };
  assert.equal(media.validateNewAsset(ok).ok, true);
  assert.equal(media.validateNewAsset({ ...ok, url: 'http://cdn.example.com/a.jpg' }).ok, false);
  assert.equal(media.validateNewAsset({ ...ok, mimeType: 'image/svg+xml' }).ok, false);
  assert.equal(media.validateNewAsset({ ...ok, sha256: 'short' }).ok, false);
});

test('videos: a YouTube ID is 11 characters and a Vimeo ID is digits', () => {
  const yt = { title: 'Tour', provider: 'youtube', providerId: 'dQw4w9WgXcQ' };
  assert.equal(videos.validateVideo(yt).ok, true);
  assert.equal(videos.validateVideo({ ...yt, providerId: 'short' }).ok, false);
  assert.equal(videos.validateVideo({ title: 'V', provider: 'vimeo', providerId: '76979871' }).ok, true);
  assert.equal(videos.validateVideo({ title: 'V', provider: 'vimeo', providerId: 'abc' }).ok, false);
});

test('videos: an uploaded file needs an https address and a transcript', () => {
  const base = { title: 'Walkthrough', provider: 'file', fileUrl: 'https://cdn.example.com/walk.mp4' };
  assert.equal(videos.validateVideo(base).ok, false);
  assert.equal(videos.validateVideo({ ...base, transcript: 'Spoken words.' }).ok, true);
  assert.equal(videos.validateVideo({ ...base, fileUrl: 'http://x.example/a.mp4', transcript: 'x' }).ok, false);
  assert.equal(videos.validateVideo({ ...base, fileUrl: 'https://x.example/a.exe', transcript: 'x' }).ok, false);
});

test('videos: embed addresses use the privacy-enhanced hosts the CSP allows', () => {
  assert.equal(videos.embedUrl({ provider: 'youtube', providerId: 'dQw4w9WgXcQ', fileUrl: null }), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(videos.embedUrl({ provider: 'vimeo', providerId: '76979871', fileUrl: null }), 'https://player.vimeo.com/video/76979871');
  assert.equal(videos.embedUrl({ provider: 'file', providerId: null, fileUrl: 'https://x.example/a.mp4' }), 'https://x.example/a.mp4');
});

test('reusable blocks: content is checked by the page rules', () => {
  const ok = reusable.validateReusable({ name: 'Trust strip', blocks: [{ kind: 'paragraph', text: 'Trusted by teams.' }] });
  assert.equal(ok.ok, true, ok.ok ? '' : ok.problems.join(' | '));
  assert.equal(reusable.validateReusable({ name: 'Bad', blocks: [{ kind: 'script', text: 'x' }] }).ok, false);
  assert.equal(reusable.validateReusable({ name: '', blocks: [] }).ok, false);
});

const study = (extra = {}) => ({ slug: 'retail-rebuild', title: 'Retail rebuild', summary: 'A store rebuilt in six weeks.', ...extra });

test('case studies: a valid record is accepted with empty lists by default', () => {
  const r = cases.validateCaseStudy(study());
  assert.equal(r.ok, true, r.ok ? '' : r.problems.join(' | '));
  assert.deepEqual(r.value.metrics, []);
  assert.equal(r.value.featured, false);
});

test('case studies: limits on metrics, galleries and addresses are enforced', () => {
  const many = Array.from({ length: 7 }, (_, i) => ({ label: `m${i}`, value: '1' }));
  assert.equal(cases.validateCaseStudy(study({ metrics: many })).ok, false);
  assert.equal(cases.validateCaseStudy(study({ gallery: ['http://x.example/a.jpg'] })).ok, false);
  assert.equal(cases.validateCaseStudy(study({ slug: 'Not A Slug' })).ok, false);
  assert.equal(cases.validateCaseStudy(study({ sortOrder: 10000 })).ok, false);
});

test('case studies: publishing needs the outcome written up', () => {
  assert.equal(cases.publishProblems({ summary: 'x', outcome: null }).length, 1);
  assert.deepEqual(cases.publishProblems({ summary: 'x', outcome: 'Sales up 30%' }), []);
});

test('case studies: visible only once published and past its time; edits return to draft', () => {
  const now = new Date('2026-06-02T09:00:00Z');
  assert.equal(cases.isPubliclyVisible({ status: 'draft', publishedAt: null }, now), false);
  assert.equal(cases.isPubliclyVisible({ status: 'published', publishedAt: new Date('2026-06-01T00:00:00Z') }, now), true);
  assert.equal(cases.statusAfterEdit('published'), 'draft');
  assert.equal(cases.statusAfterEdit('archived'), 'archived');
});

test('error tracking: a DSN is read into its parts, and a bad one turns reporting off', () => {
  assert.deepEqual(errors.parseDsn('https://abc123@o1.ingest.example.io/42'), {
    protocol: 'https', host: 'o1.ingest.example.io', projectId: '42', publicKey: 'abc123',
  });
  assert.equal(errors.parseDsn(undefined), null);
  assert.equal(errors.parseDsn('https://o1.example.io/42'), null);
  assert.equal(errors.parseDsn('ftp://k@h/1'), null);
  assert.equal(errors.parseDsn('https://k@h/not-a-number'), null);
});

test('error tracking: emails, tokens and secret parameters are scrubbed', () => {
  const s = errors.scrub('user jane@example.com failed token=abc123 and key ' + 'Z'.repeat(40));
  assert.ok(!s.includes('jane@example.com'));
  assert.ok(s.includes('[email]'));
  assert.ok(s.includes('token=[redacted]'));
  assert.ok(s.includes('[redacted]'));
});

test('error tracking: the envelope has a header, an item header and the payload, with a correct length', () => {
  const dsn = { protocol: 'https', host: 'h.example', projectId: '7', publicKey: 'k' };
  const env = errors.buildEnvelope(dsn, { eventId: 'e1', timestamp: 't', message: 'boom', exceptionType: 'Error', tags: { a: 'b' } }, 'sent');
  const [header, itemHeader, payload] = env.trimEnd().split('\n');
  assert.equal(JSON.parse(header).event_id, 'e1');
  assert.equal(JSON.parse(itemHeader).type, 'event');
  assert.equal(JSON.parse(itemHeader).length, Buffer.byteLength(payload));
  assert.equal(JSON.parse(payload).exception.values[0].value, 'boom');
});

test('error tracking: reporting resolves false without a DSN and never throws on a network failure', async () => {
  assert.equal(await errors.reportError(new Error('x'), { requestId: 'r', method: 'GET', path: '/', status: 500 }, {}), false);
  const env = { SENTRY_DSN: 'https://k@h.example/7', NODE_ENV: 'test' };
  const failing = async () => { throw new Error('offline'); };
  assert.equal(await errors.reportError(new Error('x'), { requestId: 'r', method: 'GET', path: '/a?b=1', status: 500 }, env, failing), false);
});

test('metrics: ids in paths become :id, the query is dropped, and status is grouped by class', () => {
  assert.equal(metrics.routeLabel('/v1/leads/42?x=1'), '/v1/leads/:id');
  assert.equal(metrics.routeLabel('/v1/blog/articles/hello-world'), '/v1/blog/articles/hello-world');
  assert.equal(metrics.statusClass(404), '4xx');
});

test('metrics: the bearer token is compared exactly', () => {
  assert.equal(metrics.tokenMatches('secret-token', 'secret-token'), true);
  assert.equal(metrics.tokenMatches('secret-tokeX', 'secret-token'), false);
  assert.equal(metrics.tokenMatches('', 'secret-token'), false);
});

test('metrics: the exposition text counts requests and fills the histogram buckets', () => {
  const r = new metrics.MetricsRegistry();
  r.record('get', '/v1/health', 200, 0.03);
  r.record('GET', '/v1/health', 200, 0.4);
  r.record('GET', '/v1/health', 500, 3);
  const text = r.render(Date.now());
  assert.ok(text.includes('nova_http_requests_total{method="GET",route="/v1/health",status="2xx"} 2'));
  assert.ok(text.includes('nova_http_requests_total{method="GET",route="/v1/health",status="5xx"} 1'));
  assert.ok(text.includes('nova_http_request_duration_seconds_bucket{method="GET",route="/v1/health",le="0.05"} 1'));
  assert.ok(text.includes('nova_http_request_duration_seconds_bucket{method="GET",route="/v1/health",le="+Inf"} 3'));
  assert.ok(text.includes('nova_http_request_duration_seconds_count{method="GET",route="/v1/health"} 3'));
});
