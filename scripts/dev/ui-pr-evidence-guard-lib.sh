#!/usr/bin/env bash
# Deny gh pr create for UI/UX branches unless the body has before/after screenshot evidence.
# Source this file; do not execute directly.

ui_pr_create_is_blocked() {
  local cmd="$1"
  local lower
  lower=$(printf '%s' "$cmd" | tr '[:upper:]' '[:lower:]')

  case "$lower" in
    *"gh pr create"*) ;;
    *) return 1 ;;
  esac

  if ! ui_pr_branch_has_ui_changes; then
    return 1
  fi

  local body
  body="$(ui_pr_extract_body "$cmd")"
  if ui_pr_body_has_screenshot_evidence "$body"; then
    return 1
  fi
  return 0
}

ui_pr_files_have_ui_changes() {
  awk '
    /\.test\.(ts|tsx)$/ { next }
    /\.md$/ { next }
    /^ui\/src\// { found=1 }
    /^ui\/index\.html$/ { found=1 }
    /^ui\/public\// { found=1 }
    END { exit found ? 0 : 1 }
  '
}

ui_pr_branch_has_ui_changes() {
  local root files
  root="$(git rev-parse --show-toplevel 2>/dev/null || true)"
  [[ -n "$root" ]] || return 1

  files="$(
    {
      git -C "$root" diff --name-only origin/develop...HEAD 2>/dev/null \
        || git -C "$root" diff --name-only develop...HEAD 2>/dev/null \
        || true
      git -C "$root" diff --name-only HEAD 2>/dev/null || true
      git -C "$root" diff --name-only --cached 2>/dev/null || true
      git -C "$root" ls-files --others --exclude-standard 2>/dev/null || true
    }
  )"
  [[ -n "$files" ]] || return 1

  printf '%s\n' "$files" | ui_pr_files_have_ui_changes
}

ui_pr_extract_body() {
  local cmd="$1"
  local body_file=""

  if [[ "$cmd" =~ --body-file[[:space:]]+([^[:space:]]+) ]]; then
    body_file="${BASH_REMATCH[1]}"
    body_file="${body_file%\"}"
    body_file="${body_file#\"}"
    body_file="${body_file%\'}"
    body_file="${body_file#\'}"
    if [[ -f "$body_file" ]]; then
      cat "$body_file"
      return 0
    fi
  fi

  local subst_re='--body[[:space:]]+"\$\('
  if [[ "$cmd" =~ $subst_re ]]; then
    printf '%s' "$cmd"
    return 0
  fi
  local dq_re='--body[[:space:]]+"([^"]*)"'
  if [[ "$cmd" =~ $dq_re ]]; then
    printf '%s' "${BASH_REMATCH[1]}"
    return 0
  fi
  local sq_re="--body[[:space:]]+'([^']*)'"
  if [[ "$cmd" =~ $sq_re ]]; then
    printf '%s' "${BASH_REMATCH[1]}"
    return 0
  fi
  local bare_re='--body[[:space:]]+([^[:space:]]+)'
  if [[ "$cmd" =~ $bare_re ]]; then
    printf '%s' "${BASH_REMATCH[1]}"
    return 0
  fi

  printf '%s' "$cmd"
}

# A PR whose diff touches ui/** but has no rendered difference can state
# `ui-evidence: N/A — <why>` instead of screenshots. Require a non-empty reason at the
# start of a body line; prose mentioning the marker does not exempt a PR.
ui_pr_body_has_ui_evidence_exemption() {
  local body="$1"
  # A fenced block is an example, not a declaration.
  awk '/^[[:space:]]*(```|~~~)/ { fenced = !fenced; next } !fenced' <<<"$body" |
    grep -Ei '^[[:space:]]*ui-evidence:[[:space:]]*n/a([[:space:]]*([-:.(]|–|—)[[:space:]]*|[[:space:]]+)[[:alnum:]]' >/dev/null
}

ui_pr_body_has_screenshot_evidence() {
  local body="$1"
  local lower
  lower=$(printf '%s' "$body" | tr '[:upper:]' '[:lower:]')

  if ui_pr_body_has_ui_evidence_exemption "$body"; then
    return 0
  fi
  [[ "$lower" == *"--fill"* && "$lower" != *"--body"* && "$lower" != *"--body-file"* ]] && return 1
  [[ "$lower" == *"before"* ]] || return 1
  [[ "$lower" == *"after"* ]] || return 1
  if [[ "$lower" == *"!["* ]] \
    || [[ "$lower" == *"<img"* ]] \
    || [[ "$lower" == *"agent-evidence"* ]] \
    || [[ "$lower" == *".local-evidence"* ]] \
    || [[ "$lower" == *".png"* ]] \
    || [[ "$lower" == *".webp"* ]] \
    || [[ "$lower" == *"githubusercontent.com"* ]]; then
    return 0
  fi
  return 1
}

ui_pr_evidence_block_reason() {
  cat <<'EOF'
Blocked: this branch changes UI/UX, so gh pr create needs before and after screenshots in the PR body.

Capture every changed surface at 375 and 1440 (plus 768 if tablet layout changed).
Store files with bun run evidence:path, upload the review set to an agent-evidence or agent-evidence-N release with room,
and put paired Before/After images in --body. gh pr create --fill is not enough.

Rule: .cursor/rules/ui-pr-screenshots.mdc
Skill: ui-pr-screenshots
EOF
}
