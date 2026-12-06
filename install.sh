#!/usr/bin/env bash
# Copy the skills into a project.
# Usage:
#   bash install.sh [project-dir]           # Claude Code: <project>/.claude/skills
#   bash install.sh --codex [project-dir]   # Codex:       <project>/.agents/skills
#   bash install.sh --user                  # Claude Code, for all projects: ~/.claude/skills
# Existing skills with the same name are replaced.

set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/skills"
SUBDIR=".claude/skills"
BASE="."

for arg in "$@"; do
  case "$arg" in
    --codex) SUBDIR=".agents/skills" ;;
    --user) BASE="$HOME" ;;
    -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
    *) BASE="$arg" ;;
  esac
done

DEST="$BASE/$SUBDIR"
mkdir -p "$DEST"
for skill in "$SRC"/*/; do
  name="$(basename "$skill")"
  rm -rf "${DEST:?}/$name"
  cp -R "$skill" "$DEST/$name"
  echo "installed $name"
done
echo "Done: $(ls "$SRC" | wc -l | tr -d ' ') skills in $DEST"
