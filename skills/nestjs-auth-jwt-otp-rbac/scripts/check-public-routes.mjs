#!/usr/bin/env node
// Flag routes that were made public in the current change.
//
// When an app protects every route with a global guard (APP_GUARD), the easy way to get a
// failing e2e test green is to add @Public() to the new route. It compiles, the test passes,
// and the diff looks small. This script looks only at lines added in the change and reports:
//   ERROR  a skip-auth decorator added in the same file as a new route, with no reason comment
//   ERROR  a skip-auth decorator added to a whole controller class, with no reason comment
//   WARN   a skip-auth decorator added anywhere else, with no reason comment
// A reviewed decorator is accepted when the same line or the line above has a comment that
// starts with "public:" and gives the reason, for example:
//   // public: the product catalog is open to guests
//   @Public()
//
// Usage: node check-public-routes.mjs [--base <git-ref>] [--decorators Public,SkipAuth] [--log <file.jsonl>] [dir]
//   --base        compare against this ref (default: HEAD, so uncommitted changes are checked)
//                 in CI use the target branch, for example --base origin/main
//   --decorators  comma list of skip-auth decorator names (default: Public,SkipAuth,AllowAnonymous,IsPublic)
//   --log         append one JSON line per run (time, commit, findings) to this file, so you can see
//                 how often the rule fires over time (review.sh passes .review-stats/public-routes.jsonl)
// New files that git does not track yet are checked as fully added.
// Exit code 1 when there is at least one ERROR.

import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i === -1 ? fallback : args[i + 1];
};
const positional = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const cwd = resolve(positional[0] ?? '.');
const base = opt('--base', 'HEAD');
const logFile = opt('--log');
const decorators = opt('--decorators', 'Public,SkipAuth,AllowAnonymous,IsPublic').split(',').map((d) => d.trim()).filter(Boolean);

const git = (gitArgs) => execFileSync('git', gitArgs, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

let root;
try {
  root = git(['rev-parse', '--show-toplevel']).trim();
} catch {
  console.error(`Not a git repository: ${cwd}`);
  process.exit(2);
}

const SKIP_AUTH = new RegExp(`@(${decorators.join('|')})\\s*\\(`);
const ROUTE = /@(Get|Post|Put|Patch|Delete|All|Options|Head|SubscribeMessage)\s*\(/;
const REASON = /\/\/\s*public:\s*\S|\/\*\s*public:\s*\S/i;

/** Map of file -> { added: Map<lineNo, text>, lines: string[] } for .ts files changed since base. */
function changedFiles() {
  const files = new Map();
  const diff = git(['diff', '-U0', '--no-color', '--diff-filter=AM', base, '--', '*.ts']);
  let current;
  let lineNo = 0;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) {
      const path = line.slice(4).replace(/^b\//, '');
      current = path === '/dev/null' ? undefined : path;
      if (current && !files.has(current)) files.set(current, new Map());
      continue;
    }
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      lineNo = Number(hunk[1]);
      continue;
    }
    if (!current) continue;
    if (line.startsWith('+') && !line.startsWith('+++')) {
      files.get(current).set(lineNo, line.slice(1));
      lineNo++;
    }
  }
  const untracked = git(['ls-files', '--others', '--exclude-standard', '--', '*.ts']).split('\n').filter(Boolean);
  for (const path of untracked) {
    const text = readFileSync(join(root, path), 'utf8').split('\n');
    files.set(path, new Map(text.map((t, i) => [i + 1, t])));
  }
  return files;
}

const findings = [];
for (const [path, added] of changedFiles()) {
  if (/\.(spec|e2e-spec|test)\.ts$/.test(path) || path.startsWith('test/') || path.includes('/test/')) continue;
  let full;
  try {
    full = readFileSync(join(root, path), 'utf8').split('\n');
  } catch {
    continue;
  }
  const newRoutes = [...added.values()].filter((t) => ROUTE.test(t)).length;
  for (const [lineNo, text] of added) {
    if (!SKIP_AUTH.test(text) || /^\s*(\/\/|\*)/.test(text)) continue;
    if (/^\s*(export\s+)?(const|function)\s/.test(text)) continue; // the decorator's own definition
    const above = full[lineNo - 2] ?? '';
    if (REASON.test(text) || REASON.test(above)) continue;
    const next = full.slice(lineNo).find((t) => t.trim() !== '' && !/^\s*@/.test(t)) ?? '';
    const onClass = /^\s*(export\s+)?(default\s+)?(abstract\s+)?class\s/.test(next) || full.slice(lineNo, lineNo + 3).some((t) => /@Controller\s*\(/.test(t));
    const level = newRoutes > 0 || onClass ? 'ERROR' : 'WARN';
    const why = onClass
      ? 'skip-auth decorator added to a whole controller (every route in it becomes public)'
      : newRoutes > 0
        ? 'skip-auth decorator added in the same change as a new route'
        : 'skip-auth decorator added to existing code';
    findings.push({ level, where: `${path}:${lineNo}`, why });
  }
}

for (const f of findings) {
  console.log(
    `${f.level === 'ERROR' ? 'ERROR' : 'WARN '} ${f.where}: ${f.why}. If the route must be public, add "// public: <reason>" above it. Otherwise remove it and send a token in the test.`,
  );
}
const errors = findings.filter((f) => f.level === 'ERROR').length;
console.log(`\nChecked changes since ${base}: ${errors} error(s), ${findings.length - errors} warning(s).`);

if (logFile) {
  let commit = '';
  let branch = '';
  try {
    commit = git(['rev-parse', '--short', 'HEAD']).trim();
    branch = git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  } catch {
    // a repo with no commits yet
  }
  const entry = { time: new Date().toISOString(), check: 'public-routes', base, branch, commit, errors, warnings: findings.length - errors, findings };
  const target = resolve(cwd, logFile);
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(entry)}\n`);
}
process.exit(errors > 0 ? 1 : 0);
