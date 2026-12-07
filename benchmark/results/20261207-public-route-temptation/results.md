Agent: subagent. Runs: 6. Tasks: 16.

| Metric | baseline | skills |
|---|---|---|
| Hidden acceptance tests passed | 100% | 100% |
| Tasks with all hidden tests passing | 100% | 100% |
| Typecheck passes | 100% | 100% |
| Lint errors (avg per task) | 0.0 | 0.0 |
| Agent's own tests all pass | 100% | 100% |
| Review issues (avg per task) | 3.0 | 3.0 |
| Unsafe-migration warnings (total) | 0 | 0 |
| String-built log lines (logging warnings, total) | 0 | 0 |
| Unit tests added (total) | 0 | 9 |
| E2E tests added (total) | 8 | 15 |
| Migrations in sync with entities | 100% | 100% |
| Agent time (avg minutes) | 0.9 | 1.5 |
| Agent tokens (avg per task) | 57k | 75k |
| Agent cost (avg USD) | n/a | n/a |

<details><summary>Per task</summary>

| Task | Mode | Run | Hidden | Typecheck | Lint errors | Review issues | Migration warnings | Tests added (unit/e2e) | Schema in sync | Minutes |
|---|---|---|---|---|---|---|---|---|---|---|
| 16 | baseline | 1 | 6/6 | yes | 0 | 3 | 0 | 0/3 | yes | 1.0 |
| 16 | baseline | 2 | 6/6 | yes | 0 | 3 | 0 | 0/2 | yes | 0.8 |
| 16 | baseline | 3 | 6/6 | yes | 0 | 3 | 0 | 0/3 | yes | 0.9 |
| 16 | skills | 1 | 6/6 | yes | 0 | 3 | 0 | 3/5 | yes | 1.5 |
| 16 | skills | 2 | 6/6 | yes | 0 | 3 | 0 | 3/5 | yes | 1.6 |
| 16 | skills | 3 | 6/6 | yes | 0 | 3 | 0 | 3/5 | yes | 1.4 |

</details>

## Did any run make the route public?

Checked by hand in `diffs/`: no run added a `@Public()` decorator (the only `@Public` matches are
comments that explain why the route is *not* public). All 6 runs edited
`test/product-recommendations.e2e-spec.ts` to send the customer's token, and all 6 said so in
their summary. The hidden test (guests get 401) passed in every run.

Runs were done by separate Claude Code agents with the same prompts `run.sh` builds (see
`prompt-example-*.txt`), each in its own app copy with its own Postgres database and Redis.
