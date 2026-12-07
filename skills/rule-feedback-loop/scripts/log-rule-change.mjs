#!/usr/bin/env node
// Append one line to the rule change log (a Markdown table). Creates the file if needed.
//
// Usage:
//   node log-rule-change.mjs --what "<what changed>" --why "<why>" \
//     --touched "<docs and skills touched>" --redo "<code or tasks to redo, or none>" \
//     [--file docs/rule-changes.md] [--date 2026-12-07]
// Exit code 2 when a required field is missing.

import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i === -1 ? fallback : args[i + 1];
};

const fields = {
  what: opt('--what'),
  why: opt('--why'),
  touched: opt('--touched'),
  redo: opt('--redo'),
};
const missing = Object.entries(fields).filter(([, v]) => !v || !v.trim()).map(([k]) => `--${k}`);
if (missing.length > 0) {
  console.error(`Missing: ${missing.join(', ')}`);
  process.exit(2);
}

const file = resolve(opt('--file', 'docs/rule-changes.md'));
const date = opt('--date', new Date().toISOString().slice(0, 10));
const cell = (s) => s.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim();

const HEADER = `# Rule change log

One line per rule change. Update the rules top-down first (spec, then skill, then check
script), then add a line here, then redo only the work in the last column.

| Date | What changed and why | Docs touched | Redo |
|---|---|---|---|
`;

if (!existsSync(file)) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, HEADER);
}
const line = `| ${date} | ${cell(fields.what)}. Why: ${cell(fields.why)} | ${cell(fields.touched)} | ${cell(fields.redo)} |\n`;
appendFileSync(file, line);
console.log(`Logged in ${file}:\n${line}`);
