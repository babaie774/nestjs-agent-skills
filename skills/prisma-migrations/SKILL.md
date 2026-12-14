---
name: prisma-migrations
description: Use when a NestJS app uses Prisma and you change schema.prisma (models, fields, enums, indexes, relations) or write a Prisma migration for PostgreSQL. Covers schema conventions, the migrate dev / deploy workflow, zero-downtime rules, rollback without down() methods, and a migration safety checker.
---

# Prisma schema and safe migrations

> `<skills-dir>` is the folder where these skills are installed: `.claude/skills` for Claude Code, `.agents/skills` for Codex.
> Using TypeORM instead? Use the `typeorm-migrations` skill.

The schema changes **only through migrations** in `prisma/migrations/`. Never run
`prisma db push` or `prisma migrate reset` against a shared database: `db push` skips the
migration history, and `migrate reset` drops every table. Tests run the real migrations
(`prisma migrate deploy`) on a fresh test database.

## Schema conventions

```prisma
model Product {
  id         String   @id @default(uuid()) @db.Uuid
  sku        String   @unique @db.VarChar(64)
  priceCents Int      @map("price_cents")          // money as integer cents
  status     ProductStatus @default(ACTIVE)
  categoryId String   @map("category_id") @db.Uuid
  category   Category @relation(fields: [categoryId], references: [id])
  version    Int      @default(0)                  // optimistic locking when needed
  createdAt  DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt  DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  @@index([categoryId])
  @@index([status, createdAt])
  @@map("products")
}
```

- Tables and columns are snake_case in the database: `@@map("products")` on every model,
  `@map("price_cents")` on every field whose name has more than one word.
- Times are `@db.Timestamptz(3)`. Plain `DateTime` becomes `timestamp` without a time zone.
- Money is `Int` in minor units (cents), or `Decimal @db.Decimal(12, 2)`. Never `Float`.
- Strings that have a real limit get `@db.VarChar(n)`. Ids are `@db.Uuid`.
- Add an `@@index` for every field you filter or sort by, and for every foreign key.
  Prisma does not add foreign key indexes for you on PostgreSQL.
- Put invariants in the database too: `@unique`, `@@unique`, required fields. Prisma has no
  `@check`, so add a `CHECK` constraint by hand in the migration SQL when you need one.
- Multi-row writes use `prisma.$transaction(...)`. Lock rows in a fixed order (sort ids) to
  avoid deadlocks.

## Migration workflow

```bash
# 1. Write the rollback first, while the migrations folder still matches the old schema
npx prisma migrate diff \
  --from-schema-datamodel prisma/schema.prisma \
  --to-migrations prisma/migrations \
  --shadow-database-url "$SHADOW_DATABASE_URL" \
  --script > /tmp/down.sql

# 2. Create the migration without applying it, then READ the SQL
npx prisma migrate dev --create-only --name add_order_notes
mv /tmp/down.sql prisma/migrations/*_add_order_notes/down.sql

# 3. Check it, then apply it
node <skills-dir>/prisma-migrations/scripts/check-prisma-migration.mjs prisma/migrations
npx prisma migrate dev

# 4. No drift: exit code 0 means migrations and schema agree (2 means they differ)
npx prisma migrate diff \
  --from-migrations prisma/migrations \
  --to-schema-datamodel prisma/schema.prisma \
  --shadow-database-url "$SHADOW_DATABASE_URL" \
  --exit-code
```

These are the Prisma 5 and 6 flag names. Prisma 7 renames some of them, so check
`npx prisma migrate diff --help` first.

Production and CI only ever run `npx prisma migrate deploy`. It applies pending migrations
and never resets or prompts. If `migrate dev` ever asks to reset the database, stop: the
history and the database disagree. Find out why before you touch anything.

## Rollback (Prisma has no down() method)

Keep a `down.sql` next to each `migration.sql` (step 1 above). If a deploy has to be undone:

```bash
npx prisma db execute --file prisma/migrations/<name>/down.sql --schema prisma/schema.prisma
npx prisma migrate resolve --rolled-back <name>
```

Prisma never runs `down.sql` by itself, so the checker only warns when it is missing.

## Zero-downtime rules (expand / contract)

The old app version keeps running while the migration runs. Every migration must work with
**both** the old and the new code.

| Change | Do this |
|---|---|
| Rename a field | Rename it in the schema and keep the column with `@map("old_name")`. No migration at all. |
| Rename a column for real | Add new column, write both, backfill, read new, drop old in a later release. |
| Add a required field | Give it a `@default(...)`, or add it optional, backfill, then make it required. |
| Drop a field | First release: stop reading/writing it. Next release: drop it. |
| Change a type | New field + backfill + switch. Never `ALTER COLUMN TYPE` on a big table. |
| Remove an enum value | First stop writing it and migrate the rows. Prisma recreates the type, so check the SQL. |
| Add index on existing table | Hand-edit the SQL to `CREATE INDEX CONCURRENTLY`, **alone in its own migration**. |
| Add FK on existing table | `ADD CONSTRAINT ... NOT VALID`, then `VALIDATE CONSTRAINT` in a second migration. |
| Backfill data | In batches (e.g. 1,000 rows) in a job or script, not one big `UPDATE`. |

**Watch out for renames.** When you rename a field without `@map`, Prisma does not see a
rename. It writes `DROP COLUMN` plus `ADD COLUMN`, and the data in that column is gone.
Always read the generated SQL before you apply it.

**Concurrent indexes.** Prisma sends a whole `migration.sql` file as one script, and
PostgreSQL will not run `CREATE INDEX CONCURRENTLY` inside a multi-statement script. So
the index goes in a migration file of its own, with no other statement:

```sql
-- prisma/migrations/20261214093000_orders_status_index/migration.sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS "orders_status_idx" ON "orders" ("status");
```

Keep the index in `schema.prisma` too (`@@index([status], map: "orders_status_idx")`), so
the drift check stays clean.

## Rules

1. Every migration is created with `--create-only` and its SQL is read before it runs.
2. Every migration has a `down.sql` next to it, or a written reason why it can't be undone.
3. Never edit a migration that has run in any shared environment. Write a new one.
   (Prisma stores a checksum of each applied file, and `migrate dev` asks to reset the
   database when one changes.)
4. One concern per migration, with a clear `--name`.
5. No data-destroying SQL without a written plan. If a line is reviewed and safe, put
   `-- safe: <reason>` on the same line or the line above so the checker accepts it.

## Done checklist

- [ ] `check-prisma-migration.mjs` has no errors, and each warning is understood
- [ ] The generated SQL was read; no rename turned into DROP + ADD
- [ ] `down.sql` exists and was tried on a local copy
- [ ] The drift check (`migrate diff --exit-code`) returns 0
- [ ] Old app version still works after the migration (expand/contract)
