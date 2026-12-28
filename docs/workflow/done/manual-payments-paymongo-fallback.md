---
stage: done
title: 'Manual payments while PayMongo is off (receipt upload + review, super-admin switch)'
status: done
tags: [planning, billing, paymongo, parking, plans, payments, super-admin]
updated: 2026-12-28
---

# Manual payments while PayMongo is off

> **Done 2026-12-28:** all phases live in production (backend through `develop` CD, UI through
> release #996 and #1008 on `main`). Follow-ups live in GitHub issues: #982, #983, #984, #985,
> #986, #990, #999, #1007.

> **Revised 2026-12-21 (execute-plan):** guest cancel guard lives in `_shared/parkingCancellation.ts`
> (the function file is a thin wrapper); approving a receipt on a released slot lands in the
> existing "paid, needs manual review" ledger state (not `refund_review`), so approve returns
> `outcome: 'needs_refund'` and the reviewer refunds by hand; billing emails already fall back to
> the Plans page when there is no checkout link (no template change); org rejections reuse the
> `billing_notice` in-app type plus a new `manual_payment_rejected` billing message kind; added
> acceptance lines, edge cases and rollback. Issue: https://github.com/sprmke/kame-space/issues/857

> **Progress 2026-12-27:** Phase 1 (backend) built and tested on the local stack. Changes from the
> plan: one private bucket `manual-payments` holds both receipts and payee QR images (QRs are
> shown through 1-hour signed URLs, so no public bucket), and the read-side helpers live in
> `_shared/manualPaymentDetails.ts` (no `paymentMode.ts`). Phase 1 must not ship before Phase 3:
> with the switch off, checkout answers have no link, and only the Phase 3 UI handles that.

## Goal

Launch without waiting for PayMongo business verification. Every flow that charges through
PayMongo today gets a manual path: the payer sends money by bank transfer or e-wallet to a
Kame Space account, uploads the receipt and a reference number, and a reviewer approves or
rejects it. A super-admin switch turns PayMongo back on in one click once the account is
verified. While it is off, the online option stays visible but shows **Coming soon**.

## Inventory: every payment in the app

| Flow                                      | Payer → payee               | Today                                                                                     | This plan                                                                 |
| ----------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Property booking payment                  | Guest → host                | **Already manual**: guest uploads receipt on the form, host verifies in `PENDING_REVIEW`  | No change (help copy only)                                                |
| Security deposit refund                   | Host → guest                | **Already manual**: host uploads the SD refund receipt (`SdRefundForm`, AI receipt check) | No change                                                                 |
| Parking reservation (`PENDING_PAYMENT`)   | Guest → platform            | PayMongo Payment Link (`create-parking-payment-checkout`)                                 | **Manual receipt → super-admin review**                                   |
| Org plan billing (new, upgrade, renewal)  | Host (org owner) → platform | PayMongo Checkout Session (`create-org-subscription-checkout`, billing cron reminders)    | **Manual receipt → super-admin review**                                   |
| Parking payout / refund to host or guest  | Platform → host / guest     | Already manual (`parking-payouts` ledger: `mark_disbursed`, `record_refund`)              | No change                                                                 |
| Host records an off-platform parking sale | n/a                         | Already offline (`fulfillOfflineParkingPayment`)                                          | No change                                                                 |
| AI credit top-up                          | Host → platform             | Not built (`ai-credits-topup-purchase.md`)                                                | Out of scope; that plan must reuse this switch and manual path when built |

## Decisions (agent defaults)

1. **One switch**: `platform_payment_settings.paymongo_enabled boolean NOT NULL DEFAULT false`. Off
   means new payments start as manual, but only once at least one payee account is saved; with
   none, checkout stays online (review gate on PR #888: keeps phase 1 dark when merged alone). The PayMongo webhook, reconcile and sweep keep running for
   rows already created with PayMongo, so money that already arrived is always honored.
2. **The platform is the payee for manual payments**, configured by the super admin
   (`manual_payment_accounts` JSONB: GCash / Maya / bank, account name, number, optional QR image,
   plus a short instructions text). The **super admin reviews** both parking and plan receipts.
   Parking hosts do not verify parking receipts: the money goes to the platform (guest fee and
   commission stay intact, payouts stay manual as today). Property bookings keep host review.
3. **One receipts table, one review queue**: `manual_payment_receipts` with `kind`
   (`parking_booking` | `org_subscription`) and `transaction_id`, so `/admin` has one queue.
4. **Ledger rows stay `pending` while a receipt is under review.** No new transaction status (the
   one-pending-per-booking / per-org indexes and every reader stay valid). Manual rows use
   `provider = 'manual'`, no `checkout_url`, no `provider_reference` (reconcile already skips those).
5. **Review pauses the clock.** Parking: `parking_payment_expires_at = NULL` on submit (the expiry
   cron filters `lt`, so NULL is never released) plus an explicit skip. Org: `expires_at = NULL`
   and the sweep skips manual rows with a receipt under review. The billing cron does not
   suspend or end a subscription, and sends no payment reminder, while its receipt is under review.
6. **Reject gives a fresh window.** Parking: the payment window restarts at the standard length so
   the guest can upload again. Org: the row stays pending with a new `expires_at` (checkout TTL).
7. **Guest cannot self-cancel a parking request while its receipt is under review** (paid parking
   is non-refundable per the existing notice). If the slot is released another way, approval runs
   through `fulfillParkingPayment`, which records the money as paid with a "needs manual review"
   reason and never confirms the booking; the review response says `needs_refund`.
8. **Fraud and duplicate guards**: required reference number (normalized, unique across
   non-rejected receipts), SHA-256 of the file (unique across non-rejected receipts), server-side
   magic-byte check (JPEG, PNG, WebP, HEIC, PDF, max 10 MB), private bucket, service-role writes
   only, short-lived signed URLs, per-user rate limit on submit, one open receipt per transaction.
   Approve requires super-admin step-up OTP and an "amount received" at least the expected amount.
9. **Amounts are always server-authoritative**: the existing quote/snapshot code creates the ledger
   row; the payer never sends the amount that gets charged.
10. **UI**: the pay step shows two options. "Pay online (card, GCash, Maya)" is disabled with a
    **Coming soon** badge (tap shows a short toast). "Bank transfer or e-wallet" opens a sheet with
    the amount, the accounts (copy buttons, QR), reference input and receipt upload. When PayMongo is
    on, the online option is the only one (no double-pay or extra review load).
11. **Other providers (Xendit, Maya Business, DragonPay)** are not added now. They need the same
    business verification. The `provider` column and the payment-mode resolver are the seam for a
    second provider later.

## Phases (one PR each, stacked on `develop`)

### Phase 1: backend (data, switch, manual rows, submit, review)

1. **Migration** `supabase/migrations/<ts>_manual_payments.sql`
   - `platform_payment_settings`: `paymongo_enabled`, `manual_payment_accounts JSONB DEFAULT '[]'`,
     `manual_payment_instructions TEXT`.
   - `manual_payment_receipts`: id, kind, transaction_id, organization_id, booking_id, submitted_by,
     storage_path, file_sha256, mime_type, reference_number, reference_normalized, amount_claimed,
     paid_at_claimed, payer_note, status (`submitted` | `approved` | `rejected`), amount_received,
     reviewed_by, reviewed_at, review_note, created_at. Partial unique indexes: one `submitted` per
     transaction; reference_normalized and file_sha256 unique where status <> 'rejected'. RLS on,
     service_role only.
   - Private bucket `manual-payment-receipts` (10 MB, image + PDF mime list) and `platform-payment-assets`
     (public, QR images only, 2 MB).
2. **`_shared/paymentMode.ts`**: `resolvePaymentMode()` reads the settings row (cached per request)
   → `'online' | 'manual'`, plus `loadManualPaymentAccounts()` with public URLs. Pure helpers
   `normalizeReference`, `sniffReceiptMime` in `_shared/manualPaymentReceipt.ts` with unit tests.
3. **Parking**: `parkingPaymentOrchestrator.ts#createParkingPaymentTransaction` branches on mode;
   manual inserts the same snapshot row with `provider: 'manual'` and returns
   `{ mode: 'manual', transactionId, amountPhp, accounts, instructions }`. Existing `checkoutUrl`
   response unchanged for online. `runExpireParkingPayments` skips bookings with a submitted receipt.
   `cancel-parking-booking` returns 409 `payment_under_review`. `get-parking-booking-status` adds
   `paymentMode` and `manualReceipt { status, referenceNumber, submittedAt, rejectionReason }`.
4. **Org billing**: `orgSubscriptionCheckout.ts#createOrgSubscriptionCheckoutLink` branches on mode
   (credit path unchanged); manual inserts the pending row with `provider: 'manual'` and returns
   `checkoutUrl: null, manual: { accounts, instructions, expiresAt }`. Resume/idempotency reuse an
   open manual row. `sweepOrgPayments` skips manual rows under review. `subscriptionOrchestrator`:
   no suspend / auto_cancel / reminder for orgs with a receipt under review; manual reminders link
   to the Plans billing page. `org-plan` adds `paymentMode` and the open manual payment.
5. **`submit-manual-payment`** (`serveAuthenticated`, multipart): kind + transactionId, reference,
   paid-at date, optional note, file. Checks ownership (parking: `assertParkingGuestOwnership`;
   org: `verifyOrgOwner`), row is `pending` + `provider = 'manual'`, no open receipt, guards from
   decision 8, uploads with the service role, pauses the clock, emits `activity_log`
   (`billing.manual_payment_submitted` / `parking.manual_payment_submitted`), Telegram admin alert
   and a super-admin notification.
6. **`manual-payment-reviews`** (`serveSuperAdmin`): GET list (status/kind filters, paginated) and
   detail (signed URL, expected vs claimed, payer, links). POST `approve` (step-up, amountReceived
   ≥ expected) calls `fulfillParkingPayment` / `fulfillOrgSubscriptionPayment` with
   `paymentMethodType: 'manual'`; POST `reject` (step-up, reason required) restarts the window and
   notifies the payer (email + in-app). Both write `logSuperAdminAction` + `activity_log`.
   Idempotent: a second approve on an approved receipt is a no-op.
7. **`platform-payment-settings`** GET/PUT add the switch, accounts (validated: type, name ≤ 80,
   number ≤ 40, at most 6) and instructions; QR upload through the same function. Toggling writes
   an audit row. `config.toml` entries (`verify_jwt = false`, `static_files` for the new email).
8. **Tests**: Deno unit for helpers + mode branches; integration tests for submit → approve and
   submit → reject → resubmit (parking and org), duplicate reference/file rejection, cancel blocked,
   expiry and sweep skip, cron does not suspend under review.

### Phase 2: super-admin UI

9. **Payment settings page** (`SuperAdminPaymentSettingsPage.tsx`): "Online payments (PayMongo)"
   switch with a confirm dialog, manual accounts editor (add/edit/remove, QR upload), instructions.
   Unsaved-changes guard stays wired.
10. **Payment reviews page** `/admin/pricing/payment-reviews` (nav entry with a count badge):
    list (status tabs, kind filter), detail sheet with receipt preview (image or PDF link),
    expected vs claimed, reference, payer, deep links, Approve (amount received prefilled) and
    Reject (reason presets + free text). Skeleton loaders, phone bottom sheet.
    Decision (agent default): no count badge on the nav link. The super-admin nav has no badge
    support; the overview attention row and the **Waiting (N)** tab show the count instead.

### Phase 3: host and guest UI

11. **Shared** `ui/src/components/payments/ManualPaymentSheet.tsx` + `PaymentMethodChooser.tsx`
    (online "Coming soon" tile, manual tile), `useSubmitManualPayment.ts` (multipart upload with
    progress, client-side size/type pre-check, HEIC allowed).
12. **Guest parking** (`ParkingRequestStatusView.tsx`): Pay now opens the chooser in manual mode;
    "Payment under review" state replaces the countdown; rejection reason + upload again; cancel
    hidden while under review.
13. **Host plans** (`PlanReviewDialog.tsx`, `PlanBillingPanel.tsx`, `openOrgPlanCheckout.ts`):
    manual result opens the sheet instead of redirecting; billing panel shows the open manual
    payment (pay now / under review / rejected, upload again); receipts list labels manual payments.
14. **Parking host dashboard**: booking row shows "Payment under review" for `PENDING_PAYMENT`
    bookings with a submitted receipt (read-only, no receipt access). Built as a fourth PR stacked
    on Phase 3: `get-booking` / `list-bookings` add `parking_payment_under_review`; the badge reads
    **Checking payment** and the detail page shows **Checking guest payment** instead of the timer.

**Acceptance per phase**

| Phase | Command that proves it                                                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | `bun run type-check`, `bun run lint`, `bun run test:edge`, Deno integration tests `supabase/functions/tests/manualPayments.integration_test.ts` on the local stack |
| 2     | `bun run type-check`, `bun run lint`, `bun run test`, `bun run build`, review-queue Playwright spec                                                                |
| 3     | same as 2 plus the guest parking and host plans manual-payment Playwright specs, screenshots at 375 and 1280                                                       |

## Edge cases

| Case                                                          | Handling                                                                                                                                                                                                    |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Switch flipped off with an open PayMongo link                 | Parking: the link row is expired and a manual row created on the next Pay tap. Org: the pending checkout is expired at PayMongo first (existing `expireOrgCheckout`). Webhook still honors late payments.   |
| Switch flipped on with an open manual row                     | Receipts already submitted are still reviewed. A manual row without a receipt is replaced by an online checkout on the next Pay tap.                                                                        |
| Same receipt or reference used twice                          | 409 `duplicate_reference` / `duplicate_file`, nothing stored. A rejected receipt frees its reference and hash.                                                                                              |
| Double submit / two tabs                                      | One `submitted` receipt per transaction (partial unique index); the loser gets 409.                                                                                                                         |
| Claimed amount lower than expected                            | Shown to the reviewer in red; approve requires amount received at least the expected amount, else reject.                                                                                                   |
| Price drifts after the row is created                         | Amount stays the snapshot on the row (server-authoritative). Org: a stale row is replaced on the next checkout start only if no receipt is under review.                                                    |
| Plan change, cancel or org delete with a receipt under review | `expireAllPendingOrgCheckouts` skips that row; approval later applies it or keeps it as credit.                                                                                                             |
| Parking switched to manual with an open PayMongo link         | The link is expired locally only (Payment Links cannot be closed). If the guest still pays it and also sends a transfer, the second payment lands as paid and needs a manual refund, like any late payment. |
| Approval fails part way                                       | Reopened only when nothing moved yet (`apply_failed`); else `apply_partial` + p1 alert. A missed outcome write is settled by the billing cron.                                                              |
| Approval after the slot was released                          | `needs_refund` outcome, booking not confirmed, and a p1 ops alert to refund the guest.                                                                                                                      |
| Reviewer approves twice / approve after reject                | Guarded update on `status = 'submitted'`; second call returns 409.                                                                                                                                          |
| Money sent but the window closed before the upload            | Submit returns 409 `not_pending` and tells the payer to contact support with the reference number; support checks the transfer by hand.                                                                     |
| Payer uploads a huge or fake file                             | 10 MB cap, magic-byte sniff, mime allow list; rejected before storage.                                                                                                                                      |
| Org downgraded or deleted while under review                  | Approval goes through `fulfillOrgSubscriptionPayment`, which already keeps stale payments as account credit.                                                                                                |

## Rollback

- Phase 1: the migration is additive (new columns, table, buckets). Revert the PR; turn the switch on
  to restore PayMongo-only behavior without a revert.
- Phase 2 and 3: UI only, revert the PR.

## Done gate per phase

- `bun run type-check`, `lint`, `check:filenames`, `test`, `test:edge`, targeted integration tests,
  `build`; Playwright mocked e2e for the guest parking and host plans manual journeys (Phase 3) and
  the review queue (Phase 2).
- Docs: `docs/PROJECT.md`, `docs/architecture/overview.md`, `data-model.md`, `integrations.md`;
  route guides `admin/payment-settings.md`, new `admin/payment-reviews.md`, `parkings.md`,
  `org/plans.md`, `org/parking/bookings.md`; `docs/guides/support/faqs.md` + Host-facing knowledge.
- Plans/RBAC: N/A (billing stays owner-only, parking pay stays booking-owner-only, review is
  super-admin). activity-log: covered in steps 5 and 6.
- UI phases: before/after screenshots at 375 and 1280.

## Rollout

- Ship with `paymongo_enabled = false` (the migration default). Nothing changes for payers until
  the super admin saves the first manual account; that is the moment payments go manual.
- When PayMongo is verified: turn the switch on. Open manual rows keep working until reviewed;
  new payments go online.
- Needs Mike: the real GCash / bank account details to enter on the settings page.
