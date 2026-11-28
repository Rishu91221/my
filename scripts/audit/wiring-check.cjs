#!/usr/bin/env node
/**
 * Static wiring check for the API and the web app. Reads source only; nothing is run.
 *  1. Module reachability: every module and controller must be reachable from AppModule.
 *  2. Duplicate routes: two handlers for the same method and path shadow each other.
 *  3. Frontend calls: every adminApi/portalApi path the web app uses must match a backend route with the same method.
 * A dynamic path built from variables is reported as "unresolved", so a person can check it.
 * Exit code 1 if reachability or duplicates fail, or if any frontend call matches no route.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const API = path.join(root, 'apps', 'api', 'src');
const WEB = path.join(root, 'apps', 'web', 'src');

function walk(dir, exts, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== '.next') walk(p, exts, out); }
    else if (exts.some((x) => p.endsWith(x))) out.push(p);
  }
  return out;
}

/** Module graph: class name -> { imports, controllers }. */
function moduleGraph() {
  const modules = {};
  const controllerFile = {};
  for (const f of walk(API, ['.ts'])) {
    const t = fs.readFileSync(f, 'utf8');
    for (const m of t.matchAll(/export class (\w+Controller)\b/g)) controllerFile[m[1]] = path.relative(API, f);
    for (const m of t.matchAll(/export class (\w+Module)\b/g)) {
      const dm = t.indexOf('@Module(');
      const decl = dm >= 0 ? t.slice(dm) : '';
      modules[m[1]] = { file: path.relative(API, f), imports: listOf(decl, 'imports'), controllers: listOf(decl, 'controllers') };
    }
  }
  return { modules, controllerFile };
}
function listOf(decl, key) {
  const i = decl.indexOf(`${key}:`);
  if (i < 0) return [];
  const s = decl.indexOf('[', i);
  let d = 0, e = s;
  for (; e < decl.length; e++) { if (decl[e] === '[') d++; else if (decl[e] === ']') { d--; if (d === 0) break; } }
  return [...decl.slice(s, e).matchAll(/\b(\w+)\b/g)].map((x) => x[1]);
}

/** Backend routes as "METHOD /v1/path" with :param placeholders. Each method uses its own controller prefix. */
function backendRoutes() {
  const routes = new Map();
  for (const f of walk(API, ['.controller.ts'])) {
    const t = fs.readFileSync(f, 'utf8');
    const parts = [...t.matchAll(/@Controller\(\s*'?([^')]*)'?\s*\)/g)];
    parts.forEach((m, i) => {
      const seg = t.slice(m.index, i + 1 < parts.length ? parts[i + 1].index : t.length);
      const prefix = m[1].replace(/^\/+|\/+$/g, '');
      for (const r of seg.matchAll(/@(Get|Post|Put|Patch|Delete)\(\s*(?:'([^']*)')?\s*\)/g)) {
        const sub = (r[2] ?? '').replace(/^\/+|\/+$/g, '');
        const full = '/' + ['v1', prefix, sub].filter(Boolean).join('/');
        const key = `${r[1].toUpperCase()} ${full.replace(/:\w+/g, ':p')}`;
        if (!routes.has(key)) routes.set(key, []);
        routes.get(key).push(`${path.basename(f)} ${prefix}`);
      }
    });
  }
  return routes;
}

function routeRegex(p) {
  return new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:p/g, '[^/]+') + '$');
}

const failures = [];

// 1. Reachability
const { modules, controllerFile } = moduleGraph();
const reachable = new Set();
const stack = ['AppModule'];
while (stack.length) {
  const k = stack.pop();
  if (reachable.has(k) || !modules[k]) continue;
  reachable.add(k);
  for (const i of modules[k].imports) if (modules[i] && !reachable.has(i)) stack.push(i);
}
const mounted = new Set();
for (const k of reachable) for (const c of modules[k].controllers) mounted.add(c);
for (const c of Object.keys(controllerFile)) if (!mounted.has(c)) failures.push(`unmounted controller: ${c} (${controllerFile[c]})`);
for (const k of Object.keys(modules)) if (!reachable.has(k)) failures.push(`unreachable module: ${k} (${modules[k].file})`);

// 2. Duplicate routes
const routes = backendRoutes();
for (const [k, v] of routes) if (v.length > 1) failures.push(`duplicate route ${k}: ${v.join(' | ')}`);

// 3. Frontend calls
const routeKeys = [...routes.keys()];
const unresolved = [];
let checked = 0, unmatched = 0;
for (const f of walk(WEB, ['.ts', '.tsx'])) {
  const t = fs.readFileSync(f, 'utf8');
  // Helper calls (adminApi, portalApi) and raw fetch calls to the /api/v1 proxy are both checked.
  const calls = [
    ...t.matchAll(/(adminApi|portalApi)(?:<[^>]*>)?\(\s*(`[^`]*`|'[^']*'|"[^"]*")(?:\s*,\s*\{([^}]*)\})?/g),
    ...[...t.matchAll(/fetch\(\s*(`\/api\/v1[^`]*`|'\/api\/v1[^']*'|"\/api\/v1[^"]*")(?:\s*,\s*\{([\s\S]{0,400}?)\})?/g)].map((m) => [m[0], 'fetch', m[1], m[2]]),
  ];
  for (const m of calls) {
    // One normalisation for both kinds: strip the quotes, and for raw fetch calls strip the /api/v1 proxy prefix.
    const raw = m[1] === 'fetch' ? m[2].slice(1, -1).replace(/^\/api\/v1/, '') : m[2].slice(1, -1);
    if (!raw.startsWith('/')) continue;
    checked++;
    const method = ((m[3] || '').match(/method:\s*'(\w+)'/) || [, 'GET'])[1].toUpperCase();
    // A placeholder right after a "/" is a path segment (checked by hand). One after a plain word is a
    // suffix such as a query string, so the path ends there.
    const cut = raw.indexOf('${');
    const shape = cut > 0 && raw[cut - 1] !== '/' ? raw.slice(0, cut) : raw;
    const dynamicSegment = shape.includes('${');
    const url = '/v1' + shape.replace(/\?.*$/, '').replace(/\$\{[^}]*\}/g, ':p').replace(/\/+$/, '');
    const hit = routeKeys.some((k) => { const sp = k.indexOf(' '); return k.slice(0, sp) === method && routeRegex(k.slice(sp + 1)).test(url); });
    if (hit) continue;
    if (dynamicSegment) unresolved.push(`${method} ${raw} (${path.relative(root, f)})`);
    else { unmatched++; failures.push(`frontend call matches no route: ${method} ${raw} (${path.relative(root, f)})`); }
  }
}

console.log(`modules reachable: ${reachable.size}/${Object.keys(modules).length}`);
console.log(`controllers mounted: ${[...mounted].filter((c) => controllerFile[c]).length}/${Object.keys(controllerFile).length}`);
console.log(`backend route keys: ${routes.size}, duplicates: ${[...routes.values()].filter((v) => v.length > 1).length}`);
console.log(`frontend API calls: ${checked}, unmatched: ${unmatched}, unresolved dynamic (check by hand): ${unresolved.length}`);
for (const u of unresolved) console.log(`  unresolved: ${u}`);
if (failures.length) { console.log('\nFAILURES:'); for (const f of failures) console.log('  ' + f); process.exit(1); }
console.log('\nwiring check passed.');
