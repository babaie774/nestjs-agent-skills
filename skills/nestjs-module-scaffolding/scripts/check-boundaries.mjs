#!/usr/bin/env node
// Check feature-module boundaries in a NestJS app.
// 1. A module may import from another module only through its public files:
//    *.module.ts, *.service.ts, *.entity.ts, *.types.ts, *.queue.ts, dto/*, decorators.ts
// 2. No circular imports between feature modules (based on @Module imports).
// Usage: node check-boundaries.mjs [modulesDir=src/modules]
// Exit code 1 on any violation.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const root = resolve(process.argv[2] ?? 'src/modules');
if (!existsSync(root)) {
  console.error(`Folder not found: ${root}`);
  process.exit(2);
}

const PUBLIC = [/\.module$/, /\.service$/, /\.entity$/, /\.types$/, /\.queue$/, /(^|\/)dto\//, /(^|\/)decorators$/];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.ts$/.test(name) && !/\.spec\.ts$/.test(name) ? [full] : [];
  });
}

const moduleOf = (file) => relative(root, file).split(sep)[0];
const files = walk(root);
const violations = [];
const graph = new Map();

for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const from = moduleOf(file);
  for (const m of src.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
    const target = resolve(dirname(file), m[1]);
    if (!target.startsWith(root + sep)) continue;
    const to = moduleOf(target);
    if (to === from) continue;
    const inner = relative(join(root, to), target).split(sep).join('/');
    if (!PUBLIC.some((re) => re.test(inner))) {
      violations.push(`${relative(process.cwd(), file)}: imports private file "${to}/${inner}". Export what you need from ${to}'s service, types or module.`);
    }
  }
  if (file.endsWith('.module.ts')) {
    const imports = src.match(/imports:\s*\[([\s\S]*?)\]\s*,?\s*(controllers|providers|exports|\})/);
    const deps = new Set();
    for (const m of src.matchAll(/import\s+\{([^}]+)\}\s+from\s+['"](\.[^'"]+\.module)['"]/g)) {
      const to = moduleOf(resolve(dirname(file), m[2]));
      const names = m[1].split(',').map((s) => s.trim());
      if (to !== from && imports && names.some((n) => imports[1].includes(n))) deps.add(to);
    }
    graph.set(from, new Set([...(graph.get(from) ?? []), ...deps]));
  }
}

const state = new Map();
function visit(node, path) {
  if (state.get(node) === 'done') return;
  if (state.get(node) === 'active') {
    const cycle = path.slice(path.indexOf(node)).concat(node);
    violations.push(`Circular module imports: ${cycle.join(' -> ')}. Move shared code to a lower-level module or use events.`);
    return;
  }
  state.set(node, 'active');
  for (const next of graph.get(node) ?? []) visit(next, [...path, node]);
  state.set(node, 'done');
}
for (const node of graph.keys()) visit(node, []);

for (const v of violations) console.log(`ERROR ${v}`);
console.log(`\nChecked ${files.length} file(s) in ${graph.size} module(s): ${violations.length} violation(s).`);
process.exit(violations.length > 0 ? 1 : 0);
