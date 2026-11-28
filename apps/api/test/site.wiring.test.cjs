const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const d = load('cms/document.rules');

const site = (extra = {}) => ({ version: 1, siteName: 'Acme', navigation: [], footer: { links: [] }, ...extra });

test('a site with theme tokens and copy overrides is accepted and kept', () => {
  const r = d.validateSite(site({
    theme: { version: 1, light: { 'brand-primary': '#1a2b3c' }, dark: {}, radius: 10 },
    copy: { 'footer.rights': 'Every right reserved.' },
  }));
  assert.equal(r.ok, true, r.ok ? '' : r.problems.join(' | '));
  assert.equal(r.value.theme.light['brand-primary'], '#1a2b3c');
  assert.equal(r.value.copy['footer.rights'], 'Every right reserved.');
});

test('a site saved with the old primaryColor field is migrated on save', () => {
  const r = d.validateSite(site({ theme: { primaryColor: '#1a2b3c' } }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.value.theme.light, { 'brand-primary': '#1a2b3c' });
  assert.deepEqual(r.value.theme.dark, { 'brand-primary': '#1a2b3c' });
});

test('a site with no theme and no copy gets the empty theme', () => {
  const r = d.validateSite(site());
  assert.equal(r.ok, true);
  assert.deepEqual(r.value.theme, { version: 1, light: {}, dark: {} });
  assert.deepEqual(r.value.copy, {});
});

test('an unreadable dark theme blocks the whole site save', () => {
  const r = d.validateSite(site({ theme: { version: 1, light: {}, dark: { 'text-primary': '#222222' } } }));
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => p.startsWith('Dark mode: text-primary')));
});

test('copy with markup blocks the site save', () => {
  const r = d.validateSite(site({ copy: { 'footer.rights': '<b>Bold</b>' } }));
  assert.equal(r.ok, false);
});

test('the built-in empty site document still validates', () => {
  assert.equal(d.validateSite(d.emptySite()).ok, true);
});
