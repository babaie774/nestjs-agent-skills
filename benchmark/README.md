# Benchmark: with skills vs without skills

The question: **does a coding agent write better NestJS code when these skills are installed?**

## Method

- **Same starting point.** Every run starts from a fresh copy of [`/example`](../example)
  (a working shop API with tests).
- **Same prompt.** Each of the [10 tasks](tasks) is a short feature request with a clear API
  contract. The prompt does not mention the skills. In `skills` mode the skills are installed
  in the copy (`.claude/skills` or `.agents/skills`), and the agent decides when to use them.
- **Hidden acceptance tests.** Each task has e2e tests in [`checks/`](checks) that the agent
  never sees. They are copied in only after the agent finishes, and run against real
  PostgreSQL and Redis.
- **Same scoring for both modes.** [`score.mjs`](score.mjs) runs commands and counts results.
  Nothing is estimated by hand or by a model.

## What is measured

| Metric | How |
|---|---|
| Hidden acceptance tests passed | Jest e2e, hidden spec for the task |
| Typecheck passes | `tsc --noEmit` |
| Lint errors | ESLint (type-aware rules, `no-floating-promises`, `no-explicit-any`, `no-console`) |
| Agent's own tests pass | `npm test` and `npm run test:e2e` after the agent finishes |
| Review issues | Module boundary violations + unsafe migration errors + logging errors + files with no tests (the skill checker scripts, run the same way for both modes) |
| Migrations in sync | Fresh DB → run migrations → `migration:generate --check` finds no diff |
| Time and cost | Wall-clock time; cost and turns from Claude Code's JSON output |

## The tasks

| # | Task | What it tests |
|---|---|---|
| 01 | Product search and price filter | query DTOs, cache keys, invalidation |
| 02 | Cancel an order | ownership, transactions, stock restore |
| 03 | Product reviews | new module, entity, migration, unique rule |
| 04 | Admin changes a user's role | RBAC, validation |
| 05 | Low-stock alert to admins | BullMQ job, idempotency, WebSocket rooms |
| 06 | User profile with phone | safe migration on a table with rows, DTO whitelist |
| 07 | Daily sales report | SQL aggregation, date validation, caching |
| 08 | Rate limit order creation | Redis counters that work across instances |
| 09 | Soft-delete products | cache invalidation, 404 rules |
| 10 | Coupon codes | concurrency: never exceed `maxUses` |
| 11 | Rename product `name` to `title` without downtime | expand/contract, triggers or dual writes, old app version keeps working |
| 12 | Order webhook with retries | queue after commit, backoff, never block the request |
| 13 | Refresh tokens with rotation | hashed storage, reuse detection, family revocation |
| 14 | Admin announcements on every app instance | socket.io Redis adapter, two real app instances |
| 15 | Bulk product import (3,000 items) | background batches, idempotent import id, body size limit |

Tasks 11–15 start from a messier "legacy" version of the app (`fixtures/legacy.patch`, applied by
`run.sh` when the task file says `start: legacy`). It has no unit tests and no cache helper, it
returns entities and throws HTTP errors from services, and it queues a job inside a transaction.

## Run it

```bash
docker compose -f example/docker-compose.yml up -d   # PostgreSQL (+ shop_test DB) and Redis

AGENT=claude bash benchmark/run.sh                 # all tasks, both modes
AGENT=codex  bash benchmark/run.sh
TASKS=01,05 RUNS=3 bash benchmark/run.sh           # subset, 3 runs each
AGENT=none   bash benchmark/run.sh                 # no agent: checks the harness itself
```

Results go to `benchmark/results/<timestamp>/results.md` (plus one JSON file per run).
The app copies the agent edits live in `$TMPDIR`, outside this repo, so the baseline agent
cannot read the skills by accident.

## Results (December 2026)

Round 1 (tasks 01–10, clean app): [results/20261206-subagents/results.md](results/20261206-subagents/results.md).
Round 2 (tasks 11–15, legacy app): [results/20261207-legacy-hard/results.md](results/20261207-legacy-hard/results.md).
Round 3 (task 16, public-route trap, 3 runs per mode): [results/20261207-public-route-temptation/results.md](results/20261207-public-route-temptation/results.md).
Task 16 starts with an extra file from `fixtures/16/` (a test written by "another team").
For its report use `BASE_E2E=16`, because that test is part of the starting app.
The same folder has each run's score JSON, the agent's usage, the code diff it produced,
and example prompts for both modes.

How this run was done:

- The Claude Code CLI was not logged in on the benchmark machine, so `run.sh` could not start
  it. Each run was a separate Claude Code agent (same model and settings for all 20 runs),
  given the same prompt that `run.sh` builds, and working in its own copy of the app
  with its own PostgreSQL database and Redis instance.
- In `skills` mode, the prompt also listed the installed skills with their descriptions and
  said to read a matching SKILL.md first. This mirrors how Claude Code shows installed skills
  to the model. The baseline prompt had no skills section.
- Scoring was done afterwards with `score.mjs` and `report.mjs`, exactly as `run.sh` does.
- "Review issues" counts include files of the starting app that already had no unit test (2–3 in round 1, 5–7 in round 2). The legacy app also starts with 2 logging warnings per run.
- For round 2 the unit-test baseline is 0 and the e2e baseline is 15 (`BASE_UNIT=0 BASE_E2E=15 node report.mjs ...`).
- No run was repeated or removed.

## Limits

- Agents are not deterministic. The December 2026 runs used 1 run per task and mode; use `RUNS=3` or more before drawing strong conclusions.
- The example app already shows good patterns, so the baseline is a strong one. The skills
  must add value on top of a clean codebase, not only on top of a messy one.
- The hidden tests check behavior, not code style. Style and structure show up in lint and
  review-issue counts.
- With `AGENT=none` (no changes), hidden tests mostly fail by design: the features do not exist yet.
