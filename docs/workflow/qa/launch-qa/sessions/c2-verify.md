# C2-VERIFY launch QA: approval-email-webhook idempotency (independent trace)

Source: `origin/develop` at `61fe96d17`. Lane L (source reading only). Run on 2026-12-20, Manila evening. No
webhook was replayed against production or local, no test was run, and no code was changed. This is a blind second
opinion: the earlier C2 notes were not read before writing this file.

**Conclusion: the race window exists in code, but its impact is guarded. Not exploitable, no P1 filed.** A
near-simultaneous duplicate can pass the dedupe check and call `transition` a second time, but it cannot send a
second guest or host email, cannot change status twice, and cannot move a booking backward. What it can do is
write a second activity-log row, a second PostHog event and a second guest push (details in Q2). The documented
invariant "processed at most once" (`.cursor/rules/booking-workflow.mdc:276`) does not strictly hold under
concurrency, so a P3 hardening issue is reasonable; that call is left to the coordinator.

Note on naming: the dedupe key is Resend's `data.email_id` (`approval-email-webhook/index.ts:293`), stored in the
`processed_emails.message_id` column. It is stable across Resend retries and replays of the same event.

## Q1. Is there a window between the dedupe check and the ledger write?

**Yes.**

- Check: `isAlreadyProcessed` is a plain `SELECT` (`index.ts:189-196`), called at `index.ts:294`.
- Ledger write: `recordProcessedEmail` on the applied path runs last, at `index.ts:468-473`.
- Between them, all sequential and unlocked: property lookup (`:320`), sender allowlist (`:344`), Resend
  attachments API (`:354`), booking match (`:391-396`), attachment download (`:423`), Storage upload
  (`:424-429`), `WorkflowOrchestrator.transition` (`:442-449`, which may recurse into the auto-advance to
  `READY_FOR_CHECKIN`), and the host notification (`:451-466`). That is many network round trips.
- Nothing claims the email first: no insert-before-work, no row lock, no advisory lock.
- Resend documents at-least-once delivery, retries that start "immediately" then 5 seconds after a failed
  attempt, and a manual replay that runs alongside the automatic schedule
  ([Resend: retries and replays](https://resend.com/docs/webhooks/retries-and-replays)). Resend's request timeout
  is not documented, and whether the edge runtime keeps running after Resend drops the connection was not
  measured. So the overlap is possible in code; how often it happens in practice is **UNVERIFIED**.

## Q2. Does `transition` stop the same transition from running twice?

**Partly. The status change is compare-and-swap guarded; the same-status document step is not.**

The webhook always calls `transition(bookingId, 'PENDING_DOCUMENTS', …, manual=false)` (`index.ts:442-449`).
The orchestrator reads the row fresh (`workflowOrchestrator.ts:413-418`) and validates with `canTransition`
(`:502-504`). `PENDING_DOCUMENTS → PENDING_DOCUMENTS` is a legal automated edge (`statusMachine.ts:266`), so a
second call while the booking is still in `PENDING_DOCUMENTS` passes and re-runs the mark-complete block
(`workflowOrchestrator.ts:654-688`). There is no "already complete with this PDF" short-circuit.

What a second, overlapping delivery repeats, and what stops it:

| Effect                                                 | Repeated?                 | Evidence                                                                                                                                                                                                                         |
| ------------------------------------------------------ | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Approved PDF download and Storage upload               | yes, same key, same bytes | runs before `transition`, `index.ts:423-429`; `upsert: true` at `index.ts:272`                                                                                                                                                   |
| Completion fields (`gaf_completed_at`, JSONB map, URL) | yes, rewritten            | `workflowOrchestrator.ts:654-688`, written unguarded by `DatabaseService.setWorkflowFields` (`databaseService.ts:803-813`)                                                                                                       |
| Status change `PENDING_DOCUMENTS → READY_FOR_CHECKIN`  | **no**                    | `updateBookingStatus` filters on the expected `from` status and throws `STATUS_CONFLICT` when 0 rows match (`databaseService.ts:774-796`); the recursive call's loser is caught as non-fatal (`workflowOrchestrator.ts:881-888`) |
| Ready-for-check-in email, stay-guide token             | **no**                    | both run after the guarded status write (`workflowOrchestrator.ts:834-835` before `:1104-1151`)                                                                                                                                  |
| GAF/pet request emails, acknowledgement, request PDFs  | **no**                    | webhook passes `APPROVAL_INTAKE_DEV_CONTROLS` with all of them off (`approvalEmailMatcher.ts:154-161`)                                                                                                                           |
| "GAF/pet auto-approved" host notification              | **no**                    | `dedupeKey` (`index.ts:462`); duplicate insert hits the partial unique index and 23505 is swallowed (`notificationService.ts:89-97`)                                                                                             |
| Ready-for-check-in host notification                   | **no**                    | `dedupeKey: ${bookingId}:${toStatus}` (`workflowOrchestrator.ts:1227`)                                                                                                                                                           |
| Activity-log row                                       | yes                       | `logTransitionActivity` (`workflowOrchestrator.ts:1419-1433`) inserts with no dedupe key (`activityLog.ts:2103-2110`); on the auto-advance loser it logs the status change from the re-read row (`:1413-1424`)                   |
| PostHog `booking_document_step_completed` event        | yes                       | `workflowOrchestrator.ts:1434-1444`, `:1516-1525`                                                                                                                                                                                |
| Guest push for `PENDING_DOCUMENTS`                     | yes                       | sent on every transition with no status-changed check (`workflowOrchestrator.ts:1399-1405`, `guestPush.ts:30`); same-tag pushes replace each other (`guestPush.ts:138`)                                                          |

When the second delivery reads the row after the first has already auto-advanced, `canTransition` rejects it
(Q3), the handler rethrows (`index.ts:566-572`), Resend retries, and the retry is then skipped as
`already_processed` once the first run has written its ledger row. That path self-heals, at the cost of one
5xx alert.

## Q3. Can a late redelivery move a booking backward?

**No.** Two independent guards, either one is enough:

1. The booking match only returns rows still in `PENDING_DOCUMENTS` / `PENDING_GAF` / `PENDING_PET_REQUEST`
   (`approvalEmailMatcher.ts:134-145`). A booking already at `READY_FOR_CHECKIN` or later is not found, so the
   webhook records `no_booking_found` and returns before any download, upload or `transition`
   (`index.ts:412-419`).
2. If the status changes between the match and `transition`, the orchestrator re-reads it
   (`workflowOrchestrator.ts:413-418`). The webhook passes `manual=false` (`index.ts:447`), so only
   `TRANSITION_GRAPH` applies (`statusMachine.ts:322-336`). `READY_FOR_CHECKIN` only allows
   `READY_FOR_CHECKOUT` and `CANCELLED` (`statusMachine.ts:271`); every later status has no edge to
   `PENDING_DOCUMENTS` either (`statusMachine.ts:272-276`). The backward edge `READY_FOR_CHECKIN →
PENDING_DOCUMENTS` exists only in `MANUAL_OVERRIDE_GRAPH` (`statusMachine.ts:298-305`). The call throws at
   `workflowOrchestrator.ts:502-504` before any write.

## Q4. Does the unique constraint on `processed_emails.message_id` prevent anything?

**It prevents a duplicate row, not a duplicate side effect.**

- `message_id TEXT PRIMARY KEY` (`supabase/migrations/20260501000005_create_processed_emails_table.sql:7`). No
  later migration changes the key (later ones only add RLS, grants and a 120-day prune).
- The ledger is written with `upsert … onConflict: 'message_id'` (`index.ts:205-216`), so a second writer
  updates the row instead of failing, and any write error is only logged (`index.ts:217-219`).
- The write happens after the side effects (Q1), so the key never gates them. It only makes the next delivery
  that arrives after a completed run skip at `index.ts:294-296`.

## Adjacent observations (not the question asked, not filed)

- **Status can change between the match and `transition`.** If a guest or admin edit reverts the booking to
  `PENDING_REVIEW` (`statusMachine.ts:109-115`) while the attachment is being downloaded and uploaded,
  `PENDING_REVIEW → PENDING_DOCUMENTS` is a legal automated edge (`statusMachine.ts:265`), so the webhook would
  move the booking back into Pending Documents without the admin's Proceed step
  (`workflowOrchestrator.ts:450-454`, `:533-565`). Needs an edit within a seconds-long window; possible P3.
- **Stale guest push on the auto-advance loser.** In the Q2 race, the losing call still sends the
  `PENDING_DOCUMENTS` guest push after the `READY_FOR_CHECKIN` one, with a different tag
  (`workflowOrchestrator.ts:1399-1405`, `guestPush.ts:138`). Cosmetic.

## Verification

| Gate                                     | Result                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------- |
| Source trace of the four files above     | done, line numbers against `61fe96d17`                                              |
| Handler test coverage for dedupe or race | none: `supabase/functions/tests/handlers/approval-email-webhook.test.ts` is 8 lines |
| Live or local webhook replay             | not run (out of scope, read-only brief)                                             |
| Resend timeout and runtime continuation  | not run, **UNVERIFIED**                                                             |
| Findings JSON                            | not filed: no P1 security risk confirmed                                            |
