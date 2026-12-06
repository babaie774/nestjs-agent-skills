#!/usr/bin/env node
// Build a markdown results table from *.score.json files.
// Usage: node report.mjs <results-dir>

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const scores = readdirSync(dir)
  .filter((f) => f.endsWith('.score.json'))
  .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));

if (scores.length === 0) {
  console.log('No scores found.');
  process.exit(0);
}

const modes = [...new Set(scores.map((s) => s.mode))];
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : 'n/a');
const fmt = (n, digits = 1) => (Number.isFinite(n) ? n.toFixed(digits) : 'n/a');

const row = (label, fn) => `| ${label} | ${modes.map((m) => fn(scores.filter((s) => s.mode === m))).join(' | ')} |`;

const lines = [
  `Agent: ${scores[0].agent}. Runs: ${scores.length}. Tasks: ${[...new Set(scores.map((s) => s.task))].sort().join(', ')}.`,
  '',
  `| Metric | ${modes.join(' | ')} |`,
  `|---|${modes.map(() => '---').join('|')}|`,
  row('Hidden acceptance tests passed', (s) => pct(s.reduce((a, x) => a + x.hidden.passed, 0), s.reduce((a, x) => a + x.hidden.total, 0))),
  row('Tasks with all hidden tests passing', (s) => pct(s.filter((x) => x.hidden.total > 0 && x.hidden.failed === 0 && x.hidden.suitesFailed === 0).length, s.length)),
  row('Typecheck passes', (s) => pct(s.filter((x) => x.typecheck.ok).length, s.length)),
  row('Lint errors (avg per task)', (s) => fmt(avg(s.map((x) => Math.max(0, x.lint.errors))))),
  row("Agent's own tests all pass", (s) => pct(s.filter((x) => x.unit.failed === 0 && x.e2e.failed === 0 && x.unit.suitesFailed === 0 && x.e2e.suitesFailed === 0).length, s.length)),
  row('Review issues (avg per task)', (s) => fmt(avg(s.map((x) => x.review.issues)))),
  row('Migrations in sync with entities', (s) => pct(s.filter((x) => x.schema.inSync).length, s.length)),
  row('Agent time (avg minutes)', (s) => fmt(avg(s.map((x) => x.seconds / 60)))),
  row('Agent cost (avg USD)', (s) => {
    const c = s.map((x) => x.usage.costUsd).filter((v) => typeof v === 'number');
    return c.length ? `$${fmt(avg(c), 2)}` : 'n/a';
  }),
  '',
  '<details><summary>Per task</summary>',
  '',
  '| Task | Mode | Run | Hidden | Typecheck | Lint errors | Review issues | Schema in sync | Minutes |',
  '|---|---|---|---|---|---|---|---|---|',
  ...scores
    .sort((a, b) => a.task.localeCompare(b.task) || a.mode.localeCompare(b.mode) || a.run - b.run)
    .map(
      (s) =>
        `| ${s.task} | ${s.mode} | ${s.run} | ${s.hidden.passed}/${s.hidden.total} | ${s.typecheck.ok ? 'yes' : 'no'} | ${s.lint.errors} | ${s.review.issues} | ${s.schema.inSync ? 'yes' : 'no'} | ${fmt(s.seconds / 60)} |`,
    ),
  '',
  '</details>',
];
console.log(lines.join('\n'));
