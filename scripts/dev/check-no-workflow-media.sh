#!/usr/bin/env bash
# Refuse tracked (or staged) binary QA media under docs/workflow/**.
# Screenshots and recordings belong in the local evidence store
# (scripts/dev/local-evidence.sh) or on an agent-evidence / agent-evidence-N release.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

MODE="${1:-tracked}" # tracked | staged

is_media() {
  case "$1" in
    *.png|*.jpg|*.jpeg|*.webp|*.gif|*.webm|*.mp4|*.mov|*.avi) return 0 ;;
    *) return 1 ;;
  esac
}

found=0
list_files() {
  if [[ "$MODE" == "staged" ]]; then
    git diff --cached --name-only --diff-filter=ACM
  else
    git ls-files 'docs/workflow'
  fi
}

while IFS= read -r f; do
  [[ -z "$f" ]] && continue
  [[ "$f" == docs/workflow/* ]] || continue
  if is_media "$f"; then
    echo "❌ check-no-workflow-media: do not track workflow media: $f"
    found=1
  fi
done < <(list_files)

if [[ "$found" -ne 0 ]]; then
  echo "   Keep copies with: bun run evidence:migrate"
  echo "   Drop from git with: bun run evidence:rm-tracked"
  echo "   Rule: .cursor/rules/local-evidence.mdc"
  exit 1
fi
