#!/usr/bin/env node
// Scan Prisma migration SQL files for changes that can break a running app or lose data.
// Usage: node check-prisma-migration.mjs <prisma/migrations folder | migration.sql> [...more]
// A folder is searched for migration.sql files (one per migration folder).
// Exit code 1 if any ERROR is found. Mark a reviewed line with "-- safe: <reason>"
// on the same line or the line above (for example: -- safe: column unused since v1.4).

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const RULES = [
  { level: 'ERROR', re: /\bDROP\s+TABLE\b/i, msg: 'DROP TABLE loses data. Ship code that stops using the table first, then drop it in a later release.' },
  { level: 'ERROR', re: /\bDROP\s+COLUMN\b/i, msg: 'DROP COLUMN loses data and breaks old app versions that still read it. If you renamed a field, keep the column with @map("old_name") instead. Otherwise use expand/contract.' },
  { level: 'ERROR', re: /\bRENAME\s+COLUMN\b|\bRENAME\s+TO\b/i, msg: 'RENAME breaks the running app version. Add new column, backfill, switch code, drop old later (or use @map to keep the old name).' },
  { level: 'ERROR', re: /\bALTER\s+COLUMN\s+"?\w+"?\s+(SET\s+DATA\s+)?TYPE\b/i, msg: 'Changing a column type rewrites the table and takes a long lock. Use a new column + backfill.' },
  { level: 'ERROR', re: /\bTRUNCATE\b/i, msg: 'TRUNCATE in a migration deletes data.' },
  { level: 'WARN', re: /\bSET\s+NOT\s+NULL\b/i, msg: 'SET NOT NULL scans the table under lock. Backfill first; on big tables add a CHECK (...) NOT VALID, VALIDATE it, then set NOT NULL.' },
  { level: 'WARN', re: /\bADD\s+(CONSTRAINT\s+"?\w+"?\s+)?FOREIGN\s+KEY\b(?![\s\S]*NOT\s+VALID)/i, msg: 'Adding a FK to an existing table locks both tables. Add it NOT VALID, then VALIDATE CONSTRAINT in a second migration.', existingOnly: true },
  { level: 'WARN', re: /\bCREATE\s+(UNIQUE\s+)?INDEX\b(?!\s+CONCURRENTLY)/i, msg: 'CREATE INDEX on an existing table blocks writes. Use CREATE INDEX CONCURRENTLY, alone in its own migration.', existingOnly: true },
  { level: 'WARN', re: /\bADD\s+COLUMN\b(?![^;,]*\bDEFAULT\b)[^;,]*\bNOT\s+NULL\b/i, msg: 'ADD COLUMN NOT NULL without DEFAULT fails on tables with rows. Add a @default(...) or make it optional first.', existingOnly: true },
  { level: 'WARN', re: /\bDROP\s+TYPE\b/i, msg: 'DROP TYPE: Prisma recreates an enum when a value is removed. Make sure no row and no running app version still uses the removed value.' },
];

function collect(path) {
  const st = statSync(path);
  if (st.isFile()) return [path];
  const out = [];
  for (const entry of readdirSync(path).sort()) {
    const full = join(path, entry);
    if (statSync(full).isDirectory()) out.push(...collect(full));
    else if (entry === 'migration.sql') out.push(full);
  }
  return out;
}

// Remove "--" comments (except the safe: marker check, done on raw lines) and split into statements.
function statements(sql) {
  const noComments = sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  return noComments.split(';').map((s) => s.trim()).filter(Boolean);
}

function tablesCreatedIn(sql) {
  const set = new Set();
  for (const m of sql.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?\w+"?\.)?"?(\w+)"?/gi)) set.add(m[1].toLowerCase());
  return set;
}

function tableOf(line) {
  const m = line.match(/(?:ALTER\s+TABLE|ON)\s+(?:ONLY\s+)?(?:"?\w+"?\.)?"?(\w+)"?/i);
  return m ? m[1].toLowerCase() : undefined;
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('Usage: node check-prisma-migration.mjs <prisma/migrations folder | migration.sql> [...]');
  process.exit(2);
}
const files = args.flatMap(collect);

let errors = 0;
let warnings = 0;
for (const file of files) {
  const sql = readFileSync(file, 'utf8');
  const name = basename(dirname(file));
  const stmts = statements(sql);

  if (stmts.some((s) => /\bCONCURRENTLY\b/i.test(s)) && stmts.length > 1) {
    console.log(`ERROR ${file}: CONCURRENTLY cannot run inside a multi-statement migration. Put each CREATE/DROP INDEX CONCURRENTLY in a migration of its own.`);
    errors++;
  }
  if (!existsSync(join(dirname(file), 'down.sql'))) {
    console.log(`WARN ${file}: no down.sql in ${name}/. Prisma has no down(); write the rollback SQL with prisma migrate diff (see SKILL.md).`);
    warnings++;
  }

  const created = tablesCreatedIn(sql);
  const lines = sql.split('\n');
  lines.forEach((line, i) => {
    const code = line.replace(/--.*$/, '');
    if (!code.trim()) return;
    const prev = lines[i - 1] ?? '';
    if (/--\s*safe:/i.test(line) || /--\s*safe:/i.test(prev)) return;
    for (const rule of RULES) {
      if (!rule.re.test(code)) continue;
      const table = tableOf(code);
      if (rule.existingOnly && table && created.has(table)) continue;
      console.log(`${rule.level} ${file}:${i + 1}: ${rule.msg}`);
      if (rule.level === 'ERROR') errors++;
      else warnings++;
    }
  });
}

console.log(`\nChecked ${files.length} file(s): ${errors} error(s), ${warnings} warning(s).`);
process.exit(errors > 0 ? 1 : 0);
