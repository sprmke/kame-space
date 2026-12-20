#!/usr/bin/env bash
# Fail a UI/UX pull request whose body has no before/after screenshot evidence.
# Runs in GitHub Actions on pull_request. Locally: pass --self-test.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=scripts/dev/ui-pr-evidence-guard-lib.sh
source "$ROOT/scripts/dev/ui-pr-evidence-guard-lib.sh"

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
  if ui_pr_body_has_screenshot_evidence $'ui-evidence: N/A — no user-visible surface changed; covered by unit tests.'; then
    :
  else
    echo "FAIL: ui-evidence N/A with a reason should pass"
    fail=1
  fi
  if ui_pr_body_has_screenshot_evidence $'ui-evidence: N/A: no screen changed.'; then
    :
  else
    echo "FAIL: ui-evidence N/A: with a reason should pass"
    fail=1
  fi
  heredoc_cmd=$'gh pr create --body "$(cat <<\'EOF\'\nSee the "Before" and "After" shots.\n![shot](https://github.com/x/y/releases/download/agent-evidence/a.png)\nEOF\n)"'
  if ui_pr_body_has_screenshot_evidence "$(ui_pr_extract_body "$heredoc_cmd")"; then
    :
  else
    echo "FAIL: a heredoc --body with quotes and screenshots should pass"
    fail=1
  fi
  if ui_pr_body_has_screenshot_evidence $'ui-evidence: N/A'; then
    echo "FAIL: ui-evidence N/A without a reason should fail"
    fail=1
  fi
  if ui_pr_body_has_screenshot_evidence "$(ui_pr_extract_body 'gh pr create --body "ui-evidence: N/A — only error reporting changed"')"; then
    :
  else
    echo "FAIL: inline --body ui-evidence N/A with a reason should pass"
    fail=1
  fi
  if ui_pr_body_has_screenshot_evidence "$(ui_pr_extract_body 'gh pr create --body "ui-evidence: N/A"')"; then
    echo "FAIL: inline --body ui-evidence N/A without a reason should fail"
    fail=1
  fi
  if ui_pr_body_has_screenshot_evidence 'Do not use ui-evidence: N/A for this visual change.'; then
    echo "FAIL: ui-evidence N/A mentioned in ordinary prose should fail"
    fail=1
  fi
  if ui_pr_body_has_screenshot_evidence "$(ui_pr_extract_body 'gh pr create --body "Do not use ui-evidence: N/A for this visual change."')"; then
    echo "FAIL: inline --body mentioning ui-evidence N/A in prose should fail"
    fail=1
  fi
  if [[ "$fail" -ne 0 ]]; then
    exit 1
  fi
  echo "ui-pr-screenshots self-test: pass"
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

body="$(jq -r '.pull_request.body // ""' "$GITHUB_EVENT_PATH")"
base="$(jq -r '.pull_request.base.sha // empty' "$GITHUB_EVENT_PATH")"
if [[ -z "$base" ]]; then
  echo "Could not read pull_request.base.sha"
  exit 1
fi

git -C "$ROOT" fetch --no-tags --depth=1 origin "$base" >/dev/null 2>&1 || true
files="$(git -C "$ROOT" diff --name-only "$base"...HEAD 2>/dev/null || git -C "$ROOT" diff --name-only "$base" HEAD)"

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
