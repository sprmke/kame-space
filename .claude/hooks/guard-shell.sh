#!/usr/bin/env bash
# PreToolUse hook (matcher: Bash): allow/deny/ask for shell commands before they run.
# Reads Claude Code's PreToolUse JSON from stdin: {"tool_input": {"command": "..."}, ...}
# Outputs hookSpecificOutput.permissionDecision: allow | deny | ask | defer.

set -e
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# shellcheck source=scripts/dev/prod-deploy-guard-lib.sh
source "$ROOT/scripts/dev/prod-deploy-guard-lib.sh"
# shellcheck source=scripts/dev/local-dev-guard-lib.sh
source "$ROOT/scripts/dev/local-dev-guard-lib.sh"
# shellcheck source=scripts/dev/wip-guard-lib.sh
source "$ROOT/scripts/dev/wip-guard-lib.sh"
# shellcheck source=scripts/dev/ui-pr-evidence-guard-lib.sh
source "$ROOT/scripts/dev/ui-pr-evidence-guard-lib.sh"

input=$(cat)
if command -v jq >/dev/null 2>&1; then
  command_str=$(echo "$input" | jq -r '.tool_input.command // empty')
  cwd_str=$(echo "$input" | jq -r '.cwd // empty')
else
  command_str=$(echo "$input" | grep -o '"command":"[^"]*"' | head -1 | sed 's/"command":"//;s/"$//' | sed 's/\\"/"/g')
  cwd_str=""
fi

decision=""
reason=""

if prod_deploy_is_blocked "$command_str"; then
  decision="deny"
  reason=$(prod_deploy_block_reason)
elif local_dev_stop_is_blocked "$command_str"; then
  decision="deny"
  reason=$(local_dev_stop_block_reason)
elif wip_guard_is_blocked "$command_str" "${cwd_str:-$ROOT}"; then
  decision="deny"
  reason=$(wip_guard_reason)
elif ui_pr_create_is_blocked "$command_str"; then
  decision="deny"
  reason=$(ui_pr_evidence_block_reason)
else
  case "$command_str" in
    *"rm -rf /"*|*"rm -rf /*"*|*"rm -rf ~"*)
      decision="deny"
      reason="Blocked: recursive delete of root or home is not allowed. Use a specific path instead."
      ;;
    *"drop table"*|*"DROP TABLE"*)
      decision="ask"
      reason="This command may drop database tables. Confirm before running."
      ;;
    *"push --force"*|*"push -f "*|*"push -f"*)
      decision="ask"
      reason="Force-push can overwrite remote history / a collaborator's work. Confirm before running."
      ;;
    *)
      ;;
  esac
fi

if [[ -n "$decision" ]]; then
  if command -v jq >/dev/null 2>&1; then
    jq -n --arg decision "$decision" --arg reason "$reason" \
      '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: $decision, permissionDecisionReason: $reason}}'
  else
    printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"%s","permissionDecisionReason":"%s"}}' "$decision" "$reason"
  fi
else
  echo '{}'
fi
