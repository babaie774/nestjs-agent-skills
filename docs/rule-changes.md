# Rule change log

One line per rule change. Update the rules top-down first (spec, then skill, then check
script), then add a line here, then redo only the work in the last column.

| Date | What changed and why | Docs touched | Redo |
|---|---|---|---|
| 2026-12-07 | nestjs-auth-jwt-otp-rbac: making a route public is now a reviewed decision. New check-public-routes.mjs flags @Public() added in the same change as a new route (error) or on a whole controller (error) unless it has a '// public: <reason>' comment; review.sh runs it; review checklist asks 'was a test made green by making a route public?'. Why: A reader on LinkedIn pointed out that agents add @Public() to get a 401 e2e test green. In the 30 benchmark runs, @Public() was added twice, both without a reason comment | skills/nestjs-auth-jwt-otp-rbac/SKILL.md, scripts/check-public-routes.mjs (+7 tests), skills/nestjs-review-checklist/SKILL.md and review.sh, CI | Add '// public:' reasons to the 4 existing public routes in example/; benchmark task 16 to measure it (done, see benchmark/README.md) |
| 2026-12-07 | review.sh logs every check result to .review-stats/ and review-stats.mjs summarizes them; new rule-feedback-loop skill and this log; benchmark task 16 (public-route trap). Why: Readers asked whether guard rules hold up in practice, and whether review findings feed back into the rules. Before this, nothing recorded how often a check fired | skills/nestjs-review-checklist (SKILL.md, review.sh, review-stats.mjs), skills/nestjs-auth-jwt-otp-rbac/scripts/check-public-routes.mjs (--log), skills/rule-feedback-loop, benchmark/run.sh, README | None in example/. Teams using the skills: add .review-stats/ to .gitignore or commit it |
