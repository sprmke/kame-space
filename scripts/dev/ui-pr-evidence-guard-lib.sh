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

  cmd="${cmd#*gh pr create}"
  local inline_body_open='[[:space:]](--body|-b)([[:space:]]+|=)\$?["'\'']'
  if [[ "$cmd" =~ $inline_body_open ]]; then
    local opening="${BASH_REMATCH[0]}" newline=$'\n'
    cmd="${cmd#*"$opening"}"
    if [[ "$opening" == *\$\' ]]; then
      cmd="${cmd//\\n/$newline}"
    fi
  fi

  printf '%s' "$cmd"
}

# Passes when an image link sits under a Before label and a different one under an After label (a
# heading, a "Before:" line, or a table row or column), or a "ui-evidence: N/A" line gives a reason.
# HTML comments and code do not render, so nothing inside them counts. POSIX awk only.
ui_pr_body_has_screenshot_evidence() {
  printf '%s\n' "$1" | awk '
    # Records every complete image link in s under side and returns how many it saw.
    function images(s, side,    rest, url, count) {
      rest = s
      while (match(rest, /!\[[^]]*\]\(<?https?:\/\/[^()<>[:space:]]+>?([[:space:]]+"[^"]*")?\)/)) {
        url = substr(rest, RSTART, RLENGTH)
        rest = substr(rest, RSTART + RLENGTH)
        sub(/^!\[[^]]*\]\(<?/, "", url)
        sub(/[>)[:space:]].*$/, "", url)
        count += record(side, url)
      }
      rest = s
      while (match(rest, /<img[^<>]*[[:space:]]src=["\047]?https?:\/\/[^"\047<>[:space:]]+[^<>]*>/)) {
        url = substr(rest, RSTART, RLENGTH)
        rest = substr(rest, RSTART + RLENGTH)
        sub(/^.*[[:space:]]src=["\047]?/, "", url)
        sub(/["\047>[:space:]].*$/, "", url)
        count += record(side, url)
      }
      rest = s
      while (match(rest, /https?:\/\/[^][:space:]()<>"\047|]+/)) {
        url = substr(rest, RSTART, RLENGTH)
        rest = substr(rest, RSTART + RLENGTH)
        sub(/[.,;:!*_~]+$/, "", url)
        if (url ~ /\.(png|jpg|jpeg|webp|gif)([?#].*)?$/) count += record(side, url)
      }
      return count
    }

    function record(side, url) {
      if (side == "before") before[url] = 1
      if (side == "after") after[url] = 1
      return 1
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
      if (!strong && rest ~ /^[,;]?[[:space:]]*[a-z]/) return ""
      return word
    }

    function without_comments(s,    shown, i) {
      while (s != "") {
        if (comment) {
          i = index(s, "-->")
          if (!i) break
          s = substr(s, i + 3)
          comment = 0
        } else {
          i = index(s, "<!--")
          if (!i) { shown = shown s; break }
          shown = shown substr(s, 1, i - 1)
          s = substr(s, i + 4)
          comment = 1
        }
      }
      return shown
    }

    {
      sub(/\r$/, "")
      line = tolower($0)

      if (fence != "") {
        if (match(line, /^[[:space:]]*(```+|~~~+)[[:space:]]*$/)) {
          gsub(/[[:space:]]/, "", line)
          if (index(line, fence) == 1) fence = ""
        }
        next
      }
      if (!comment && line !~ /^[[:space:]]*```+[^`]*`/ && match(line, /^[[:space:]]*(```+|~~~+)/)) {
        fence = substr(line, RSTART, RLENGTH)
        sub(/^[[:space:]]+/, "", fence)
        next
      }

      indented = line ~ /^(    |\t)/
      if (line ~ /^[[:space:]]*$/) { blank = 1; next }
      if (indented && !comment && !list && (blank || indented_code)) { indented_code = 1; next }
      indented_code = 0
      blank = 0
      if (line ~ /^[[:space:]]*([-*+]|[0-9]+\.)[[:space:]]/) list = 1
      else if (!indented) list = 0

      if (line ~ /^[[:space:]>*_#+-]*`ui-evidence:[^`]*`[[:space:]]*$/) gsub(/`/, "", line)
      gsub(/`[^`]*`/, "code", line)
      line = without_comments(line)
      if (line == "") next

      plain = line
      sub(/^([[:space:]>*_#+-]|\[[ x]?\])+/, "", plain)
      if (plain ~ /^ui-evidence:[*_[:space:]]*n\/a[*_]*([[:space:]]*([:.,;(-]|–|—)|[[:space:]])[[:space:]]*[a-z0-9]/) exempt = 1

      if (line ~ /^[[:space:]]*\|/) {
        n = split(line, cell, "|")
        pictures = 0
        for (i = 1; i <= n; i++) pictures += images(cell[i], "")
        row = ""
        for (i = 1; i <= n; i++) {
          side = label_of(cell[i], 1)
          under = side
          if (under == "") under = row
          if (under == "") under = column[i]
          if (under == "") under = section
          if (!images(cell[i], under) && side != "") {
            row = side
            if (!pictures) column[i] = side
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
      images(line, section)
    }

    END {
      for (b in before) for (a in after) if (a != b) paired = 1
      exit (exempt || paired) ? 0 : 1
    }
  '
}

ui_pr_evidence_block_reason() {
  cat <<'EOF'
Blocked: this branch changes UI/UX, so the PR body needs before and after screenshots.

Needed: at least one image link (a web address) under a "Before" heading, label or table column, and a
different one under "After". The words or file names alone do not count.
If nothing renders differently, or a new page has no before screen, add this line with a reason:
ui-evidence: N/A, <why>

Capture every changed surface at 375 and 1440 (plus 768 if tablet layout changed).
Store files with bun run evidence:path, upload the review set to the agent-evidence release,
and put paired Before/After images in the body. gh pr create --fill is not enough.

Rule: .cursor/rules/ui-pr-screenshots.mdc
Skill: ui-pr-screenshots
EOF
}
