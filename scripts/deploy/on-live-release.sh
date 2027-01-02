#!/usr/bin/env bash
# Runs a check against the live site and ties its result to one release:
#   DEPLOY_SHA=<sha> bash scripts/deploy/on-live-release.sh <command...>
#
# The release must be live before and after the command, otherwise the result may describe
# another build. When the site moved to another commit, the check ends as superseded, with
# success. Without DEPLOY_SHA (manual and weekly runs) it only runs the command.
set -uo pipefail

confirm_live() {
  node scripts/deploy/wait-for-production-deploy.mjs
  case $? in
    0) ;;
    3)
      echo "::notice::superseded: kamespace.com moved from $DEPLOY_SHA to another commit during the checks, so they do not count for this release."
      exit 0
      ;;
    *) exit 1 ;;
  esac
}

if [ -z "${DEPLOY_SHA:-}" ]; then
  exec "$@"
fi

confirm_live
"$@"
result=$?
confirm_live
exit "$result"
