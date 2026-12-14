---
name: nestjs-review-checklist
description: Use before finishing any NestJS change, before opening a pull request, or when asked to review NestJS code. Runs all automatic checks and gives the manual review checklist, plus repo and monorepo conventions.
---

# NestJS review checklist and conventions

> `<skills-dir>` is the folder where these skills are installed: `.claude/skills` for Claude Code, `.agents/skills` for Codex.

Run this **before you say a task is done**.

## 1. Automatic checks

```bash
bash <skills-dir>/nestjs-review-checklist/scripts/review.sh .
```

It runs typecheck, lint, unit tests, module boundaries, migration safety, logging and
new-public-route checks (set `REVIEW_BASE=origin/main` to check a whole branch),
then prints untested files. Fix every failure. Then run the e2e tests (they need Postgres
and Redis): `npm run test:e2e`.

Each run appends its results to `.review-stats/` (JSON lines; add the folder to `.gitignore`,
or commit it if the team wants a shared history). To see which rules keep firing:

```bash
node <skills-dir>/nestjs-review-checklist/scripts/review-stats.mjs .review-stats --since 2026-12-01
```

If a check or a reviewer finds a gap that the skills did not warn about, follow
`rule-feedback-loop`: fix the rule first, log one line in `docs/rule-changes.md`, then redo
only the listed work.

## 2. Manual review

**Correctness**
- [ ] Multi-row writes are in one transaction; rows locked in a fixed order
- [ ] Retries are safe: idempotency keys on create endpoints, idempotent jobs
- [ ] Side effects (jobs, events, emails, cache invalidation) happen after commit
- [ ] Money in integer cents; times in `timestamptz`, UTC
- [ ] Pagination on every list endpoint, with a max `limit`; stable sort (`createdAt, id`)

**Security**
- [ ] Route is protected, or `@Public()` on purpose with a `// public: <reason>` comment; roles via `@Roles`
- [ ] No test was made green by making a route public or removing a guard
- [ ] Ownership filtered in the query; other users' resources return 404
- [ ] All input validated by DTOs; unknown fields rejected
- [ ] No secrets in code, logs, error bodies or job payloads
- [ ] Rate limit on auth and other abuse-prone endpoints

**Data**
- [ ] Migration exists, is reversible (TypeORM `down()`, or a Prisma `down.sql`) and passes the checker
- [ ] Indexes for new filters, sorts and foreign keys
- [ ] Constraints in the database (unique, check, not null), not only in code

**Performance**
- [ ] No N+1 queries (use `relations`, joins or `In(ids)`)
- [ ] No unbounded queries (`find()` without `take`)
- [ ] Cache only where it helps, with TTL and invalidation

**Code quality**
- [ ] Thin controllers; rules in services; domain errors, not HttpExceptions, in services
- [ ] Response DTOs, never entities
- [ ] No `any`, no floating promises, no unused code, no commented-out code
- [ ] Names say what things do; comments say **why**, not what

**Tests**
- [ ] Unit tests for new rules and error paths
- [ ] E2E for new routes: happy path, validation, auth
- [ ] Bug fixes have a test that failed before the fix

## 3. Repo and monorepo conventions

- **Layout**: `src/modules/<feature>` for business code, `src/common` for shared helpers,
  `src/infra` for database/redis/queue/logging/tracing, `src/migrations`, `test/` for e2e.
- **Naming**: files `kebab-case.<role>.ts` (`orders.service.ts`, `order.entity.ts`,
  `create-order.dto.ts` or `dto/order.dto.ts`); classes `PascalCase` with the role suffix.
- **Monorepo** (Nx, Turborepo or pnpm workspaces):
  - `apps/<service>` are deployables; `libs/<name>` (or `packages/<name>`) are shared code.
  - A lib never imports from an app. Apps import libs through their package name or path
    alias (`@shop/contracts`), never through `../../libs/...`.
  - Shared **contracts** (DTOs, event payload types, queue names) live in one lib that both
    the producer and consumer import.
  - Each lib has one clear owner and a small public `index.ts`. No deep imports.
  - CI runs only affected projects (`nx affected`, `turbo run --filter=...[origin/main]`),
    but the review script runs in each changed app.
- **Commits**: small, one concern each, imperative subject (`Add idempotency key to orders`).
- **PR description**: what changed, why, how it was tested, migration/rollout notes.

## Reviewing someone else's code

Write findings as: file and line, the problem, why it matters, a concrete fix. Mark each as
**blocker**, **should fix** or **nit**. Do not request style changes that lint already covers.
