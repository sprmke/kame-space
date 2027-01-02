#!/usr/bin/env bash
# Type-check the launch surface that would have caught P0-1 (missing public
# rate-limit imports) plus the booking-detail write path. A full-tree
# `deno check` of every handler still has a pre-existing typing backlog;
# `bun run test:edge` type-checks the shared test graph without `--no-check`.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
FUNCTIONS_DIR="$ROOT/supabase/functions"
cd "$FUNCTIONS_DIR"

if ! command -v deno >/dev/null 2>&1; then
  export PATH="$HOME/.deno/bin:$PATH"
fi

if ! command -v deno >/dev/null 2>&1; then
  echo "deno is required for check:edge-types (install via https://deno.land/)" >&2
  exit 1
fi

targets=(
  get-public-property/index.ts
  search-listings/index.ts
  get-public-parking/index.ts
  get-booked-dates/index.ts
  search-suggestions/index.ts
  get-sd-form/index.ts
  list-public-properties/index.ts
  update-booking-details/index.ts
  # Public page editors — added after the 2026-11-04 boot error (duplicate `const row`)
  # left Stay Guide / Showcase stuck on the skeleton.
  public-page-configs/index.ts
  _shared/bookingAssetTypes.ts
  _shared/bookingDetailsPatch.ts
  _shared/cors.ts
  _shared/propertyScope.ts
  _shared/publicEndpointRateLimit.ts
  _shared/webCryptoKey.ts
  # Cron / automation graph — added after the 2026-11-02 review-lifecycle failure
  # (missing import shipped because these modules were not in the launch surface).
  review-lifecycle-cron/index.ts
  review-automation-settings/index.ts
  _shared/reviewLifecycle.ts
  _shared/reviewAutomation.ts
  _shared/propertyAutomationToggles.ts
  # Guest safety, data-subject export and ops alerting — added after the 2026-11-21
  # self-review found a 201 passed as the wrong argument and no type gate on the new handlers.
  guest-trip-help/index.ts
  booking-help/index.ts
  _shared/bookingHelp.ts
  _shared/bookingHelpWindow.ts
  data-subject-request/index.ts
  _shared/dataSubjectService.ts
  ops-alert-ingest/index.ts
  _shared/ops/opsAlert.ts
  _shared/ops/opsAlertIngest.ts
  send-parking-reminders/index.ts
  _shared/parkingReminderCron.ts
  _shared/parkingReminderEligibility.ts
  # Marketing media library — added after the 2026-11-04 deploy caught a
  # missing activity-log action key that only the bundler type-checks.
  marketing-media/index.ts
  marketing-media-sweeper/index.ts
  _shared/marketingMediaStorage.ts
  _shared/marketingMediaIngest.ts
  _shared/marketingMediaSweeper.ts
  # Weekly operations report — super-admin console, cron, and the shared health collector.
  ops-report/index.ts
  ops-report-cron/index.ts
  _shared/opsReport.ts
  _shared/opsReportSentry.ts
  _shared/opsReportRunner.ts
  _shared/systemHealth/collect.ts
  super-admin-system-health/index.ts
  # Live identity verification — token, verdict pipeline and retention sweep. A missing
  # activity key in the shared catalog only fails at bundle time, same as marketing-media.
  identity-session-create/index.ts
  identity-session-get/index.ts
  identity-session-upload/index.ts
  identity-session-submit/index.ts
  identity-session-cancel/index.ts
  identity-verification-mine/index.ts
  identity-verification-delete/index.ts
  identity-verification-review/index.ts
  identity-captures-purge-cron/index.ts
  _shared/identityVerification.ts
  _shared/identitySessionService.ts
  _shared/identitySessionToken.ts
  _shared/philsysQr.ts
  _shared/mrz.ts
  _shared/identityAiService.ts
)

# Parking graph — added after P0-1 shipped a runtime TDZ error that CI missed because the
# hand-picked list had no parking files. Globs, not names, so a new parking function or shared
# module is checked automatically and cannot drift out again.
for handler in *parking*/index.ts; do
  [[ -f "$handler" ]] && targets+=("$handler")
done
for shared in _shared/parking*.ts _shared/ownerDefaultParking*.ts; do
  [[ -f "$shared" ]] && targets+=("$shared")
done
targets+=(
  paymongo-webhook/index.ts
  list-linkable-property-bookings/index.ts
  get-linked-parking-booking/index.ts
  complete-parking-bookings/index.ts
  resend-parking-endorsement/index.ts
)

# Guest Inbox / Meta messaging — added after Phase 1 of the meta sync overhaul rewrote the
# webhook, the import and the send path. Globs, not names, so a new inbox function or shared
# module is checked automatically and cannot drift out again.
for handler in *inbox*/index.ts; do
  [[ -f "$handler" ]] && targets+=("$handler")
done
for shared in _shared/metaInbox*.ts _shared/socialInbox*.ts _shared/inboxAccess.ts; do
  [[ -f "$shared" && "$shared" != *_test.ts ]] && targets+=("$shared")
done

# Agent access: the token check sits in front of every function.
targets+=(agent-tokens/index.ts agent-manifest/index.ts agent-summary/index.ts _shared/serveEdge.ts)
for shared in _shared/agentAccess/*.ts; do
  [[ "$shared" != *_test.ts ]] && targets+=("$shared")
done

echo "→ deno check (${#targets[@]} launch and cron edge modules)"
deno check --allow-import "${targets[@]}"
