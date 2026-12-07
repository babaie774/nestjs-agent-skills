---
name: rule-feedback-loop
description: Use when a review, a check script, a failing test or a human reviewer finds a gap that the skills or the project spec did not prevent. Fix the rule first (top-down), log one line in the rule change log, then redo only the work that line lists.
---

# Rule feedback loop: fix the rule, then the code

> `<skills-dir>` is the folder where these skills are installed: `.claude/skills` for Claude Code, `.agents/skills` for Codex.

A review finding is two things: a bug in this change, and a hole in the rules that let it
happen. If you only fix the code, the next change has the same hole. So when a gap is found,
**update the rules first, log it in one line, then redo only what that line says**.

## When to use

- A check script (`review.sh`, `check-public-routes.mjs`, `check-migration.mjs`, ...) fails on
  something the skill text did not warn about.
- A human reviewer catches something an agent did (for example a route that ended up public).
- You find that two rules conflict, or a rule is wrong for this project.

Not every finding is a rule gap. A typo or a one-off logic bug: just fix it. Ask: *"Would the
next agent, reading the same rules, make the same mistake?"* If yes, it is a rule gap.

## Steps

1. **Name the gap in one sentence.** What happened, and which rule should have stopped it.
2. **Update top-down.** Start at the highest document that is wrong and go down:
   1. The requirement or spec (for example `docs/spec.md`, an ADR), and how it is verified.
   2. The decisions and assumptions that depend on it.
   3. The skill rule (`<skills-dir>/<skill>/SKILL.md`): add the rule and one short "why".
   4. The check script, if the gap can be found by a machine, plus a test for the script.
   5. The plan, tasks or tickets that depend on it.
3. **Log one line** in the rule change log (default `docs/rule-changes.md`):

   ```bash
   node <skills-dir>/rule-feedback-loop/scripts/log-rule-change.mjs \
     --what "Flag @Public() added with a new route" \
     --why "Agent made a route public to get a 401 e2e test green" \
     --touched "nestjs-auth-jwt-otp-rbac/SKILL.md, check-public-routes.mjs, review.sh" \
     --redo "Re-run review on open branches that add routes; add reason comments to existing @Public()"
   ```

   One line = one change. Columns: date, what changed and why, docs touched, work to redo.
4. **Redo only what the line lists.** Do not rewrite unrelated code "while you are there".
   When each item is done, re-run `review.sh`.
5. **Mention the line in the PR description**, so the reviewer sees the rule change and the code
   change together.

## Rules

- The log is append-only. To undo a rule, add a new line that reverts it and says why.
- Keep "what" and "why" short and concrete. "Improve auth" is not a log line.
- "Redo" lists real things: files, routes, tickets, branches. "None" is fine when nothing
  shipped with the gap.
- If the check script can catch the gap, add it to the script. A rule that only lives in
  prose will be missed again.
- Check scripts that log their results (`.review-stats/*.jsonl`, see
  `nestjs-review-checklist`) show if a rule still fires after the change. A rule that keeps
  firing means the prose is not working: make the skill text clearer or move the rule earlier.

## Checklist

- [ ] Gap named in one sentence
- [ ] Highest wrong document updated first, then the ones below it
- [ ] Machine check added or updated where possible, with a test
- [ ] One line added to the rule change log
- [ ] Only the listed work redone; review passes
