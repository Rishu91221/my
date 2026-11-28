const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const resp = load('infra/redis/resp.rules');
const cache = load('infra/cache/cache.rules');
const mon = load('infra/monitoring/monitoring.rules');

test('commands encode as RESP arrays with byte lengths', () => {
  assert.equal(resp.encodeCommand(['GET', 'content:homepage']), '*2\r\n$3\r\nGET\r\n$16\r\ncontent:homepage\r\n');
  assert.equal(resp.encodeCommand(['SET', 'k', 'é', 'EX', 60]), '*5\r\n$3\r\nSET\r\n$1\r\nk\r\n$2\r\né\r\n$2\r\nEX\r\n$2\r\n60\r\n');
});

test('replies parse: simple string, integer, bulk, nil and array', () => {
  assert.deepEqual(resp.parseReply(Buffer.from('+OK\r\n')), { value: 'OK', next: 5 });
  assert.deepEqual(resp.parseReply(Buffer.from(':42\r\n')).value, 42);
  assert.deepEqual(resp.parseReply(Buffer.from('$5\r\nhello\r\n')).value, 'hello');
  assert.deepEqual(resp.parseReply(Buffer.from('$-1\r\n')).value, null);
  assert.deepEqual(resp.parseReply(Buffer.from('*2\r\n$1\r\na\r\n:7\r\n')).value, ['a', 7]);
});

test('an incomplete reply returns null so the caller can wait for more bytes', () => {
  assert.equal(resp.parseReply(Buffer.from('$5\r\nhel')), null);
  assert.equal(resp.parseReply(Buffer.from('+OK')), null);
  assert.equal(resp.parseReply(Buffer.from('*2\r\n$1\r\na\r\n')), null);
});

test('an error reply is returned as an error value, and garbage is refused', () => {
  assert.deepEqual(resp.parseReply(Buffer.from('-ERR nope\r\n')).value, { error: 'ERR nope' });
  assert.throws(() => resp.parseReply(Buffer.from('?bad\r\n')));
});

test('cache keys are namespaced and cannot carry unsafe characters', () => {
  assert.equal(cache.cacheKey('content', ['Homepage', 'en_IN']), 'content:homepage:en_in');
  assert.equal(cache.cacheKey('content', ['../admin/secrets']), 'content:..-admin-secrets');
  assert.throws(() => cache.cacheKey('CONTENT!', ['x']));
});

test('lifetimes are clamped between one second and one day', () => {
  assert.equal(cache.clampTtl(undefined), 60);
  assert.equal(cache.clampTtl(0), 1);
  assert.equal(cache.clampTtl(10 ** 9), 86_400);
  assert.equal(cache.clampTtl(NaN), 60);
});

test('Redis addresses: scheme, port, password and database are read; other schemes are refused', () => {
  assert.deepEqual(cache.parseRedisUrl('redis://:s3cret%21@cache.internal:6380/2'), { host: 'cache.internal', port: 6380, password: 's3cret!', db: 2, tls: false });
  assert.equal(cache.parseRedisUrl('rediss://h.example.com').tls, true);
  assert.equal(cache.parseRedisUrl('rediss://h.example.com').port, 6379);
  assert.throws(() => cache.parseRedisUrl('http://h.example.com'));
  assert.throws(() => cache.parseRedisUrl('redis://h.example.com/99'));
  assert.throws(() => cache.parseRedisUrl('not a url'));
});

test('a client request id is kept only when it is safe to echo', () => {
  assert.equal(mon.acceptRequestId('abc-12345_x.y', () => 'gen'), 'abc-12345_x.y');
  assert.equal(mon.acceptRequestId('<script>', () => 'gen'), 'gen');
  assert.equal(mon.acceptRequestId('short', () => 'gen'), 'gen');
  assert.equal(mon.acceptRequestId(undefined, () => 'gen'), 'gen');
});

test('paths in logs and alerts never include the query string', () => {
  assert.equal(mon.pathOnly('/v1/portal/login?token=secret&email=a@b.c'), '/v1/portal/login');
  assert.equal(mon.pathOnly('/v1/health'), '/v1/health');
});

test('log lines are JSON with a time and a service name', () => {
  const line = JSON.parse(mon.logLine({ level: 'warn', status: 404 }, new Date('2026-11-28T06:00:00Z')));
  assert.equal(line.time, '2026-11-28T06:00:00.000Z');
  assert.equal(line.service, 'nova-api');
  assert.equal(line.status, 404);
});

test('alerts respect the cooldown', () => {
  assert.equal(mon.shouldAlert(0, mon.ALERT_COOLDOWN_MS - 1), false);
  assert.equal(mon.shouldAlert(0, mon.ALERT_COOLDOWN_MS), true);
});

test('error alerts escape markup and leave out bodies and query strings', () => {
  const text = mon.formatErrorAlert({ status: 500, method: 'POST', path: '/v1/x', requestId: 'req-1', name: 'Error', message: '<b>boom</b> & more' });
  assert.match(text, /&lt;b&gt;boom&lt;\/b&gt; &amp; more/);
  assert.match(text, /Status: 500/);
  const long = mon.formatErrorAlert({ status: 500, method: 'GET', path: '/', requestId: 'r', name: 'E', message: 'x'.repeat(1000) });
  assert.ok(long.length < 600);
});
