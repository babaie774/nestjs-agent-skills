// Run: node --test skills/prisma-migrations/scripts/tests
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'check-prisma-migration.mjs');

// Build a prisma/migrations folder: { '20261214000000_name': { sql, down } }
function migrations(map) {
  const root = join(mkdtempSync(join(tmpdir(), 'prisma-check-')), 'migrations');
  for (const [name, { sql, down = true }] of Object.entries(map)) {
    mkdirSync(join(root, name), { recursive: true });
    writeFileSync(join(root, name, 'migration.sql'), sql);
    if (down) writeFileSync(join(root, name, 'down.sql'), '-- rollback\n');
  }
  return root;
}

function run(path) {
  const r = spawnSync('node', [script, path], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout };
}

const INIT = `-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "sku" VARCHAR(64) NOT NULL,
    "category_id" UUID NOT NULL,
    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "products_sku_key" ON "products"("sku");

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
`;

test('a first migration that creates tables passes clean', () => {
  const r = run(migrations({ '20261201000000_init': { sql: INIT } }));
  assert.equal(r.code, 0);
  assert.match(r.out, /0 error\(s\), 0 warning\(s\)/);
});

test('a rename that Prisma turned into DROP + ADD is an error', () => {
  const r = run(migrations({
    '20261214000000_rename_name': {
      sql: `ALTER TABLE "products" DROP COLUMN "name",\nADD COLUMN "title" TEXT;\n`,
    },
  }));
  assert.equal(r.code, 1);
  assert.match(r.out, /ERROR .*:1: DROP COLUMN .*@map/);
});

test('a required column without a default on an existing table is a warning', () => {
  const r = run(migrations({
    '20261214000000_add_phone': { sql: `ALTER TABLE "users" ADD COLUMN "phone" VARCHAR(20) NOT NULL;\n` },
  }));
  assert.equal(r.code, 0);
  assert.match(r.out, /WARN .*ADD COLUMN NOT NULL without DEFAULT/);
});

test('a required column with a default passes', () => {
  const r = run(migrations({
    '20261214000000_add_status': { sql: `ALTER TABLE "users" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'active';\n` },
  }));
  assert.match(r.out, /0 error\(s\), 0 warning\(s\)/);
});

test('a plain index on an existing table is a warning', () => {
  const r = run(migrations({
    '20261214000000_orders_status': { sql: `CREATE INDEX "orders_status_idx" ON "orders"("status");\n` },
  }));
  assert.match(r.out, /WARN .*CREATE INDEX CONCURRENTLY, alone in its own migration/);
});

test('CONCURRENTLY alone in its migration passes', () => {
  const r = run(migrations({
    '20261214000000_orders_status': {
      sql: `-- concurrent index\nCREATE INDEX CONCURRENTLY IF NOT EXISTS "orders_status_idx" ON "orders" ("status");\n`,
    },
  }));
  assert.equal(r.code, 0);
  assert.match(r.out, /0 error\(s\), 0 warning\(s\)/);
});

test('CONCURRENTLY next to another statement is an error', () => {
  const r = run(migrations({
    '20261214000000_mixed': {
      sql: `ALTER TABLE "orders" ADD COLUMN "note" TEXT;\nCREATE INDEX CONCURRENTLY "orders_status_idx" ON "orders" ("status");\n`,
    },
  }));
  assert.equal(r.code, 1);
  assert.match(r.out, /CONCURRENTLY cannot run inside a multi-statement migration/);
});

test('a missing down.sql is a warning', () => {
  const r = run(migrations({ '20261214000000_note': { sql: `ALTER TABLE "orders" ADD COLUMN "note" TEXT;\n`, down: false } }));
  assert.equal(r.code, 0);
  assert.match(r.out, /WARN .*no down\.sql/);
});

test('a "-- safe:" comment accepts a reviewed line', () => {
  const r = run(migrations({
    '20261214000000_cleanup': {
      sql: `-- safe: legacy_code unused since v1.4, removed from the app in the last release\nALTER TABLE "products" DROP COLUMN "legacy_code";\n`,
    },
  }));
  assert.equal(r.code, 0);
});

test('a removed enum value (type recreated) is flagged', () => {
  const r = run(migrations({
    '20261214000000_drop_enum_value': {
      sql: [
        'BEGIN;',
        `CREATE TYPE "Status_new" AS ENUM ('ACTIVE', 'ARCHIVED');`,
        `ALTER TABLE "products" ALTER COLUMN "status" TYPE "Status_new" USING ("status"::text::"Status_new");`,
        `ALTER TYPE "Status" RENAME TO "Status_old";`,
        `ALTER TYPE "Status_new" RENAME TO "Status";`,
        `DROP TYPE "Status_old";`,
        'COMMIT;',
      ].join('\n'),
    },
  }));
  assert.equal(r.code, 1);
  assert.match(r.out, /Changing a column type/);
  assert.match(r.out, /DROP TYPE/);
});

test('words inside SQL comments are ignored', () => {
  const r = run(migrations({
    '20261214000000_note': { sql: `-- we do not DROP TABLE here\nALTER TABLE "orders" ADD COLUMN "note" TEXT;\n` },
  }));
  assert.match(r.out, /0 error\(s\), 0 warning\(s\)/);
});

test('no arguments prints usage and exits 2', () => {
  const r = spawnSync('node', [script], { encoding: 'utf8' });
  assert.equal(r.status, 2);
});
