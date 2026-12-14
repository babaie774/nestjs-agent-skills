---
name: typeorm-migrations
description: Use when creating or changing TypeORM entities, columns, indexes or relations, or writing a database migration for PostgreSQL. Covers entity conventions, zero-downtime migration rules and a migration safety checker.
---

# TypeORM entities and safe migrations

> `<skills-dir>` is the folder where these skills are installed: `.claude/skills` for Claude Code, `.agents/skills` for Codex.
> Using Prisma instead? Use the `prisma-migrations` skill.

The schema changes **only through migrations**. `synchronize` is always `false`, in every
environment, including tests. Tests run the real migrations.

## Entity conventions

```ts
@Entity('products')
@Check('"price_cents" >= 0')
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  sku: string;

  @Column({ type: 'integer' })       // money as integer cents
  priceCents: number;

  @VersionColumn()                   // optimistic locking when needed
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
```

- Always set the column `type` explicitly. Strings get a `length`.
- Times are `timestamptz`. Money is integer minor units (cents), never `float`/`real`.
- Enums use `enumName` so the Postgres type has a stable name.
- Store the foreign key as its own column (`userId: string`) next to the relation. Queries use
  the column; relations are for joins.
- Add an `@Index` for every column you filter or sort by, and for every foreign key.
- Put business invariants in the database too: `@Check`, unique indexes, `NOT NULL`.
- Use a snake_case naming strategy so columns are `price_cents`, not `"priceCents"`.
- `uuidExtension: 'pgcrypto'` in the DataSource options gives `gen_random_uuid()` (no extension needed on PG 13+).

## Migration workflow

```bash
npm run migration:generate -- src/migrations/AddOrderNotes   # from entity changes
# read the generated SQL! then check it:
node <skills-dir>/typeorm-migrations/scripts/check-migration.mjs src/migrations
npm run migration:run && npm run migration:revert && npm run migration:run
```

After the run, `migration:generate` must say "No changes in database schema were found".
If it does not, your entities and migrations disagree.

## Zero-downtime rules (expand / contract)

The old app version keeps running while the migration runs. Every migration must work with
**both** the old and the new code.

| Change | Do this |
|---|---|
| Add column | Nullable, or `NOT NULL DEFAULT x`. Never `NOT NULL` without default. |
| Rename column | Add new column, write both, backfill, read new, drop old in a later release. |
| Drop column | First release: stop reading/writing it. Next release: drop it. |
| Change type | New column + backfill + switch. Never `ALTER COLUMN TYPE` on a big table. |
| Add index on existing table | `CREATE INDEX CONCURRENTLY` in a migration with `transaction = false`. |
| Add FK on existing table | `ADD CONSTRAINT ... NOT VALID`, then `VALIDATE CONSTRAINT` in a second migration. |
| Set NOT NULL on big table | Backfill, add `CHECK (col IS NOT NULL) NOT VALID`, validate, then set NOT NULL. |
| Backfill data | In batches (e.g. 1,000 rows) in a job or script, not one big `UPDATE`. |

Concurrent index example:

```ts
export class AddOrdersStatusIndex1796600000000 implements MigrationInterface {
  transaction = false as const;

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE INDEX CONCURRENTLY IF NOT EXISTS "idx_orders_status" ON "orders" ("status")`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX CONCURRENTLY IF EXISTS "idx_orders_status"`);
  }
}
```

## Rules

1. Every migration has a working `down()`.
2. Never edit a migration that has run in any shared environment. Write a new one.
3. One concern per migration. Keep generated names, but give the file a clear name.
4. No data-destroying SQL without a written plan. If a line is reviewed and safe, mark it
   with a `// safe: <reason>` comment so the checker accepts it.
5. Transactions: write paths that touch more than one row use `dataSource.transaction(...)`
   and lock rows in a fixed order (sort ids) to avoid deadlocks.

## Done checklist

- [ ] `check-migration.mjs` has no errors, and each warning is understood
- [ ] run → revert → run works locally
- [ ] `migration:generate` shows no remaining diff
- [ ] Old app version still works after the migration (expand/contract)
