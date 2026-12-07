import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../review-stats.mjs', import.meta.url));
const stats = (dir, ...extra) => spawnSync(process.execPath, [script, dir, ...extra], { encoding: 'utf8' });

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'review-stats-'));
  const review = [
    { time: '2026-12-01T10:00:00Z', check: 'lint', ok: false },
    { time: '2026-12-02T10:00:00Z', check: 'lint', ok: true },
    { time: '2026-12-02T10:00:00Z', check: 'public routes', ok: false },
  ];
  const finding = { level: 'ERROR', where: 'src/a.controller.ts:12', why: 'skip-auth decorator added in the same change as a new route' };
  const pub = [
    { time: '2026-12-01T10:00:00Z', check: 'public-routes', commit: 'abc', errors: 0, warnings: 0, findings: [] },
    { time: '2026-12-02T10:00:00Z', check: 'public-routes', commit: 'def', errors: 1, warnings: 0, findings: [finding] },
  ];
  writeFileSync(join(dir, 'review.jsonl'), review.map((e) => JSON.stringify(e)).join('\n') + '\nnot json\n');
  writeFileSync(join(dir, 'public-routes.jsonl'), pub.map((e) => JSON.stringify(e)).join('\n') + '\n');
  return dir;
}

test('counts runs and failures per check', () => {
  const res = JSON.parse(stats(fixture(), '--json').stdout);
  assert.deepEqual(res.checks.lint, { runs: 2, failed: 1 });
  assert.equal(res.publicRoutes.runs, 2);
  assert.equal(res.publicRoutes.runsWithErrors, 1);
  assert.equal(res.publicRoutes.recent[0].where, 'src/a.controller.ts:12');
});

test('--since filters old runs', () => {
  const res = JSON.parse(stats(fixture(), '--since', '2026-12-02', '--json').stdout);
  assert.deepEqual(res.checks.lint, { runs: 1, failed: 0 });
  assert.equal(res.publicRoutes.runs, 1);
});

test('prints a table', () => {
  const out = stats(fixture()).stdout;
  assert.match(out, /Public routes: 1 of 2 runs had an error/);
  assert.match(out, /lint\s+2\s+1\s+50%/);
});

test('says so when there are no stats', () => {
  const dir = mkdtempSync(join(tmpdir(), 'review-stats-'));
  assert.match(stats(dir).stdout, /No review stats/);
});
