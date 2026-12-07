#!/usr/bin/env node
// Summarize the results that review.sh logs in .review-stats/, to see which rules hold up.
//
// Usage: node review-stats.mjs [statsDir=.review-stats] [--since 2026-12-01] [--json]
// Prints, per check: runs, failures and failure rate; and for the public-routes check, how many
// runs found a route made public without a reason, with the most recent findings.
// A rule that keeps failing in review means the skill text is not working: see rule-feedback-loop.

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (f) => args.indexOf(f);
const sinceIdx = flag('--since');
const since = sinceIdx === -1 ? '' : args[sinceIdx + 1];
const asJson = flag('--json') !== -1;
const dir = resolve(args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--since') ?? '.review-stats');

const read = (name) => {
  const file = join(dir, name);
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .flatMap((l) => {
      try {
        return [JSON.parse(l)];
      } catch {
        return [];
      }
    })
    .filter((e) => !since || e.time >= since);
};

const review = read('review.jsonl');
const publicRuns = read('public-routes.jsonl');

const checks = {};
for (const e of review) {
  const c = (checks[e.check] ??= { runs: 0, failed: 0 });
  c.runs++;
  if (!e.ok) c.failed++;
}

const publicSummary = {
  runs: publicRuns.length,
  runsWithErrors: publicRuns.filter((r) => r.errors > 0).length,
  runsWithWarnings: publicRuns.filter((r) => r.warnings > 0).length,
  findings: publicRuns.reduce((n, r) => n + r.findings.length, 0),
  recent: publicRuns
    .filter((r) => r.findings.length > 0)
    .slice(-5)
    .flatMap((r) => r.findings.map((f) => ({ time: r.time, commit: r.commit, ...f }))),
};

if (asJson) {
  console.log(JSON.stringify({ dir, since: since || null, checks, publicRoutes: publicSummary }, null, 2));
  process.exit(0);
}

if (review.length === 0 && publicRuns.length === 0) {
  console.log(`No review stats in ${dir} yet. Run review.sh first.`);
  process.exit(0);
}

console.log(`Review stats from ${dir}${since ? ` since ${since}` : ''}\n`);
console.log('Check                Runs  Failed  Rate');
for (const [name, c] of Object.entries(checks).sort((a, b) => b[1].failed - a[1].failed)) {
  const rate = c.runs ? Math.round((100 * c.failed) / c.runs) : 0;
  console.log(`${name.padEnd(20)} ${String(c.runs).padStart(4)}  ${String(c.failed).padStart(6)}  ${String(rate).padStart(3)}%`);
}
console.log(
  `\nPublic routes: ${publicSummary.runsWithErrors} of ${publicSummary.runs} runs had an error, ` +
    `${publicSummary.runsWithWarnings} had a warning (${publicSummary.findings} findings in total).`,
);
for (const f of publicSummary.recent) {
  console.log(`  ${f.time.slice(0, 10)} ${f.commit || '-'} ${f.level} ${f.where}: ${f.why}`);
}
