#!/usr/bin/env node
// Test Catalog check (both projects): every it('…') / test('…') in every test file must be listed in
// kindercore-frontend/src/pages/testCatalog.ts under its project + file with the exact same name,
// and nothing listed may be gone. The frontend's own unit test checks only frontend tests; this one
// covers the backend too. Exit 0 = in step, 1 = not (with the list).
//
// It needs both repos side by side: kindercore-frontend/ and kindercore-backend/ in one folder — the KinderCore Project
// folder locally, the GitHub Actions workspace in CI (the frontend's tests.yml checks the backend out beside it).
// It lives here, in the frontend repo, so CI can run it; .claude/scripts/check-test-catalog.cjs runs this same file.
//
// Usage: node .claude/scripts/check-test-catalog.cjs   (from the KinderCore Project folder)

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..'); // kindercore-frontend/.github/scripts → the folder holding both repos
const CATALOG = path.join(ROOT, 'kindercore-frontend', 'src', 'pages', 'testCatalog.ts');
const PROJECTS = { Frontend: 'kindercore-frontend', Backend: 'kindercore-backend' };

/** Test files under src/tests (any depth), as paths relative to the project. */
function testFiles(projectDir) {
  const out = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.test\.tsx?$/.test(e.name)) out.push(path.relative(projectDir, p).split(path.sep).join('/'));
    }
  };
  const base = path.join(projectDir, 'src', 'tests');
  if (fs.existsSync(base)) walk(base);
  return out;
}

/** it / test names in a source file (single, double or backtick quotes without ${}). */
function testNames(src) {
  const names = [];
  const re = /\b(?:it|test)(?:\.(?:only|skip|todo))?\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
  for (const m of src.matchAll(re)) names.push(m[2].replace(/\\(.)/g, '$1'));
  return names;
}

/** Catalogued "Project|file › name" keys, read from the catalog's source text. */
function catalogued() {
  const src = fs.readFileSync(CATALOG, 'utf8');
  const keys = new Set();
  // Each suite: project: '…', … file: '…', … cases: [ { name: '…' … }, … ]
  const suiteRe = /project:\s*'(Frontend|Backend)'[\s\S]*?file:\s*'([^']+)'[\s\S]*?cases:\s*\[([\s\S]*?)\n\s*\],/g;
  for (const m of src.matchAll(suiteRe)) {
    const [, project, file, cases] = m;
    for (const c of cases.matchAll(/name:\s*(['"])((?:\\.|(?!\1).)*)\1/g)) keys.add(`${project}|${file} › ${c[2].replace(/\\(.)/g, '$1')}`);
  }
  return keys;
}

const listed = catalogued();
const actual = new Set();
for (const [project, dir] of Object.entries(PROJECTS)) {
  const projectDir = path.join(ROOT, dir);
  for (const file of testFiles(projectDir)) {
    for (const name of testNames(fs.readFileSync(path.join(projectDir, file), 'utf8'))) actual.add(`${project}|${file} › ${name}`);
  }
}

// A name built from a constant (`… more than ${MAX}`) matches the catalog's spelled-out value.
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const patternOf = k => new RegExp('^' + k.split(/\$\{[^}]*\}/).map(escapeRe).join('.+') + '$');
const isListed = k => listed.has(k) || (k.includes('${') && [...listed].some(l => patternOf(k).test(l)));
const isActual = l => actual.has(l) || [...actual].some(k => k.includes('${') && patternOf(k).test(l));
const missing = [...actual].filter(k => !isListed(k)).sort();
const stale = [...listed].filter(l => !isActual(l)).sort();
console.log(`Test Catalog: ${actual.size} tests in code, ${listed.size} listed.`);
if (missing.length) console.log(`\nNot in the catalog (${missing.length}) — add to testCatalog.ts:\n  ` + missing.join('\n  '));
if (stale.length) console.log(`\nListed but gone (${stale.length}) — remove or rename in testCatalog.ts:\n  ` + stale.join('\n  '));
if (!missing.length && !stale.length) console.log('In step.');
process.exit(missing.length || stale.length ? 1 : 0);
