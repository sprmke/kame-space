#!/usr/bin/env bash
# beforeShellExecution hook: allow/deny/ask for shell commands.
# Reads JSON with "command", "cwd" from stdin; outputs JSON with "permission", optional "user_message", "agent_message".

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
  command_str=$(echo "$input" | jq -r '.command // empty')
  cwd_str=$(echo "$input" | jq -r '.cwd // empty')
else
  command_str=$(echo "$input" | grep -o '"command":"[^"]*"' | head -1 | sed 's/"command":"//;s/"$//' | sed 's/\\"/"/g')
  cwd_str=""
fi

permission="allow"
user_message=""
agent_message=""

if prod_deploy_is_blocked "$command_str"; then
  permission="deny"
  user_message="Blocked: production Supabase/database deploy. Say unlock word kamewave in chat, then rerun with kamewave in the command."
  agent_message=$(prod_deploy_block_reason)
elif local_dev_stop_is_blocked "$command_str"; then
  permission="deny"
  user_message="Blocked: local stack stop/kill/restart. Say you want local stopped or restarted, then rerun with unlock word localstop in the command."
  agent_message=$(local_dev_stop_block_reason)
elif wip_guard_is_blocked "$command_str" "${cwd_str:-$ROOT}"; then
  permission="deny"
  user_message="Blocked: this can lose uncommitted work. Run 'bun run wip:save <name>' first, or include wipsafe to override."
  agent_message=$(wip_guard_reason)
elif ui_pr_create_is_blocked "$command_str"; then
  permission="deny"
  user_message="Blocked: UI/UX PRs need before and after screenshots in the PR body."
  agent_message=$(ui_pr_evidence_block_reason)
else
  case "$command_str" in
    *"rm -rf /"*|*"rm -rf /*"*|*"rm -rf ~"*)
      permission="deny"
      user_message="Blocked: recursive delete of root or home is not allowed."
      agent_message="The command was blocked because it would delete system or home directory. Use a specific path instead."
      ;;
    *"drop table"*|*"DROP TABLE"*)
      permission="ask"
      user_message="This command may drop database tables. Confirm before running."
      agent_message="The command contains DROP TABLE. The user must confirm before running."
      ;;
    *"push --force"*|*"push -f "*|*"push -f"*)
      permission="ask"
      user_message="Force-push can overwrite remote history. Confirm before running."
      agent_message="Force-push requires explicit user confirmation."
      ;;
    *)
      ;;
  esac
fi

if command -v jq >/dev/null 2>&1; then
  jq -n \
    --arg permission "$permission" \
    --arg user_message "$user_message" \
    --arg agent_message "$agent_message" \
    '{permission: $permission, user_message: $user_message, agent_message: $agent_message}'
else
  echo "{\"permission\": \"$permission\", \"user_message\": \"$user_message\", \"agent_message\": \"$agent_message\"}"
fi
