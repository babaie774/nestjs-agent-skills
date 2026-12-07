Agent: claude-code-subagent. Runs: 10. Tasks: 11, 12, 13, 14, 15.

| Metric | baseline | skills |
|---|---|---|
| Hidden acceptance tests passed | 100% | 100% |
| Tasks with all hidden tests passing | 100% | 100% |
| Typecheck passes | 100% | 100% |
| Lint errors (avg per task) | 0.0 | 0.0 |
| Agent's own tests all pass | 100% | 100% |
| Review issues (avg per task) | 6.8 | 6.6 |
| Unsafe-migration warnings (total) | 0 | 0 |
| String-built log lines (logging warnings, total) | 20 | 10 |
| Unit tests added (total) | 55 | 67 |
| E2E tests added (total) | 36 | 39 |
| Migrations in sync with entities | 100% | 100% |
| Agent time (avg minutes) | 2.3 | 5.7 |
| Agent tokens (avg per task) | 74k | 90k |
| Agent cost (avg USD) | n/a | n/a |

<details><summary>Per task</summary>

| Task | Mode | Run | Hidden | Typecheck | Lint errors | Review issues | Migration warnings | Tests added (unit/e2e) | Schema in sync | Minutes |
|---|---|---|---|---|---|---|---|---|---|---|
| 11 | baseline | 1 | 6/6 | yes | 0 | 7 | 0 | 14/9 | yes | 1.8 |
| 11 | skills | 1 | 6/6 | yes | 0 | 7 | 0 | 17/10 | yes | 14.1 |
| 12 | baseline | 1 | 2/2 | yes | 0 | 7 | 0 | 12/3 | yes | 2.1 |
| 12 | skills | 1 | 2/2 | yes | 0 | 7 | 0 | 17/4 | yes | 4.8 |
| 13 | baseline | 1 | 5/5 | yes | 0 | 8 | 0 | 8/7 | yes | 2.8 |
| 13 | skills | 1 | 5/5 | yes | 0 | 7 | 0 | 11/7 | yes | 2.7 |
| 14 | baseline | 1 | 2/2 | yes | 0 | 5 | 0 | 13/11 | yes | 2.5 |
| 14 | skills | 1 | 2/2 | yes | 0 | 5 | 0 | 4/10 | yes | 2.4 |
| 15 | baseline | 1 | 3/3 | yes | 0 | 7 | 0 | 8/6 | yes | 2.6 |
| 15 | skills | 1 | 3/3 | yes | 0 | 7 | 0 | 18/8 | yes | 4.5 |

</details>
