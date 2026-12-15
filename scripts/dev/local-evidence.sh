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
# Different captures at the same path are kept under `<root>/.conflicts/` by
# content hash instead of overwriting the first copy.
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

# Copy one repo-relative media file into the durable store. Identical bytes are
# idempotent. A different capture at the same repo-relative path (e.g. another
# worktree) is kept next to the original under `.conflicts/`, keyed by content
# hash, so no capture is ever overwritten.
sync_media_file() {
  local rel="$1"
  local src="$ROOT/$rel"
  local target="$EVIDENCE_ROOT/$rel"
  [[ -f "$src" ]] || return 0

  if [[ ! -f "$target" ]]; then
    mkdir -p "$(dirname "$target")"
    cp -p "$src" "$target"
    return 0
  fi

  if cmp -s "$src" "$target"; then
    return 0
  fi

  local hash
  hash="$(shasum -a 256 "$src" | awk '{print substr($1, 1, 12)}')"
  local conflict="$EVIDENCE_ROOT/.conflicts/$rel.$hash"
  mkdir -p "$(dirname "$conflict")"
  if [[ ! -f "$conflict" ]] || ! cmp -s "$src" "$conflict"; then
    cp -p "$src" "$conflict"
  fi
}

media_is_preserved() {
  local rel="$1"
  local src="$ROOT/$rel"
  if [[ -f "$EVIDENCE_ROOT/$rel" ]] && cmp -s "$src" "$EVIDENCE_ROOT/$rel"; then
    return 0
  fi
  local hash conflict
  hash="$(shasum -a 256 "$src" | awk '{print substr($1, 1, 12)}')"
  conflict="$EVIDENCE_ROOT/.conflicts/$rel.$hash"
  [[ -f "$conflict" ]] && cmp -s "$src" "$conflict"
}

cmd_migrate() {
  mkdir -p "$EVIDENCE_ROOT"
  local count=0

  # Tracked media
  while IFS= read -r -d '' f; do
    sync_media_file "$f"
    count=$((count + 1))
  done < <(git ls-files -z "${MEDIA_GLOBS[@]}" 2>/dev/null || true)

  # Untracked / ignored media still on disk under docs/workflow
  if [[ -d docs/workflow ]]; then
    while IFS= read -r -d '' f; do
      rel="${f#./}"
      is_media_path "$rel" || continue
      sync_media_file "$rel"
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
  # Staged bytes must match the working tree before we drop the index entry;
  # otherwise `cmd_migrate` would only save the working-tree version and the
  # staged blob would be lost. Refuse the whole run before touching the index.
  while IFS= read -r f; do
    [[ -z "$f" ]] && continue
    if [[ ! -f "$f" ]] || ! git diff --quiet -- "$f" 2>/dev/null; then
      echo "local-evidence: staged and working-tree bytes differ for $f" >&2
      echo "local-evidence: stage or restore the file, then re-run evidence:rm-tracked" >&2
      return 1
    fi
  done <<<"$list"

  # Ensure a copy of every file exists before deleting it from the worktree
  cmd_migrate

  while IFS= read -r f; do
    [[ -z "$f" ]] && continue
    if ! media_is_preserved "$f"; then
      echo "local-evidence: could not verify a durable copy of $f" >&2
      return 1
    fi
  done <<<"$list"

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
