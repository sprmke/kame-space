#!/usr/bin/env bash
# Local UX / QA evidence store — screenshots, recordings, comparisons.
#
# Media must not enter git. Captures live in a durable folder OUTSIDE every
# worktree so branch switches, worktree remove, and `git clean` do not delete them.
#
# Usage:
#   bun run evidence:path                 # print the resolved root
#   bun run evidence:migrate              # copy tracked+local workflow media into the store
#   bun run evidence:rm-tracked           # git rm tracked workflow media (after migrate)
#   KAME_LOCAL_EVIDENCE_ROOT=/path …      # override the root
#
# Layout under the root (mirrors repo-relative paths):
#   <root>/docs/workflow/in-progress/public-pages-ux-review/comparisons/...
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

resolve_evidence_root() {
  if [[ -n "${KAME_LOCAL_EVIDENCE_ROOT:-}" ]]; then
    printf '%s\n' "$KAME_LOCAL_EVIDENCE_ROOT"
    return
  fi

  # Orca (and similar): each worktree is a sibling under one parent folder.
  # Put evidence next to those worktrees so branch/worktree switches never wipe it.
  parent="$(cd "$ROOT/.." && pwd)"
  if [[ "$ROOT" == *"/orca/workspaces/"* ]] || [[ -d "$parent/.local-evidence" ]]; then
    printf '%s\n' "$parent/.local-evidence"
    return
  fi

  # Fallback for a plain clone
  printf '%s\n' "${HOME}/.local/share/kame-space/evidence"
}

EVIDENCE_ROOT="$(resolve_evidence_root)"

MEDIA_GLOBS=(
  'docs/workflow/**/*.png'
  'docs/workflow/**/*.jpg'
  'docs/workflow/**/*.jpeg'
  'docs/workflow/**/*.webp'
  'docs/workflow/**/*.gif'
  'docs/workflow/**/*.webm'
  'docs/workflow/**/*.mp4'
)

is_media_path() {
  case "$1" in
    *.png|*.jpg|*.jpeg|*.webp|*.gif|*.webm|*.mp4) return 0 ;;
    *) return 1 ;;
  esac
}

cmd_path() {
  printf '%s\n' "$EVIDENCE_ROOT"
}

cmd_migrate() {
  mkdir -p "$EVIDENCE_ROOT"
  local count=0

  # Tracked media
  while IFS= read -r -d '' f; do
    mkdir -p "$EVIDENCE_ROOT/$(dirname "$f")"
    if [[ ! -f "$EVIDENCE_ROOT/$f" ]] || ! cmp -s "$f" "$EVIDENCE_ROOT/$f" 2>/dev/null; then
      cp -p "$f" "$EVIDENCE_ROOT/$f"
    fi
    count=$((count + 1))
  done < <(git ls-files -z "${MEDIA_GLOBS[@]}" 2>/dev/null || true)

  # Untracked / ignored media still on disk under docs/workflow
  if [[ -d docs/workflow ]]; then
    while IFS= read -r -d '' f; do
      rel="${f#./}"
      is_media_path "$rel" || continue
      mkdir -p "$EVIDENCE_ROOT/$(dirname "$rel")"
      if [[ ! -f "$EVIDENCE_ROOT/$rel" ]] || ! cmp -s "$rel" "$EVIDENCE_ROOT/$rel" 2>/dev/null; then
        cp -p "$rel" "$EVIDENCE_ROOT/$rel"
      fi
      count=$((count + 1))
    done < <(find docs/workflow \( -name '*.png' -o -name '*.jpg' -o -name '*.jpeg' -o -name '*.webp' -o -name '*.gif' -o -name '*.webm' -o -name '*.mp4' \) -print0 2>/dev/null || true)
  fi

  echo "local-evidence: synced media into $EVIDENCE_ROOT ($count path checks)"
}

cmd_rm_tracked() {
  local list
  list="$(git ls-files "${MEDIA_GLOBS[@]}" 2>/dev/null || true)"
  if [[ -z "$list" ]]; then
    echo "local-evidence: no tracked workflow media to remove"
    return 0
  fi
  # Ensure a copy exists before deleting from the worktree
  cmd_migrate
  # shellcheck disable=SC2086
  printf '%s\n' "$list" | git update-index --force-remove --stdin
  # Also remove from the working tree when still present
  while IFS= read -r f; do
    [[ -z "$f" ]] && continue
    rm -f "$f"
  done <<<"$list"
  echo "local-evidence: removed $(printf '%s\n' "$list" | wc -l | tr -d ' ') tracked media files from the index (copies kept under $EVIDENCE_ROOT)"
  echo "local-evidence: stage the deletions with: git add -u docs/workflow"
}

usage() {
  cat <<'EOF'
Usage: scripts/dev/local-evidence.sh <path|migrate|rm-tracked>

  path        Print the durable local evidence root
  migrate     Copy workflow screenshots/videos into that root
  rm-tracked  After migrate, drop tracked workflow media from git (keep local copies)

Override root with KAME_LOCAL_EVIDENCE_ROOT.
Rule: .cursor/rules/local-evidence.mdc
EOF
}

case "${1:-}" in
  path) cmd_path ;;
  migrate) cmd_migrate ;;
  rm-tracked) cmd_rm_tracked ;;
  *) usage; exit 1 ;;
esac
