#!/usr/bin/env node
// List services, guards, processors, gateways, interceptors and pipes that have
// no unit test next to them (<name>.spec.ts) and are not named in any e2e test.
// Usage: node find-untested.mjs [srcDir=src] [e2eDir=test] [--strict]
// With --strict, exit code 1 when something is untested.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const [srcDir = 'src', e2eDir = 'test'] = args.filter((a) => !a.startsWith('--'));

const TESTABLE = /\.(service|guard|processor|gateway|interceptor|pipe|filter)\.ts$/;

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const full = join(dir, n);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const e2eText = walk(e2eDir)
  .filter((f) => f.endsWith('.ts'))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');

const missing = [];
for (const file of walk(srcDir).filter((f) => TESTABLE.test(f))) {
  const spec = file.replace(/\.ts$/, '.spec.ts');
  if (existsSync(spec)) continue;
  const cls = readFileSync(file, 'utf8').match(/export class (\w+)/)?.[1];
  const route = basename(file).split('.')[0];
  const routeCall = new RegExp(`\\.(get|post|put|patch|delete)\\(\\s*[\`'"]/${route}\\b`);
  const coveredByE2e = (cls && e2eText.includes(cls)) || routeCall.test(e2eText);
  missing.push({ file: relative(process.cwd(), file), e2e: Boolean(coveredByE2e) });
}

for (const m of missing) {
  console.log(`${m.e2e ? 'E2E-ONLY' : 'NO-TEST '} ${m.file}`);
}
const none = missing.filter((m) => !m.e2e).length;
console.log(`\n${missing.length} file(s) without a unit spec, ${none} with no test at all.`);
process.exit(strict && none > 0 ? 1 : 0);
