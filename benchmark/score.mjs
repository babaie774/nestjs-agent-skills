#!/usr/bin/env node
// Score one benchmark run. Prints JSON to stdout.
// Everything here is measured by running commands in the work folder; nothing is estimated.

import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const work = resolve(args.work);
const task = args.task;

function run(cmd, cmdArgs, opts = {}) {
  const r = spawnSync(cmd, cmdArgs, { cwd: work, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 15 * 60 * 1000, ...opts });
  return { code: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

function jestJson(extraArgs) {
  const out = join(work, `.jest-${Date.now()}.json`);
  run('npx', ['jest', ...extraArgs, '--json', `--outputFile=${out}`, '--forceExit']);
  if (!existsSync(out)) return { passed: 0, failed: 0, total: 0, suitesFailed: 1 };
  const j = JSON.parse(readFileSync(out, 'utf8'));
  rmSync(out);
  return { passed: j.numPassedTests, failed: j.numFailedTests, total: j.numTotalTests, suitesFailed: j.numFailedTestSuites };
}

function countLines(text, prefix) {
  return text.split('\n').filter((l) => l.startsWith(prefix)).length;
}

const result = { task, mode: args.mode, run: Number(args.run), agent: args.agent, agentExit: Number(args['agent-exit']), seconds: Number(args.seconds) };

// 1. Typecheck
const tc = run('npx', ['tsc', '--noEmit', '-p', 'tsconfig.json']);
result.typecheck = { ok: tc.code === 0, errors: countLines(tc.stdout, 'src/') + countLines(tc.stdout, 'test/') };

// 2. Lint
const lint = run('npx', ['eslint', 'src/**/*.ts', 'test/**/*.ts', '-f', 'json']);
let lintErrors = 0;
let lintWarnings = 0;
try {
  for (const f of JSON.parse(lint.stdout)) {
    lintErrors += f.errorCount;
    lintWarnings += f.warningCount;
  }
} catch {
  lintErrors = -1;
}
result.lint = { errors: lintErrors, warnings: lintWarnings };

// 3. The agent's own tests (unit + e2e), before hidden checks are added
result.unit = jestJson([]);
result.e2e = jestJson(['--config', 'test/jest-e2e.json']);

// 4. Hidden acceptance tests for this task
const hiddenDir = join(work, 'test', 'hidden');
rmSync(hiddenDir, { recursive: true, force: true });
mkdirSync(hiddenDir, { recursive: true });
copyFileSync(join(root, 'benchmark/checks/helpers.ts'), join(hiddenDir, 'helpers.ts'));
for (const f of readdirSync(join(root, 'benchmark/checks')).filter((name) => name.startsWith(`${task}-`))) {
  copyFileSync(join(root, 'benchmark/checks', f), join(hiddenDir, f));
}
result.hidden = jestJson(['--config', 'test/jest-e2e.json', 'test/hidden']);
rmSync(hiddenDir, { recursive: true, force: true });

// 5. Review issues found by the skill checkers (same scripts for both modes)
const skills = join(root, 'skills');
const boundaries = run('node', [join(skills, 'nestjs-module-scaffolding/scripts/check-boundaries.mjs'), 'src/modules']);
const migrations = existsSync(join(work, 'src/migrations'))
  ? run('node', [join(skills, 'typeorm-migrations/scripts/check-migration.mjs'), 'src/migrations'])
  : { stdout: '' };
const logging = run('node', [join(skills, 'logging-observability/scripts/check-logging.mjs'), 'src']);
const untested = run('node', [join(skills, 'nestjs-testing/scripts/find-untested.mjs'), 'src', 'test']);
result.review = {
  boundaryErrors: countLines(boundaries.stdout, 'ERROR'),
  migrationErrors: countLines(migrations.stdout, 'ERROR'),
  migrationWarnings: countLines(migrations.stdout, 'WARN'),
  loggingErrors: countLines(logging.stdout, 'ERROR'),
  loggingWarnings: countLines(logging.stdout, 'WARN'),
  untestedFiles: countLines(untested.stdout, 'NO-TEST'),
};
result.review.issues =
  result.review.boundaryErrors + result.review.migrationErrors + result.review.loggingErrors + result.review.untestedFiles;

// 6. Entities and migrations agree (fresh DB, run migrations, check for a remaining diff)
const env = { ...process.env, DATABASE_URL: process.env.BENCH_DATABASE_URL ?? 'postgres://shop:shop@localhost:5432/shop_test' };
const build = run('npm', ['run', '-s', 'build'], { env });
if (build.code === 0) {
  run('npx', ['typeorm', 'schema:drop', '-d', 'dist/infra/database/data-source.js'], { env });
  const mig = run('npx', ['typeorm', 'migration:run', '-d', 'dist/infra/database/data-source.js'], { env });
  const check = run('npx', ['typeorm', 'migration:generate', '-d', 'dist/infra/database/data-source.js', '--check', 'src/migrations/Drift'], { env });
  result.schema = { migrationsRun: mig.code === 0, inSync: mig.code === 0 && check.code === 0 };
} else {
  result.schema = { migrationsRun: false, inSync: false };
}

// 7. Size of the change
const stat = execFileSync('git', ['diff', '--shortstat', 'HEAD'], { cwd: work, encoding: 'utf8' }).trim();
const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: work, encoding: 'utf8' })
  .split('\n')
  .filter(Boolean).length;
result.diff = { shortstat: stat, newFiles: untracked };

// 8. Agent usage, when the CLI reports it (Claude Code JSON output)
try {
  const out = JSON.parse(readFileSync(args['agent-output'], 'utf8'));
  result.usage = {
    costUsd: out.total_cost_usd ?? null,
    turns: out.num_turns ?? null,
    durationMs: out.duration_ms ?? null,
    tokens: out.tokens ?? (out.usage ? (out.usage.input_tokens ?? 0) + (out.usage.output_tokens ?? 0) : null),
  };
} catch {
  result.usage = { costUsd: null, turns: null, durationMs: null, tokens: null };
}

process.stdout.write(JSON.stringify(result, null, 2) + '\n');
