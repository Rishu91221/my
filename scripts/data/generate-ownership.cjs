#!/usr/bin/env node
/**
 * Section 29: writes docs/DATA-OWNERSHIP.json for every table in apps/api/src/db/schema.ts.
 * It records which modules reference each table (a fact from the code), and whether the table has a
 * tenant column. It does NOT assign an owner: "most referenced by" is not ownership, so the owner field
 * stays null until a person sets it in docs/DATA-OWNERSHIP.overrides.json. --check fails on a missing
 * tenant column or an unreferenced table, and reports how many tables still have no human owner.
 * Usage: node scripts/data/generate-ownership.cjs [--check]
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const apiSrc = path.join(root, 'apps', 'api', 'src');
const schemaFile = path.join(apiSrc, 'db', 'schema.ts');
const outFile = path.join(root, 'docs', 'DATA-OWNERSHIP.json');
const overridesFile = path.join(root, 'docs', 'DATA-OWNERSHIP.overrides.json');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.ts')) out.push(p);
  }
  return out;
}

function tables(schemaText) {
  const found = [];
  const re = /export const (\w+) = pgTable\(\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(schemaText))) found.push({ symbol: m[1], name: m[2] });
  return found;
}

function build() {
  const schemaText = fs.readFileSync(schemaFile, 'utf8');
  const list = tables(schemaText);
  const files = walk(apiSrc).filter((f) => !f.endsWith(path.join('db', 'schema.ts')));
  const sources = files.map((f) => ({ module: path.relative(apiSrc, f).split(path.sep)[0], text: fs.readFileSync(f, 'utf8') }));
  const overrides = fs.existsSync(overridesFile) ? JSON.parse(fs.readFileSync(overridesFile, 'utf8')) : {};
  const result = {};
  for (const t of list) {
    const counts = new Map();
    const ref = new RegExp(`\\b${t.symbol}\\b`);
    for (const s of sources) {
      if (ref.test(s.text)) counts.set(s.module, (counts.get(s.module) ?? 0) + 1);
    }
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    // Same block boundaries as test/tenant-schema.test.cjs: from this table's declaration to the next one.
    const start = schemaText.indexOf(`export const ${t.symbol} = pgTable(`);
    const next = schemaText.indexOf('export const ', start + 1);
    const block = schemaText.slice(start, next === -1 ? schemaText.length : next);
    result[t.name] = {
      symbol: t.symbol,
      owner: overrides[t.name]?.owner ?? null,
      referencedBy: ranked.map(([module, files]) => ({ module, files })),
      tenantColumn: /tenantId: text\('tenant_id'\)/.test(block),
    };
  }
  return result;
}

if (require.main === module) {
  const data = build();
  if (process.argv.includes('--check')) {
    const orphans = Object.entries(data).filter(([, v]) => v.referencedBy.length === 0).map(([k]) => k);
    const noTenant = Object.entries(data).filter(([, v]) => !v.tenantColumn).map(([k]) => k);
    const noOwner = Object.entries(data).filter(([, v]) => v.owner === null).map(([k]) => k);
    console.log(`tables: ${Object.keys(data).length}, without tenant column: ${noTenant.length}, never referenced: ${orphans.length}, no human owner yet: ${noOwner.length}`);
    if (noTenant.length) console.log('without tenant column: ' + noTenant.join(', '));
    if (orphans.length) console.log('never referenced: ' + orphans.join(', '));
    process.exit(noTenant.length || orphans.length ? 1 : 0);
  }
  fs.writeFileSync(outFile, JSON.stringify({ generatedFrom: 'apps/api/src/db/schema.ts', tables: data }, null, 2) + '\n');
  console.log(`wrote ${path.relative(root, outFile)} for ${Object.keys(data).length} tables`);
}

module.exports = { tables, build, outFile };
