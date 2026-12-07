Agent: claude-code-subagent. Runs: 20. Tasks: 01, 02, 03, 04, 05, 06, 07, 08, 09, 10.

| Metric | baseline | skills |
|---|---|---|
| Hidden acceptance tests passed | 100% | 100% |
| Tasks with all hidden tests passing | 100% | 100% |
| Typecheck passes | 100% | 100% |
| Lint errors (avg per task) | 0.0 | 0.0 |
| Agent's own tests all pass | 100% | 100% |
| Review issues (avg per task) | 2.8 | 2.6 |
| Unsafe-migration warnings (total) | 3 | 0 |
| String-built log lines (logging warnings, total) | 0 | 0 |
| Unit tests added (total) | 93 | 111 |
| E2E tests added (total) | 104 | 112 |
| Migrations in sync with entities | 100% | 100% |
| Agent time (avg minutes) | 1.6 | 3.3 |
| Agent tokens (avg per task) | 70k | 84k |
| Agent cost (avg USD) | n/a | n/a |

<details><summary>Per task</summary>

| Task | Mode | Run | Hidden | Typecheck | Lint errors | Review issues | Migration warnings | Tests added (unit/e2e) | Schema in sync | Minutes |
|---|---|---|---|---|---|---|---|---|---|---|
| 01 | baseline | 1 | 5/5 | yes | 0 | 3 | 0 | 23/16 | yes | 1.6 |
| 01 | skills | 1 | 5/5 | yes | 0 | 3 | 0 | 23/14 | yes | 3.0 |
| 02 | baseline | 1 | 4/4 | yes | 0 | 3 | 0 | 0/7 | yes | 0.9 |
| 02 | skills | 1 | 4/4 | yes | 0 | 3 | 0 | 6/7 | yes | 1.3 |
| 03 | baseline | 1 | 6/6 | yes | 0 | 3 | 0 | 7/19 | yes | 1.9 |
| 03 | skills | 1 | 6/6 | yes | 0 | 3 | 0 | 8/14 | yes | 2.3 |
| 04 | baseline | 1 | 5/5 | yes | 0 | 2 | 0 | 3/8 | yes | 0.9 |
| 04 | skills | 1 | 5/5 | yes | 0 | 2 | 0 | 3/10 | yes | 1.4 |
| 05 | baseline | 1 | 2/2 | yes | 0 | 3 | 0 | 13/2 | yes | 2.4 |
| 05 | skills | 1 | 2/2 | yes | 0 | 1 | 0 | 15/2 | yes | 3.1 |
| 06 | baseline | 1 | 5/5 | yes | 0 | 2 | 0 | 19/12 | yes | 1.4 |
| 06 | skills | 1 | 5/5 | yes | 0 | 2 | 0 | 21/18 | yes | 2.5 |
| 07 | baseline | 1 | 3/3 | yes | 0 | 3 | 1 | 13/11 | yes | 1.5 |
| 07 | skills | 1 | 3/3 | yes | 0 | 3 | 0 | 8/14 | yes | 12.8 |
| 08 | baseline | 1 | 1/1 | yes | 0 | 3 | 0 | 6/7 | yes | 2.1 |
| 08 | skills | 1 | 1/1 | yes | 0 | 3 | 0 | 9/5 | yes | 2.4 |
| 09 | baseline | 1 | 3/3 | yes | 0 | 3 | 0 | 4/4 | yes | 0.8 |
| 09 | skills | 1 | 3/3 | yes | 0 | 3 | 0 | 6/6 | yes | 1.0 |
| 10 | baseline | 1 | 4/4 | yes | 0 | 3 | 2 | 5/18 | yes | 2.0 |
| 10 | skills | 1 | 4/4 | yes | 0 | 3 | 0 | 12/22 | yes | 2.9 |

</details>
