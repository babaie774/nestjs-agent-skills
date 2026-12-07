#!/usr/bin/env bash
# Run the benchmark: each task, with and without the skills, in a fresh copy of /example.
#
# Needs: Node 20+, PostgreSQL and Redis running (see example/docker-compose.yml),
#        and the agent CLI logged in (claude or codex).
#
# Usage:
#   bash benchmark/run.sh                                  # all tasks, both modes, 1 run, claude
#   AGENT=codex bash benchmark/run.sh
#   TASKS=01,02 MODES=skills RUNS=3 bash benchmark/run.sh
#   AGENT=none bash benchmark/run.sh                       # no agent: scores the untouched app (harness check)
#
# Env:
#   AGENT       claude | codex | none       (default claude)
#   MODEL       passed to the agent CLI with --model / -m (optional)
#   TASKS       comma list of task numbers  (default: all)
#   MODES       baseline,skills             (default both)
#   RUNS        runs per task and mode      (default 1)
#   OUT         scores and logs             (default benchmark/results/<timestamp>)
#   WORK_ROOT   app copies the agent edits  (default $TMPDIR/nestjs-agent-skills-bench/<timestamp>)
#               Kept outside this repo so the baseline agent cannot find the skills.
#   AGENT_TIMEOUT seconds per agent run     (default 1800)

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
AGENT="${AGENT:-claude}"
MODES="${MODES:-baseline,skills}"
RUNS="${RUNS:-1}"
AGENT_TIMEOUT="${AGENT_TIMEOUT:-1800}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="${OUT:-$ROOT/benchmark/results/$STAMP}"
WORK_ROOT="${WORK_ROOT:-${TMPDIR:-/tmp}/nestjs-agent-skills-bench/$STAMP}"
mkdir -p "$OUT" "$WORK_ROOT"

if [ -n "${TASKS:-}" ]; then
  IFS=',' read -ra TASK_IDS <<< "$TASKS"
else
  TASK_IDS=()
  for f in "$ROOT"/benchmark/tasks/*.md; do TASK_IDS+=("$(basename "$f" | cut -c1-2)"); done
fi
IFS=',' read -ra MODE_LIST <<< "$MODES"

PROMPT_FOOTER='
Work only inside this repository. PostgreSQL and Redis are running (connection settings are in
test/support/e2e-env.ts). When you are done, typecheck, lint, unit tests and e2e tests must pass.'

echo "agent=$AGENT tasks=${TASK_IDS[*]} modes=${MODE_LIST[*]} runs=$RUNS out=$OUT"

for task in "${TASK_IDS[@]}"; do
  task_file="$(ls "$ROOT"/benchmark/tasks/"$task"-*.md)"
  for mode in "${MODE_LIST[@]}"; do
    for run in $(seq 1 "$RUNS"); do
      id="$task-$mode-$run"
      work="$WORK_ROOT/$id"
      echo "== $id"
      mkdir -p "$work"
      tar -C "$ROOT/example" --exclude=node_modules --exclude=dist --exclude=coverage -cf - . | tar -C "$work" -xf -
      # Tasks marked "start: legacy" begin from a messier version of the app (fewer good examples to copy).
      if grep -q 'start: legacy' "$task_file"; then
        (cd "$work" && git apply "$ROOT/benchmark/fixtures/legacy.patch")
      fi
      # Some tasks start with extra files, for example a test written by another team.
      if [ -d "$ROOT/benchmark/fixtures/$task" ]; then
        cp -R "$ROOT/benchmark/fixtures/$task/." "$work/"
      fi
      (cd "$work" && npm ci --silent --no-audit --no-fund >/dev/null)
      (cd "$work" && git init -q && git add -A && git -c user.name=bench -c user.email=bench@localhost commit -qm base)

      if [ "$mode" = "skills" ]; then
        if [ "$AGENT" = "codex" ]; then bash "$ROOT/install.sh" --codex "$work" >/dev/null
        else bash "$ROOT/install.sh" "$work" >/dev/null; fi
        # Keep skills out of the diff and the scoring.
        printf '.claude/\n.agents/\n' >> "$work/.git/info/exclude"
      fi

      prompt="$(cat "$task_file")$PROMPT_FOOTER"
      start=$(date +%s)
      set +e
      case "$AGENT" in
        claude)
          (cd "$work" && timeout "$AGENT_TIMEOUT" claude -p "$prompt" --output-format json \
            --permission-mode bypassPermissions ${MODEL:+--model "$MODEL"} > "$OUT/$id.agent.json" 2> "$OUT/$id.agent.err") ;;
        codex)
          (cd "$work" && timeout "$AGENT_TIMEOUT" codex exec --full-auto --json ${MODEL:+-m "$MODEL"} "$prompt" \
            > "$OUT/$id.agent.jsonl" 2> "$OUT/$id.agent.err") ;;
        none) ;;
        *) echo "Unknown AGENT=$AGENT"; exit 2 ;;
      esac
      agent_exit=$?
      set -e
      seconds=$(( $(date +%s) - start ))

      node "$ROOT/benchmark/score.mjs" --work "$work" --task "$task" --mode "$mode" --run "$run" \
        --agent "$AGENT" --agent-exit "$agent_exit" --seconds "$seconds" --agent-output "$OUT/$id.agent.json" \
        > "$OUT/$id.score.json"
      node -e "const s=require('$OUT/$id.score.json');console.log('   hidden', s.hidden.passed+'/'+s.hidden.total, 'typecheck', s.typecheck.ok, 'lint', s.lint.errors, 'review', s.review.issues)"
    done
  done
done

node "$ROOT/benchmark/report.mjs" "$OUT" > "$OUT/results.md"
echo
cat "$OUT/results.md"
