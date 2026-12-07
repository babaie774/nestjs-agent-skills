import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../log-rule-change.mjs', import.meta.url));
const run = (cwd, extra) => spawnSync(process.execPath, [script, ...extra], { cwd, encoding: 'utf8' });
const full = ['--what', 'Add rule A', '--why', 'reviewer found B', '--touched', 'skill X', '--redo', 'route /a'];

test('creates the log with a header and one line', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rcl-'));
  const res = run(dir, [...full, '--date', '2026-12-07']);
  assert.equal(res.status, 0, res.stderr);
  const text = readFileSync(join(dir, 'docs/rule-changes.md'), 'utf8');
  assert.match(text, /\| Date \| What changed and why \| Docs touched \| Redo \|/);
  assert.match(text, /\| 2026-12-07 \| Add rule A\. Why: reviewer found B \| skill X \| route \/a \|\n$/);
});

test('appends to an existing log', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rcl-'));
  run(dir, full);
  run(dir, full);
  const rows = readFileSync(join(dir, 'docs/rule-changes.md'), 'utf8').split('\n').filter((l) => l.includes('Add rule A'));
  assert.equal(rows.length, 2);
});

test('escapes pipes and newlines so the table stays valid', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rcl-'));
  run(dir, ['--what', 'a | b', '--why', 'line1\nline2', '--touched', 't', '--redo', 'none', '--file', 'log.md']);
  const text = readFileSync(join(dir, 'log.md'), 'utf8');
  assert.match(text, /a \\\| b\. Why: line1 line2/);
});

test('fails when a field is missing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rcl-'));
  const res = run(dir, ['--what', 'x']);
  assert.equal(res.status, 2);
  assert.match(res.stderr, /--why, --touched, --redo/);
});
