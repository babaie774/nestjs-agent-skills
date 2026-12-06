#!/usr/bin/env node
// Scan TypeORM migration files for changes that can break a running app or lose data.
// Usage: node check-migration.mjs <file-or-folder> [...more]
// Exit code 1 if any ERROR is found. Mark a reviewed line with a "safe:" comment
// on the same line or the line above (for example: // safe: column unused since v1.4).

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const RULES = [
  { level: 'ERROR', re: /\bDROP\s+TABLE\b/i, msg: 'DROP TABLE loses data. Ship code that stops using the table first, then drop it in a later release.' },
  { level: 'ERROR', re: /\bDROP\s+COLUMN\b/i, msg: 'DROP COLUMN loses data and breaks old app versions that still read it. Use expand/contract.' },
  { level: 'ERROR', re: /\bRENAME\s+COLUMN\b|\bRENAME\s+TO\b/i, msg: 'RENAME breaks the running app version. Add new column, backfill, switch code, drop old later.' },
  { level: 'ERROR', re: /\bALTER\s+COLUMN\s+"?\w+"?\s+(SET\s+DATA\s+)?TYPE\b/i, msg: 'Changing a column type rewrites the table and takes a long lock. Use a new column + backfill.' },
  { level: 'ERROR', re: /\bTRUNCATE\b/i, msg: 'TRUNCATE in a migration deletes data.' },
  { level: 'WARN', re: /\bSET\s+NOT\s+NULL\b/i, msg: 'SET NOT NULL scans the table under lock. Backfill first; on big tables add a CHECK (...) NOT VALID, VALIDATE it, then set NOT NULL.' },
  { level: 'WARN', re: /\bADD\s+(CONSTRAINT\s+"?\w+"?\s+)?FOREIGN\s+KEY\b(?![\s\S]*NOT\s+VALID)/i, msg: 'Adding a FK to an existing table locks both tables. Add it NOT VALID, then VALIDATE CONSTRAINT in a second step.', existingOnly: true },
  { level: 'WARN', re: /\bCREATE\s+(UNIQUE\s+)?INDEX\b(?!\s+CONCURRENTLY)/i, msg: 'CREATE INDEX on an existing table blocks writes. Use CREATE INDEX CONCURRENTLY with transaction = false.', existingOnly: true },
  { level: 'WARN', re: /\bADD\s+COLUMN\b[^;`]*\bNOT\s+NULL\b(?![^;`]*\bDEFAULT\b)/i, msg: 'ADD COLUMN NOT NULL without DEFAULT fails on tables with rows.', existingOnly: true },
];

function collect(path) {
  const st = statSync(path);
  if (st.isFile()) return [path];
  return readdirSync(path)
    .filter((f) => /\.(ts|js)$/.test(f) && !f.endsWith('.d.ts'))
    .map((f) => join(path, f));
}

function tablesCreatedIn(src) {
  const set = new Set();
  for (const m of src.matchAll(/CREATE\s+TABLE\s+"?(\w+)"?/gi)) set.add(m[1].toLowerCase());
  return set;
}

function tableOf(line) {
  const m = line.match(/(?:ALTER\s+TABLE|ON)\s+(?:"?\w+"?\.)?"?(\w+)"?/i);
  return m ? m[1].toLowerCase() : undefined;
}

function upSection(src) {
  const start = src.search(/\bup\s*\(/);
  const end = src.search(/\bdown\s*\(/);
  if (start === -1) return { text: src, offset: 0 };
  return { text: src.slice(start, end === -1 ? undefined : end), offset: start };
}

const files = process.argv.slice(2).flatMap(collect);
if (files.length === 0) {
  console.error('Usage: node check-migration.mjs <file-or-folder> [...]');
  process.exit(2);
}

let errors = 0;
let warnings = 0;
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  if (!/\bdown\s*\(/.test(src)) {
    console.log(`ERROR ${file}: no down() method. Every migration must be reversible.`);
    errors++;
  }
  const created = tablesCreatedIn(src);
  const { text, offset } = upSection(src);
  const lines = text.split('\n');
  const firstLine = src.slice(0, offset).split('\n').length;
  lines.forEach((line, i) => {
    const prev = lines[i - 1] ?? '';
    if (/safe:/i.test(line) || /safe:/i.test(prev)) return;
    for (const rule of RULES) {
      if (!rule.re.test(line)) continue;
      const table = tableOf(line);
      if (rule.existingOnly && table && created.has(table)) continue;
      console.log(`${rule.level} ${file}:${firstLine + i}: ${rule.msg}`);
      if (rule.level === 'ERROR') errors++;
      else warnings++;
    }
  });
}

console.log(`\nChecked ${files.length} file(s): ${errors} error(s), ${warnings} warning(s).`);
process.exit(errors > 0 ? 1 : 0);
