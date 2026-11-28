/**
 * Runs every apps/api/scripts/unit-*.cjs file in natural name order (unit-phase2 before unit-phase10),
 * prints each result and exits 1 if any file fails. This is the single command for the CI pure-rule step.
 *
 * Run from apps/api:  node scripts/check-all.cjs
 * NODE_PATH is set to ./node_modules when it exists, and any NODE_PATH already in the environment is kept.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const scriptsDir = __dirname;
const apiDir = path.resolve(scriptsDir, '..');
const modulePaths = [];
const repoModules = path.join(apiDir, 'node_modules');
if (fs.existsSync(repoModules)) modulePaths.push(repoModules);
if (process.env.NODE_PATH) modulePaths.push(process.env.NODE_PATH);
const nodePath = modulePaths.join(path.delimiter);

const files = fs
  .readdirSync(scriptsDir)
  .filter((f) => /^unit-.*\.cjs$/.test(f))
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

if (files.length === 0) {
  console.error('No unit-*.cjs files found in scripts/');
  process.exit(1);
}

const failed = [];
for (const file of files) {
  const started = Date.now();
  const run = spawnSync(process.execPath, [path.join(scriptsDir, file)], {
    cwd: apiDir,
    env: { ...process.env, NODE_PATH: nodePath },
    encoding: 'utf8',
  });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const ok = run.status === 0 && !run.error;
  const output = `${run.stdout || ''}${run.stderr || ''}`.trimEnd();
  const lastLine = output.split('\n').filter(Boolean).pop() || '(no output)';

  if (ok) {
    console.log(`PASS  ${file}  ${seconds}s  ${lastLine}`);
  } else {
    failed.push(file);
    console.log(`FAIL  ${file}  ${seconds}s  exit ${run.status ?? 'none'}${run.error ? `  ${run.error.message}` : ''}`);
    const tail = output.split('\n').slice(-20).join('\n');
    if (tail) console.log(tail.replace(/^/gm, '      '));
  }
}

console.log(`\n${files.length - failed.length}/${files.length} unit files passed`);
if (failed.length) {
  console.log(`Failed: ${failed.join(', ')}`);
  process.exitCode = 1;
}
