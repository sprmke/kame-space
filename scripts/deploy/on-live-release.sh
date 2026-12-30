#!/usr/bin/env bash
# Runs a check against the live site and ties its result to one release:
#   DEPLOY_SHA=<sha> bash scripts/deploy/on-live-release.sh <command...>
#
# The release must be live before and after the command, otherwise the result may describe
# another build. A newer release ends the check with success: its own run covers the site.
# Without DEPLOY_SHA (manual and weekly runs) it only runs the command.
set -uo pipefail

confirm_live() {
  local out
  out="$(mktemp)"
  GITHUB_OUTPUT="$out" node scripts/deploy/wait-for-production-deploy.mjs || return 1
  if grep -q 'superseded=true' "$out"; then
    exit 0
  fi
}

if [ -z "${DEPLOY_SHA:-}" ]; then
  exec "$@"
fi

confirm_live || exit 1
"$@"
result=$?
confirm_live || exit 1
exit "$result"
