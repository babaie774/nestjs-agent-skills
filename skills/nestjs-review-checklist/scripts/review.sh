#!/usr/bin/env bash
# Run every automatic check before asking for review.
# Usage: bash review.sh [appDir=.]
# Set REVIEW_BASE to the target branch in CI (default HEAD = uncommitted changes), e.g. REVIEW_BASE=origin/main.
# Finds the other skills' scripts next to this skill folder.
# Every run appends its results to .review-stats/ (JSON lines), so you can see which rules keep
# firing: node <skills-dir>/nestjs-review-checklist/scripts/review-stats.mjs
# Set REVIEW_STATS_DIR to change the folder, or REVIEW_STATS=off to turn it off.
# Exit code 1 if any required check fails.

set -uo pipefail

APP_DIR="${1:-.}"
SKILLS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$APP_DIR" || exit 2

STATS_DIR="${REVIEW_STATS_DIR:-.review-stats}"
[ "${REVIEW_STATS:-on}" = "off" ] && STATS_DIR=""
[ -n "$STATS_DIR" ] && mkdir -p "$STATS_DIR"
NOW="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
COMMIT="$(git rev-parse --short HEAD 2>/dev/null || true)"

failed=()
run() {
  local name="$1"; shift
  local ok=true
  printf '\n== %s ==\n' "$name"
  if "$@"; then
    printf -- '-- %s: ok\n' "$name"
  else
    printf -- '-- %s: FAILED\n' "$name"
    failed+=("$name")
    ok=false
  fi
  if [ -n "$STATS_DIR" ]; then
    printf '{"time":"%s","commit":"%s","check":"%s","ok":%s}\n' "$NOW" "$COMMIT" "$name" "$ok" >> "$STATS_DIR/review.jsonl"
  fi
}

has_script() { node -e "process.exit(require('./package.json').scripts?.['$1'] ? 0 : 1)" 2>/dev/null; }

if has_script typecheck; then run "typecheck" npm run -s typecheck; else run "typecheck" npx tsc --noEmit; fi
has_script lint && run "lint" npm run -s lint
has_script test && run "unit tests" npm test --silent
[ -d src/modules ] && run "module boundaries" node "$SKILLS_DIR/nestjs-module-scaffolding/scripts/check-boundaries.mjs" src/modules
[ -d src/migrations ] && run "migrations" node "$SKILLS_DIR/typeorm-migrations/scripts/check-migration.mjs" src/migrations
[ -d prisma/migrations ] && run "prisma migrations" node "$SKILLS_DIR/prisma-migrations/scripts/check-prisma-migration.mjs" prisma/migrations
[ -d src ] && run "logging" node "$SKILLS_DIR/logging-observability/scripts/check-logging.mjs" src
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  run "public routes" node "$SKILLS_DIR/nestjs-auth-jwt-otp-rbac/scripts/check-public-routes.mjs" --base "${REVIEW_BASE:-HEAD}" \
    ${STATS_DIR:+--log "$STATS_DIR/public-routes.jsonl"} .
fi

printf '\n== test coverage report (info only) ==\n'
node "$SKILLS_DIR/nestjs-testing/scripts/find-untested.mjs" src test || true

printf '\n'
if [ ${#failed[@]} -gt 0 ]; then
  printf 'FAILED: %s\n' "${failed[*]}"
  exit 1
fi
printf 'All automatic checks passed. Now go through the manual checklist in SKILL.md.\n'
