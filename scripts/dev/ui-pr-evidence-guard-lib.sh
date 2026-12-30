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

  local inline_body_open='--body([[:space:]]+|=)\$?["'\'']'
  if [[ "$cmd" =~ $inline_body_open ]]; then
    cmd="${cmd#*"${BASH_REMATCH[0]}"}"
  fi

  printf '%s' "$cmd"
}

# Passes when an image link sits under a Before label and another under an After label (a heading,
# a "Before:" line, or a table row or column), or a "ui-evidence: N/A" line gives a reason.
# HTML comments and code blocks do not render, so nothing inside them counts. POSIX awk only.
ui_pr_body_has_screenshot_evidence() {
  printf '%s\n' "$1" | awk '
    function has_image(s) {
      return s ~ /!\[[^]]*\]\(<?https?:\/\// ||
        s ~ /<img[^>]*[[:space:]]src=["\047]?https?:\/\// ||
        s ~ /https?:\/\/[^][:space:])<>"\047|]+\.(png|jpg|jpeg|webp|gif)([^a-z0-9_\/-]|$)/
    }

    function label_of(s, strong,    word, rest) {
      gsub(/<[^>]*>/, "", s)
      sub(/^([[:space:]#>*_+-]|[0-9]+\. |\[[ x]?\]|\[)+/, "", s)
      if (s ~ /^before/) word = "before"
      else if (s ~ /^after/) word = "after"
      else return ""
      rest = substr(s, length(word) + 1)
      if (rest ~ /^[a-z0-9_]/) return ""
      if (rest ~ /^[*_:[:space:]]*(\/|&|\+|and |→|->)[*_[:space:]]*(before|after)/) return "both"
      if (!strong && rest ~ /^[[:space:]]*[a-z]/) return ""
      return word
    }

    function note(side) {
      if (side == "before") before = 1
      if (side == "after") after = 1
    }

    {
      sub(/\r$/, "")
      line = tolower($0)
      if (line ~ /^[[:space:]]*(```|~~~)/) { code = !code; next }
      if (code) next
      gsub(/`[^`]*`/, "`code`", line)

      shown = ""
      while (line != "") {
        if (comment) {
          i = index(line, "-->")
          if (!i) break
          line = substr(line, i + 3)
          comment = 0
        } else {
          i = index(line, "<!--")
          if (!i) { shown = shown line; break }
          shown = shown substr(line, 1, i - 1)
          line = substr(line, i + 4)
          comment = 1
        }
      }
      line = shown

      plain = tolower($0)
      sub(/^([[:space:]>*_`#+-]|\[[ x]?\])+/, "", plain)
      if (line != "" && plain ~ /^ui-evidence:[*_[:space:]]*n\/a[*_]*([[:space:]]*([:.,;(-]|–|—)|[[:space:]])[[:space:]]*[a-z0-9]/) exempt = 1

      if (line ~ /^[[:space:]]*\|/) {
        n = split(line, cell, "|")
        images = 0
        for (i = 1; i <= n; i++) if (has_image(cell[i])) images = 1
        row = ""
        for (i = 1; i <= n; i++) {
          side = label_of(cell[i], 1)
          if (has_image(cell[i])) {
            if (side == "") side = row
            if (side == "") side = column[i]
            if (side == "") side = section
            note(side)
          } else if (side != "") {
            row = side
            if (!images) column[i] = side
          }
        }
        next
      }
      split("", column)

      level = 0
      if (match(line, /^[[:space:]]*#+ /)) { head = substr(line, 1, RLENGTH); level = gsub(/#/, "", head) }
      start = line
      sub(/^([[:space:]>+-]|\[[ x]?\])+/, "", start)
      side = label_of(line, level || start ~ /^(\*\*|__)/)
      if (side != "") {
        section = (side == "both" ? "" : side)
        depth = level ? level : 7
      } else if (level && level <= depth) {
        section = ""
      }
      if (has_image(line)) note(section)
    }

    END { exit (exempt || (before && after)) ? 0 : 1 }
  '
}

ui_pr_evidence_block_reason() {
  cat <<'EOF'
Blocked: this branch changes UI/UX, so the PR body needs before and after screenshots.

Needed: at least one image link (a web address) under a "Before" heading, label or table column, and one
under "After". The words or file names alone do not count.
If nothing renders differently, write this line with a reason instead: ui-evidence: N/A, <why>

Capture every changed surface at 375 and 1440 (plus 768 if tablet layout changed).
Store files with bun run evidence:path, upload the review set to the agent-evidence release,
and put paired Before/After images in the body. gh pr create --fill is not enough.

Rule: .cursor/rules/ui-pr-screenshots.mdc
Skill: ui-pr-screenshots
EOF
}
