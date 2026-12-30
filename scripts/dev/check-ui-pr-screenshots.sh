#!/usr/bin/env bash
# Fail a UI/UX pull request whose body has no before/after screenshot evidence.
# Runs in GitHub Actions on pull_request. Locally: pass --self-test.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=scripts/dev/ui-pr-evidence-guard-lib.sh
source "$ROOT/scripts/dev/ui-pr-evidence-guard-lib.sh"

expect_body() {
  local want="$1" name="$2" got=fail
  if ui_pr_body_has_screenshot_evidence "$3"; then got=pass; fi
  if [[ "$got" != "$want" ]]; then
    echo "FAIL: $name should $want"
    fail=1
  fi
}

self_test() {
  local fail=0
  if printf '%s\n' 'ui/src/App.tsx' | ui_pr_files_have_ui_changes; then
    :
  else
    echo "FAIL: ui/src should count as a UI change"
    fail=1
  fi
  if printf '%s\n' 'docs/README.md' 'ui/src/App.test.ts' | ui_pr_files_have_ui_changes; then
    echo "FAIL: docs and tests should not count as a UI change"
    fail=1
  fi
  if ui_pr_body_has_screenshot_evidence $'## Screenshots\n**Before:** ![](https://example.com/before.png)\n**After:** ![](https://example.com/after.png)'; then
    :
  else
    echo "FAIL: paired Before/After images should pass"
    fail=1
  fi
  if ui_pr_body_has_screenshot_evidence $'## Summary\nNo shots'; then
    echo "FAIL: a body with no screenshots should fail"
    fail=1
  fi
  local b='![](https://example.com/b.png)' a='![](https://example.com/a.png)' f='```'
  local upload_b='<img width="375" alt="shot" src="https://github.com/user-attachments/assets/0f1e2d3c" />'
  local upload_a='<img width="375" alt="shot" src="https://github.com/user-attachments/assets/4b5a6978" />'
  local base=https://github.com/o/r/releases/download/agent-evidence
  local pair="**Before:** $b"$'\n'"**After:** $a"
  expect_body fail "only the words, no image" 'Before and after: see before.png and after.png'
  expect_body fail "labels with file names, no image" $'**Before:** before.png\n**After:** after.png'
  expect_body fail "local paths are not image links" $'**Before:** ![](.local-evidence/b.png)\n**After:** ![](.local-evidence/a.png)'
  expect_body fail "unfinished image markers" $'**Before:** ![](https://\n**After:** ![](https://'
  expect_body fail "unfinished img tags" $'**Before:** <img src="https://\n**After:** <img src="https://'
  expect_body fail "one image used for both" "**Before:** $b"$'\n'"**After:** $b"
  expect_body fail "no After image" "**Before:** $b"$'\n**After:**'
  expect_body fail "no Before image" $'**Before:**\n**After:** '"$a"
  expect_body fail "both images under After" $'**Before:**\n**After:**\n'"$b"$'\n'"$a"
  expect_body fail "a later section does not belong to After" "## Before"$'\n'"$b"$'\n## After\n## Notes\n'"$a"
  expect_body fail "a sentence starting with a label word" "Before this change it broke."$'\n'"$b"$'\nAfter the fix it works.\n'"$a"
  expect_body fail "a label word followed by a comma" "Before, it broke."$'\n'"$b"$'\nAfter, it works.\n'"$a"
  expect_body fail "one image under a shared Before and After title" "## Before → After"$'\n'"$b"
  expect_body fail "images inside an HTML comment" $'<!--\n'"$pair"$'\n-->\nBefore and after to follow'
  expect_body fail "images inside a code block" "$f"$'\n'"$pair"$'\n'"$f"
  expect_body fail "a tilde line does not close a backtick block" "$f"$'\n~~~\n'"$pair"$'\n'"$f"
  expect_body fail "a shorter fence does not close a longer one" "\`$f"$'\n'"$f"$'\n'"$pair"$'\n'"\`$f"
  expect_body fail "images in an indented code block" $'Example:\n\n    **Before:** '"$b"$'\n    **After:** '"$a"
  expect_body fail "images in inline code" "**Before:** \`$b\`"$'\n'"**After:** \`$a\`"
  expect_body fail "the untouched PR template" "$(cat "$ROOT/.github/PULL_REQUEST_TEMPLATE.md")"
  expect_body pass "paired labels" "$pair"
  expect_body pass "images indented under a list" $'- **Before:**\n\n    '"$b"$'\n- **After:**\n\n    '"$a"
  expect_body pass "images after a closed code block" "$f"$'sh\nbun test\n'"$f"$'\n'"$pair"
  expect_body pass "a one-line triple backtick span" "$f bun test $f"$'\n'"$pair"
  expect_body pass "images after a comment with an indented end" $'<!--\n\n    -->\n'"$pair"
  expect_body pass "heading sections with sub-headings" $'## Before\n### 375\n'"$b"$'\n## After\n### 375\n'"$a"
  expect_body pass "st-agent evidence table" "| Page (width) | Before | After |"$'\n| --- | --- | --- |\n| home (375px) | '"$b | $a |"
  expect_body pass "Before and After as table rows" "| Before | $b |"$'\n| After | '"$a |"
  expect_body pass "bare release asset links" "Before: $base/b.png"$'\n'"After: $base/a.webp."
  expect_body pass "pasted GitHub uploads" $'Before (375):\n'"$upload_b"$'\nAfter (375):\n'"$upload_a"
  expect_body pass "CRLF line endings" $'## Before\r\n\r\n'"$b"$'\r\n## After\r\n\r\n'"$a"$'\r\n'
  expect_body pass "N/A with a reason" 'ui-evidence: N/A, no rendered change'
  expect_body pass "N/A with a reason in a list" '- **ui-evidence:** N/A (test ids only)'
  expect_body pass "N/A written as inline code" '`ui-evidence: N/A, backend only`'
  expect_body pass "N/A with code in the reason" 'ui-evidence: N/A, `data-testid` only'
  expect_body pass "N/A before a comment left open on its line" 'ui-evidence: N/A, backend only <!-- note'
  expect_body fail "N/A without a reason" 'ui-evidence: N/A'
  expect_body fail "N/A with the placeholder reason" 'ui-evidence: N/A, <why>'
  expect_body fail "N/A inside an HTML comment" '<!-- ui-evidence: N/A, backend only -->'
  expect_body fail "N/A inside a comment block" $'<!--\nui-evidence: N/A, backend only\n-->'
  expect_body fail "N/A inside a comment that closes on its line" $'<!--\nui-evidence: N/A, backend only --> text'
  local cmd='gh pr create --title t --body "'
  expect_body pass "inline gh pr create body" "$(ui_pr_extract_body "$cmd$pair\"")"
  expect_body pass "short -b gh pr create body" "$(ui_pr_extract_body "git checkout -b \"x\" && gh pr create -b \"$pair\"")"
  expect_body pass "ANSI-quoted gh pr create body" "$(ui_pr_extract_body "gh pr create --body \$'**Before:** $b\\n**After:** $a'")"
  expect_body pass "heredoc gh pr create body" "$(ui_pr_extract_body "$cmd\$(cat <<'EOF'"$'\n'"ui-evidence: N/A, backend only"$'\nEOF\n)"')"
  expect_body fail "gh pr create --fill" "$(ui_pr_extract_body 'gh pr create --fill')"
  self_test_event_cases || fail=1
  if [[ "$fail" -ne 0 ]]; then
    exit 1
  fi
  echo "ui-pr-screenshots self-test: pass"
}

# End to end: run a copy of this script inside a temp repo, with a fake event and a stub gh.
self_test_event_cases() {
  local tmp rc=0
  tmp="$(mktemp -d)"
  (
    set -euo pipefail
    cd "$tmp"
    git init -q --bare origin.git
    git clone -q origin.git work 2>/dev/null
    cd work
    git config user.email t@example.com
    git config user.name t
    git checkout -q -b develop
    mkdir -p scripts/dev ui/src
    cp "$ROOT/scripts/dev/check-ui-pr-screenshots.sh" "$ROOT/scripts/dev/ui-pr-evidence-guard-lib.sh" scripts/dev/
    echo base >README.txt
    git add . && git commit -q -m base
    git push -q origin develop
    local base_sha
    base_sha="$(git rev-parse HEAD)"
    git checkout -q -b pr-branch
    echo change >scripts/dev/other.sh
    git add scripts/dev/other.sh && git commit -q -m "pr: scripts only"
    git push -q origin pr-branch
    local head_sha
    head_sha="$(git rev-parse HEAD)"
    git checkout -q develop
    echo ui >ui/src/Later.tsx
    git add ui/src/Later.tsx && git commit -q -m "develop moves on with UI"
    git push -q origin develop
    git checkout -q --detach develop
    git merge -q --no-ff -m merge "$head_sha"

    mkdir -p "$tmp/bin"
    cat >"$tmp/bin/gh" <<'STUB'
#!/usr/bin/env bash
if [[ -n "${STUB_GH_FAIL:-}" ]]; then exit 1; fi
printf '%s' "$STUB_GH_BODY"
STUB
    chmod +x "$tmp/bin/gh"

    local shots=$'**Before:** ![](https://example.com/b.png)\n**After:** ![](https://example.com/a.png)'
    write_event() {
      jq -n --arg body "$1" --arg base "$base_sha" --arg head "$head_sha" \
        '{pull_request:{number:7,body:$body,base:{sha:$base,ref:"develop"},head:{sha:$head}}}' >"$tmp/event.json"
    }
    run_check() {
      env -u STUB_GH_FAIL PATH="$tmp/bin:$PATH" GITHUB_EVENT_NAME=pull_request GITHUB_EVENT_PATH="$tmp/event.json" \
        GITHUB_REPOSITORY=o/r GH_TOKEN=x "$@" bash scripts/dev/check-ui-pr-screenshots.sh 2>&1
    }

    # 1. Develop's later UI commit must not count as the PR's change.
    write_event ""
    out="$(run_check STUB_GH_BODY="")" || { echo "FAIL: scripts-only PR must pass when develop moved on with UI files"; echo "$out"; exit 1; }
    [[ "$out" == *"skipped"* ]] || { echo "FAIL: scripts-only PR should report the check skipped"; echo "$out"; exit 1; }

    # 1b. Same on a depth-1 checkout of the merge ref (the static-guards job), with no origin/develop yet.
    git push -q origin "HEAD:refs/heads/merge-ref"
    git clone -q --depth 1 --branch merge-ref "file://$tmp/origin.git" "$tmp/shallow" 2>/dev/null
    out="$(cd "$tmp/shallow" && run_check STUB_GH_BODY="")" || { echo "FAIL: scripts-only PR must pass on a shallow checkout"; echo "$out"; exit 1; }
    [[ "$out" == *"skipped"* ]] || { echo "FAIL: shallow scripts-only PR should report the check skipped"; echo "$out"; exit 1; }

    # 2. A UI PR changes ui/src itself; live body with evidence beats an event body without it.
    git checkout -q -b ui-pr-branch "$head_sha"
    mkdir -p ui/src
    echo ui >ui/src/Own.tsx
    git add ui/src/Own.tsx && git commit -q -m "pr: ui"
    head_sha="$(git rev-parse HEAD)"
    git checkout -q --detach develop
    git merge -q --no-ff -m merge2 "$head_sha"
    write_event "no shots yet"
    run_check STUB_GH_BODY="$shots" >/dev/null || { echo "FAIL: live body with Before/After should win over the stale event body"; exit 1; }
    # 3. No live body (gh fails): fall back to the event body.
    if run_check STUB_GH_FAIL=1 STUB_GH_BODY="$shots" >/dev/null; then
      echo "FAIL: without a live body, the event body (no screenshots) should fail"; exit 1
    fi
    write_event "$shots"
    run_check STUB_GH_FAIL=1 STUB_GH_BODY="" >/dev/null || { echo "FAIL: event body evidence should pass when the live body is unavailable"; exit 1; }
    if run_check STUB_GH_BODY="Before and after: before.png, after.png" >/dev/null; then
      echo "FAIL: UI PR with only the words before, after and .png should fail"; exit 1
    fi
    # 4. A UI PR with no evidence anywhere still fails.
    write_event "none"
    if run_check STUB_GH_BODY="also none" >/dev/null; then
      echo "FAIL: UI PR without evidence should fail"; exit 1
    fi
  ) || rc=1
  rm -rf "$tmp"
  return "$rc"
}

if [[ "${1:-}" == "--self-test" ]]; then
  self_test
  exit 0
fi

if [[ "${GITHUB_EVENT_NAME:-}" != "pull_request" ]]; then
  echo "skip: UI PR screenshot check runs on pull_request only"
  exit 0
fi

if [[ -z "${GITHUB_EVENT_PATH:-}" || ! -f "$GITHUB_EVENT_PATH" ]]; then
  echo "GITHUB_EVENT_PATH is missing"
  exit 1
fi

event_body="$(jq -r '.pull_request.body // ""' "$GITHUB_EVENT_PATH")"
base_ref="$(jq -r '.pull_request.base.ref // empty' "$GITHUB_EVENT_PATH")"
head_sha="$(jq -r '.pull_request.head.sha // empty' "$GITHUB_EVENT_PATH")"
pr_number="$(jq -r '.pull_request.number // empty' "$GITHUB_EVENT_PATH")"
if [[ -z "$base_ref" || -z "$head_sha" ]]; then
  echo "Could not read pull_request.base.ref and head.sha"
  exit 1
fi

# The PR's own changes: merge-base of the current base branch and the head commit, so commits
# that landed on the base after the event do not count.
# A shallow checkout (depth 1 of the merge ref) has neither the base branch nor the head commit.
fetch_args=(--no-tags)
if [[ "$(git -C "$ROOT" rev-parse --is-shallow-repository)" == "true" ]]; then
  fetch_args+=(--unshallow)
fi
git -C "$ROOT" fetch "${fetch_args[@]}" origin "+refs/heads/$base_ref:refs/remotes/origin/$base_ref" "$head_sha" >/dev/null 2>&1 || true
files="$(git -C "$ROOT" diff --name-only "origin/$base_ref...$head_sha")"

# The live body, so a rerun sees evidence added after the event. The event body is the fallback.
body="$event_body"
if [[ -n "$pr_number" && -n "${GH_TOKEN:-}" ]] && command -v gh >/dev/null 2>&1; then
  if live_body="$(gh pr view "$pr_number" ${GITHUB_REPOSITORY:+--repo "$GITHUB_REPOSITORY"} --json body --jq '.body // ""' 2>/dev/null)"; then
    body="$live_body"
  fi
fi

if ! printf '%s\n' "$files" | ui_pr_files_have_ui_changes; then
  echo "No user-visible UI files in this PR. Screenshot check skipped."
  exit 0
fi

if ui_pr_body_has_screenshot_evidence "$body"; then
  echo "UI PR screenshot evidence present."
  exit 0
fi

ui_pr_evidence_block_reason
exit 1
