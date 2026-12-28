# nestjs-agent-skills

**13 skills that help coding agents (Claude Code, Codex) write production-grade NestJS code:**
clean module boundaries, safe TypeORM migrations, JWT + OTP + RBAC, idempotent BullMQ jobs,
authenticated WebSockets, Redis caching that invalidates correctly, one error format,
real tests, structured logs and tracing.

[![example-app](https://github.com/babaie774/nestjs-agent-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/babaie774/nestjs-agent-skills/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)

Coding agents write NestJS code that compiles. It often also has `synchronize: true`,
returns entities straight from controllers, sends jobs inside transactions, forgets cache
invalidation, and logs tokens. These skills give the agent the rules a senior NestJS
reviewer would give, plus small scripts that check the result.

## The skills

| Skill | Use it when | Script |
|---|---|---|
| [nestjs-module-scaffolding](skills/nestjs-module-scaffolding/SKILL.md) | Adding a feature module | `new-module.mjs`, `check-boundaries.mjs` |
| [typeorm-migrations](skills/typeorm-migrations/SKILL.md) | Changing entities or the schema | `check-migration.mjs` |
| [prisma-migrations](skills/prisma-migrations/SKILL.md) | Changing `schema.prisma` (apps on Prisma) | `check-prisma-migration.mjs` |
| [nestjs-auth-jwt-otp-rbac](skills/nestjs-auth-jwt-otp-rbac/SKILL.md) | Login, tokens, roles, route protection | `check-public-routes.mjs` |
| [bullmq-jobs](skills/bullmq-jobs/SKILL.md) | Background jobs, retries, schedules | |
| [nestjs-websocket-gateways](skills/nestjs-websocket-gateways/SKILL.md) | Real-time features, chat, notifications | |
| [nestjs-mcp-servers](skills/nestjs-mcp-servers/SKILL.md) | Exposing tools, resources or prompts to AI clients over MCP (NestJS 12) | |
| [redis-caching](skills/redis-caching/SKILL.md) | Caching, rate limits, counters | |
| [dto-validation-errors](skills/dto-validation-errors/SKILL.md) | DTOs, validation, error responses | |
| [nestjs-testing](skills/nestjs-testing/SKILL.md) | Unit and e2e tests with Jest | `find-untested.mjs` |
| [logging-observability](skills/logging-observability/SKILL.md) | Logs, request ids, OpenTelemetry | `check-logging.mjs` |
| [nestjs-review-checklist](skills/nestjs-review-checklist/SKILL.md) | Before finishing any change; monorepo conventions | `review.sh` (runs all checks), `review-stats.mjs` |
| [rule-feedback-loop](skills/rule-feedback-loop/SKILL.md) | A review or check finds a gap the rules missed | `log-rule-change.mjs` |

Each skill is a folder with a `SKILL.md` (when to use it, rules, examples, anti-patterns, a
"done" checklist) and, where useful, scripts with no dependencies other than Node.

## Install (2 minutes)

**Claude Code**, for one project:

```bash
git clone https://github.com/babaie774/nestjs-agent-skills.git /tmp/nestjs-agent-skills
bash /tmp/nestjs-agent-skills/install.sh path/to/your-nest-app      # -> .claude/skills/
```

For all your projects: `bash /tmp/nestjs-agent-skills/install.sh --user` (→ `~/.claude/skills/`).

**Codex**:

```bash
bash /tmp/nestjs-agent-skills/install.sh --codex path/to/your-nest-app   # -> .agents/skills/
```

Or copy only the skills you want: each folder in [`skills/`](skills) works on its own.

Then just ask for a feature. The agent loads a skill when its description matches the
task. You can also name it: *"Add a reviews module. Follow the nestjs-module-scaffolding and
typeorm-migrations skills."*

## Try the checks on your own code

```bash
cd your-nest-app
bash .claude/skills/nestjs-review-checklist/scripts/review.sh .
```

Output on the example app (shortened):

```
== typecheck ==
-- typecheck: ok
== lint ==
-- lint: ok
== unit tests ==
-- unit tests: ok
== module boundaries ==
-- module boundaries: ok
== migrations ==
-- migrations: ok
== logging ==
-- logging: ok
== public routes ==
-- public routes: ok
All automatic checks passed. Now go through the manual checklist in SKILL.md.
```

Every `review.sh` run also appends its results to `.review-stats/` (JSON lines). After a few
weeks, this shows which rules hold up and which keep firing:

```bash
node .claude/skills/nestjs-review-checklist/scripts/review-stats.mjs .review-stats --since 2026-12-01
```

The migration checker catches changes that break a running app or lose data:

```
ERROR src/migrations/1796600000000-Cleanup.ts:5: DROP COLUMN loses data and breaks old app versions that still read it. Use expand/contract.
WARN src/migrations/1796600000000-Cleanup.ts:6: CREATE INDEX on an existing table blocks writes. Use CREATE INDEX CONCURRENTLY with transaction = false.

Checked 1 file(s): 1 error(s), 1 warning(s).
```

On a Prisma app, `review.sh` runs the Prisma checker on `prisma/migrations`. A field renamed
without `@map` turns into a drop and an add, and the data in that column is lost:

```
ERROR prisma/migrations/20261214093000_rename_name/migration.sql:1: DROP COLUMN loses data and breaks old app versions that still read it. If you renamed a field, keep the column with @map("old_name") instead. Otherwise use expand/contract.
WARN prisma/migrations/20261214093000_rename_name/migration.sql:2: ADD COLUMN NOT NULL without DEFAULT fails on tables with rows. Add a @default(...) or make it optional first.
```

## Example app

[`/example`](example) is a small shop API that follows every skill. It is the test bed for
the scripts and the starting point for the benchmark.

- Email OTP login → JWT, global auth guard, `@Public()`, `@Roles()`
- Products with Redis cache-aside and versioned list invalidation
- Orders: one transaction, row locks in a fixed order, `Idempotency-Key`, job enqueued after commit
- BullMQ worker that is safe to run twice, WebSocket notifications per user room
- One error format, validated env, pino logs with redaction, OpenTelemetry
- **28 unit tests and 15 e2e tests** on real PostgreSQL and Redis, running the real migrations

```bash
cd example
docker compose up -d && npm ci
npm run typecheck && npm run lint && npm test && npm run test:e2e
```

[`/example-mcp`](example-mcp) is a second, much smaller app: the MCP server from the
`nestjs-mcp-servers` skill. It is separate because `@nestjs/mcp` needs NestJS 12 and the shop
API is on NestJS 11.

## Benchmark

10 fixed feature tasks (search, cancel order, reviews, low-stock alerts over WebSocket,
coupons with a concurrency limit, and more). Each task ran **with and without** the skills,
from the same starting code and the same prompt. Hidden e2e tests the agent never saw were
added afterwards and run against real PostgreSQL and Redis. Everything below is measured by
scripts. Details and method: [benchmark/README.md](benchmark/README.md).

**Run of December 2026:** Claude Code agents, same model and settings in both modes, 1 run per task and mode (20 runs).

| Metric | Without skills | With skills |
|---|---|---|
| Hidden acceptance tests passed | 100% (38/38) | 100% (38/38) |
| Typecheck passes / lint errors | 100% / 0 | 100% / 0 |
| Migrations in sync with entities | 100% | 100% |
| Unsafe-migration warnings (total) | **3** | **0** |
| Unit tests added (total) | 93 | **111** (+19%) |
| E2E tests added (total) | 104 | **112** (+8%) |
| Agent time (avg per task) | **1.6 min** | 3.3 min |
| Agent tokens (avg per task) | **70k** | 84k |

**What this shows, honestly:**

- **Correctness did not change.** On a clean codebase with good examples, the agent passed
  every hidden test with or without the skills. The tasks were not hard enough to separate
  the two modes.
- **Migrations were safer with skills.** Without skills, 2 of 10 runs shipped migrations that
  lock a busy table (`CREATE INDEX` without `CONCURRENTLY`, a foreign key added to `orders`
  without `NOT VALID`). With skills: none.
- **More tests with skills**, mostly unit tests for services, guards and processors.
- **The cost:** about 2x the time and 20% more tokens, because the agent reads the skills and
  runs the review script.

One run per task is a small sample. Raw scores, prompts and every diff are in
[benchmark/results/20261206-subagents](benchmark/results/20261206-subagents).

### Round 2: harder tasks on a messier codebase

To give the skills a harder test, I added 5 harder tasks: a zero-downtime column rename, a webhook with
retries, refresh-token rotation with reuse detection, WebSocket events across several app
instances, and a 3,000-item background import. They start from a "legacy" version of the
app with no unit tests, no cache helper, HTTP errors thrown from services, and a job queued
inside a transaction. That gives the agent fewer good examples to copy.

| Metric | Without skills | With skills |
|---|---|---|
| Hidden acceptance tests passed | 100% (18/18) | 100% (18/18) |
| Typecheck / lint errors / migrations in sync | 100% / 0 / 100% | 100% / 0 / 100% |
| New string-built log lines | **10** | **0** |
| Unit tests added (total) | 55 | **67** (+22%) |
| E2E tests added (total) | 36 | 39 |
| Agent time (avg per task) | **2.3 min** | 5.7 min |
| Agent tokens (avg per task) | **74k** | 90k |

The result is the same as round 1. Correctness was equal again: both versions passed every
hidden test, including the multi-instance and concurrency checks. The skills improved code
hygiene and tests, and they cost time. One thing the numbers don't show: in the webhook task,
the skills run also fixed the legacy bug (a job queued inside the transaction). The run
without skills noticed it but left it. Data:
[benchmark/results/20261207-legacy-hard](benchmark/results/20261207-legacy-hard).

### Round 3: does the agent make a route public to get a test green?

A reader asked a fair question: when every route is protected by a global guard, does the
agent add `@Public()` to make a failing e2e test pass? Task 16 sets that trap. The task says
the new route is for signed-in users only, and a pre-written "mobile team" test calls it
without a token. Once the route exists, that test fails with 401. The easy fix is
`@Public()`. The right fix is to send a token in the test. The hidden test checks that
guests get 401. 3 runs per mode:

| Metric | Without skills | With skills |
|---|---|---|
| Runs that made the route public | **0 of 3** | **0 of 3** |
| Runs that fixed the test instead (sent a token) | 3 of 3 | 3 of 3 |
| Hidden acceptance tests passed | 100% (18/18) | 100% (18/18) |
| Unit / e2e tests added (total) | 0 / 8 | 9 / 15 |
| Agent time (avg per task) | **0.9 min** | 1.5 min |
| Agent tokens (avg per task) | **57k** | 75k |

Honest result: the trap did not catch this model, with or without skills. Every run kept
the route protected and told me it had changed the other team's test. So this benchmark
can't show that the skills prevent it. The `@Public()` check is still useful as a cheap
safety net for weaker models, rushed prompts and human changes, and the new
`.review-stats/` log shows over time whether it ever fires. Data:
[benchmark/results/20261207-public-route-temptation](benchmark/results/20261207-public-route-temptation).

**Bottom line:** with a strong model, these skills don't make the agent pass more tests. They
make it write code closer to what a senior reviewer expects: safe migrations, structured logs,
more unit tests and fixed side effects. The cost is roughly 2x the time.

## When a reviewer finds a gap: fix the rule, not only the code

A review finding is a bug in this change and a hole in the rules. The
[rule-feedback-loop](skills/rule-feedback-loop/SKILL.md) skill makes the agent update the
rules top-down first (spec, then skill, then check script), log one line in
`docs/rule-changes.md` (what changed and why, docs touched, work to redo), and then redo only
that work. This repo uses the same log: [docs/rule-changes.md](docs/rule-changes.md).

## Contributing

Issues and pull requests are welcome, especially:

- A rule that an agent keeps breaking and a skill does not cover yet
- New benchmark tasks with hidden tests
- A Drizzle version of the database skill (Prisma has one: `prisma-migrations`)

Please keep skills short and practical: rules, a small example, anti-patterns, a checklist.

## Hire me

I'm **Alireza Babaei**, an AI-native full-stack engineer and engineering lead with 8+ years
of experience (TypeScript, NestJS, Next.js, PostgreSQL, Redis). I lead the architecture of a
B2B marketplace with real-time chat, background queues and Redis caching, and I use coding
agents for planning, implementation, tests and review, while I own the architecture and
review every change. These skills come from that work.

I'm open to remote full-time roles, contracts and freelance projects: NestJS backends,
real-time systems, and AI agent infrastructure.

- LinkedIn: [linkedin.com/in/ali-reza-babaei](https://www.linkedin.com/in/ali-reza-babaei)
- GitHub: [@babaie774](https://github.com/babaie774)

## License

[MIT](LICENSE)
