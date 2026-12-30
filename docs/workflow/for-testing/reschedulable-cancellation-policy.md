---
title: 'Date change policies: no refund, but the guest can reschedule'
status: for-testing
tags:
  [
    workflow,
    for-testing,
    bookings,
    cancellation,
    reschedule,
    guest,
    host,
    property-settings,
    booking-workflow,
  ]
updated: 2026-12-06
stage: for-testing
kind: plan
---

# Date change policies (reschedulable bookings)

Hosts can pick a third answer to "what happens if the guest can't make it?". Today they choose between **Refund** (a deadline preset or a custom schedule) and **No refund** (Non-refundable). This plan adds **Date change**: no money back, but before a deadline the guest can move the booking to new dates and what they paid carries over. Hosts pick the same deadline options they already know (Flexible, Moderate, Standard, Limited, Firm, Custom). Guests see the exact terms on the listing and the booking form, agree to them, and change their dates from the trip page. The host approves every change.

Builds on the shipped cancellation engine: [`../in-progress/cancellation-policy-and-process.md`](../in-progress/cancellation-policy-and-process.md) (policy v2, booking-time snapshot, refund calculator, request lifecycle). Related backlog: [`STAY-01` / `STAY-02` / `STAY-03`](../in-progress/production-readiness/edge-cases/04-stay-changes-and-lifecycle.md) (guest date-change requests, money changes after booking, reschedule status reset).

> **Revised 2026-12-06 (execute-plan):** M1 to M4 accepted at their recommended defaults (owner delegated every decision).
> Audit corrections: `submit-form-completion` never sends a client hash, so `client_outdated` only applies to `submit-form`; `isCancellationPolicyNonRefundable` had two call sites, not many; `RESCHEDULABLE_STATUSES` lives in `bookingDetailsPatch.ts` and is now shared with `statusMachine`; the host reschedule path already maps `23P01`, so the shared helper keeps that mapping instead of re-deriving it.
> Added: `## Decisions` table, per-phase Acceptance lines, and a Verification results block.

## Decisions

| #   | Decision                                                                                                                                                                                                                    | Why                                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| M1  | Partial tiers are a **change fee**.                                                                                                                                                                                         | One engine, same presets, nothing new for the host to learn.                                                           |
| M2  | No refund when the new total is below what was paid.                                                                                                                                                                        | The policy promised no refunds; the review screen says so before sending.                                              |
| M3  | A date change preserves `guest_balance_paid_amount` and its receipt. It also preserves `parking_rate_paid` and the parking receipt, because those are money records too. The parking step still re-opens for the new dates. | Never erase money on a date change. Dropping a paid parking amount is the same defect as dropping the balance payment. |
| M4  | Requests are judged at `requested_at`, for cancellation and date change alike.                                                                                                                                              | A slow host reply must not push the guest into a worse tier.                                                           |
| D1  | `remedy` is `'reschedule'` only when chosen; `'refund'` is never written.                                                                                                                                                   | Keeps every stored policy, snapshot and hash byte-identical (pinned test).                                             |
| D2  | `rescheduleWindowDays` accepts only 90, 180, 365; anything else normalizes to 180.                                                                                                                                          | The host UI offers three choices; a stale or hand-edited value cannot invent a fourth.                                 |
| D3  | Date change status writes go through a new `_shared/stayDateChange.ts` helper, which the host Reschedule operation also uses.                                                                                               | One write path, one place for the money-preservation fix and the overlap mapping.                                      |
| D4  | Guest change request limits: one approved change, one open request at a time, and a date change request and a cancellation request cannot both be open.                                                                     | Matches the plan; the DB partial unique index is the backstop.                                                         |
| D5  | `newStayTotalPhp` is computed server-side from `loadPropertyPricing` + `computeDefaultBookingRateFromDefaults`. The client never sends a price the server trusts.                                                           | F6: the form's client estimate ignores overrides and holidays.                                                         |
| D6  | Emails reuse the property template system with two new keys; no DB seed is needed because template bodies have code defaults.                                                                                               | Same seam as every other transactional email.                                                                          |
| D7  | The trip page's availability calendar reuses the existing guest-safe booked-dates feed, and the quote endpoint re-checks availability.                                                                                      | No new public calendar surface, no scraping shortcut.                                                                  |
| S1  | Only `bookings.detail.stay:edit` is needed to approve at the quoted total. Changing the total requires `bookings.detail.pricing:edit`.                                                                                      | `booking_rate` is a pricing field everywhere else; a stay-only teammate must not rewrite it.                           |
| S2  | The approved rate is stored **net of the voucher discount**, matching `booking_rate` everywhere else.                                                                                                                       | A voucher must not be billed to the guest or lost on a date change.                                                    |
| S3  | Approval claims the request first (CAS open to approved), then moves the stay, and reopens the request if the move fails.                                                                                                   | Two clicks or two tabs cannot double-move the stay, double the change count, or send two emails.                       |
| S4  | Request dates must be real calendar dates (`2027-02-31` is rejected), not just `YYYY-MM-DD` shaped.                                                                                                                         | The raw string is persisted and would otherwise reach the stay as "Invalid Date".                                      |
| S5  | Anonymous request traffic is capped per IP before any booking read, in addition to the per-booking cap.                                                                                                                     | Rotating booking ids must not bypass the limit or turn the endpoint into a booking oracle.                             |
| S6  | A date change clears both generated request PDFs (`gaf_request_pdf_url`, `pet_request_pdf_url`).                                                                                                                            | A stored request PDF keeps the old dates and would be resent as stale paper.                                           |

## Acceptance per phase

| Phase | Command                                                                                                      |
| ----- | ------------------------------------------------------------------------------------------------------------ |
| 1     | `deno test _shared/cancellationPolicy_test.ts _shared/dateChangeQuote_test.ts` + `bun run test` parity files |
| 2     | `bun run db:migrate` against local, then `psql \d booking_change_requests`                                   |
| 3     | `bun run test:edge:handlers`                                                                                 |
| 4     | `bun run type-check && bun run lint` + route guide updated                                                   |
| 5     | same, plus Playwright `@smoke` for the request journey                                                       |
| 6     | `bun run test:edge`                                                                                          |
| 7     | `bun run test` (settings component tests)                                                                    |
| 8     | `bun run check:support-content`, `bun run check:ai-knowledge-coverage`                                       |

---

## 0. Decisions waiting on Mike

These touch money, so they wait for a yes. Each has a recommended default; the rest of the plan is written assuming the default.

| #   | Question                                                                                                   | Recommended default                                                                                                                                                                                                 | Alternative                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| M1  | What does a partial tier (Firm's "50%", custom rows below 100%) mean in Date change mode?                  | **A change fee.** "Up to 7 days before, 50% of what you paid carries over" is shown to guests as "a change fee of ₱1,000 (half of what you paid)". One engine, same presets, no new concept for the host to learn.  | Date change mode only allows full carry-over deadlines (drop Firm's second row, 100% only).     |
| M2  | The guest moves to cheaper dates and has already paid more than the new total. Is the difference refunded? | **No.** The policy promised no refunds; the review screen says so before the guest sends the request. Rare in practice: most guests have only paid the down payment, and a lower total just lowers the balance due. | Refund the difference through the existing `booking_refunds` flow (`kind: 'goodwill'`).         |
| M3  | Fix finding **F1**: any date change (host or guest) keeps the guest's payment records.                     | **Yes.** A date change must never erase `guest_balance_paid_amount` or its receipt.                                                                                                                                 | Keep today's behavior (payment record wiped on reschedule).                                     |
| M4  | Fix finding **F2**: a guest request is judged at the moment the guest asked, not when the host answers.    | **Yes, for both cancellation and date change requests.** A slow host reply must not push the guest into a worse tier.                                                                                               | Judge at approval time (today's cancellation behavior). Date change requests would then differ. |

## 1. Agent defaults (reversible, inside the repo)

- Decision: the policy gets one new field, `remedy`, absent for refund policies so every stored policy, snapshot and hash stays byte-identical (agent default).
- Decision: a guest can change dates **once** per booking. Host reschedules never count against it (agent default).
- Decision: new dates must start within a **window** the host picks: 3, 6 or 12 months from the current check-in. Default 6 months (agent default).
- Decision: every guest date change is a **request the host approves**. The building pass (GAF) and the rate are date-bound and confirmed by hand today, so an instant change would skip both (agent default).
- Decision: the new dates are **not held** while the request is open. They are re-checked on approval; the DB overlap trigger is the final guard (agent default).
- Decision: the host can approve at or below the price the guest saw, never above it. A higher price means decline with a message; counter-offers are out of scope (agent default).
- Decision: an approved change goes through the same shared date-change helper as the host Reschedule action and returns the booking to `PENDING_REVIEW`, so pricing and documents are redone for the new dates. `STAY-03` later improves both paths at once (agent default).
- Decision: refund-mode bookings get no self-service date change in this plan; their trip page keeps "message your host". The request table is generic so `STAY-01` can open it to every booking later (agent default).
- Decision: the host settings option ships **last**, so no property can hold a Date change policy before guests and hosts can act on it (agent default).

---

## 2. Where we are today (audit, 2026-12-06)

| Area                 | Today                                                                                                                                                                                                                                        | Files                                                                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Policy model         | v2: `presetId` (flexible, moderate, standard, limited, firm, non_refundable, custom) + `tiers` (`daysBefore`, `refundPercent`) + `fallbackRefundPercent`. Stored at `properties.settings.cancellationPolicy`; versions table; client mirror. | `supabase/functions/_shared/cancellationPolicy.ts`, `ui/src/features/dashboard/org/lib/cancellationPolicy.ts`, parity test              |
| Snapshot             | Immutable `guest_submissions.cancellation_policy_snapshot` (policy + rendered copy + hash). `409 policy_changed` when the form's version id or hash is stale.                                                                                | `cancellationService.ts#captureSnapshotForBooking`, `isCancellationPolicyStale`, trigger in `20261319000000_cancellation_policy_v2.sql` |
| Refund math          | Percent of what the guest paid; host cancel = 100%; after check-in 0% unless override; balance paid means request mode.                                                                                                                      | `_shared/cancellationRefund.ts` + `ui/src/features/guest/trip/lib/cancellationRefund.ts`                                                |
| Host settings UI     | Manage sheet: 7 preset cards in one grid (Non-refundable is one of them), custom tier builder, example card with sample payment. Same fields in Page Editor (`embedded`).                                                                    | `PropertyCancellationPolicySection.tsx`, `PageEditorPage.tsx`                                                                           |
| Guest surfaces       | Listing card, booking form card + agreement checkbox, trip page Cancellation card + sheet + refund details.                                                                                                                                  | `CancellationPolicyDisplay.tsx`, `GuestFormCancellationPolicy.tsx`, `GuestTripCancellationSection.tsx`, `buildGuestCancellationPayload` |
| Host reschedule      | Booking detail `⋯` → Reschedule: availability-aware pickers, statuses `PENDING_REVIEW` to `READY_FOR_CHECKIN`, resets status to `PENDING_REVIEW` and clears document progress. Permission `bookings.detail.stay:edit`. No guest email.       | `RescheduleBookingModal.tsx`, `useRescheduleBooking.ts`, `bookingDetailsPatch.ts` (`operation === 'reschedule'`)                        |
| Guest date change    | **None.** Trip page says to message the host.                                                                                                                                                                                                | `GuestTripPage.tsx`, `docs/guides/routes/trip.md`                                                                                       |
| Overlap guard        | DB trigger `enforce_booking_stay_no_overlap` (per-property advisory lock), OTA rows exempt. Reschedule maps `23P01` to `409 BOOKING_DATE_CONFLICT`.                                                                                          | `20261345000000_booking_stay_no_overlap_guard.sql`                                                                                      |
| Stay price for dates | Server `computeDefaultBookingRateFromDefaults` (date overrides, Smart Pricing, holidays); host confirms the final rate in `ReviewPricingForm` on `PENDING_REVIEW` proceed.                                                                   | `_shared/propertyPricing.ts`, `ui/.../pricing/lib/pricingCompute.ts`                                                                    |
| Policy readers       | AI receptionist, voice receptionist, inbox AI, dashboard assistant tools, template placeholders, public property service, clone groups, settings validation.                                                                                 | see `grep -l cancellationPolicy supabase/functions/_shared`                                                                             |

### 2.1 Findings that shape this plan

| #   | Finding                                                                                                                                                                             | Impact                                                                                                                                                     | Action                                                                                     |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| F1  | Host reschedule applies `pendingDocumentsClearPatchForGuestEditRevert`, which nulls `guest_balance_paid_amount`, `guest_balance_payment_receipt_url` and `parking_rate_paid`.       | After a reschedule the app forgets money the guest paid. The refund calculator (`cashPaid = down_payment + guest_balance_paid_amount`) then under-refunds. | Issue (`agent-found`, `dev-review`, money). Fix inside the shared date-change helper (M3). |
| F2  | `cancelBooking` computes the refund at `new Date()`, so approving a cancellation request after a deadline uses the later, worse tier.                                               | A guest who asked in time is penalized for the host's slow reply.                                                                                          | Issue (`agent-found`, `dev-review`, money). Lock the tier at `requested_at` (M4).          |
| F3  | `normalizeCancellationPolicy` rebuilds every non-custom preset from its id and drops any other field.                                                                               | A new field would be silently lost on save, turning a Date change policy back into a refund policy.                                                        | Thread `remedy` and the window explicitly through normalize, build and parity tests.       |
| F4  | Old app bundles (PWA cache) normalize without `remedy`, so they would render a Date change policy as "Full refund up to 3 days before check-in" and send a hash the server rejects. | Wrong legal terms on screen, or a guest stuck on repeated `409 policy_changed`.                                                                            | Hash compatibility rule + new `409 client_outdated` + ship order (§6.1, §10).              |
| F5  | `isCancellationPolicyNonRefundable` keys on the string `shortLabel === 'Non-refundable'`.                                                                                           | Copy changes break the check; a Date change policy is non-refundable too.                                                                                  | Replace with structural helpers `allowsGuestRefund` / `allowsGuestDateChange`.             |
| F6  | The booking form's stay estimate uses only the base rate (`GuestForm.tsx` ignores overrides, Smart Pricing and holidays).                                                           | A client-side date change quote would disagree with what the host sees.                                                                                    | Date change quotes are server-side only.                                                   |

---

## 3. How a Date change policy works (the rules)

Plain-language contract, the same on every surface.

| Moment                                  | Refund policy (today)                        | Date change policy (new)                                                                                  | No refund (today) |
| --------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------- |
| Guest cancels before the first deadline | Refund per tier                              | **No refund.** The cancel sheet suggests changing dates instead.                                          | No refund         |
| Guest wants new dates before a deadline | Message the host                             | **Change dates** on the trip page. What they paid carries over (minus a change fee on partial tiers, M1). | Message the host  |
| After the last deadline                 | No refund                                    | No self-service change, no refund. "Message your host."                                                   | No refund         |
| Host cancels                            | 100% of what the guest paid                  | **100% of what the guest paid** (unchanged rule: a host cancel always refunds in full)                    | 100%              |
| Host reschedules                        | Allowed (statuses up to `READY_FOR_CHECKIN`) | Allowed, unchanged. Does not use up the guest's change.                                                   | Allowed           |
| How many guest changes                  | n/a                                          | **One** approved change per booking                                                                       | n/a               |
| How far the new dates can go            | n/a                                          | New check-in within the host's window (3, 6 or 12 months) from the current check-in                       | n/a               |

Deadlines, time zone and inclusivity follow the cancellation engine: Asia/Manila, property check-in time, deadline inclusive for the guest (E12/E13 in the cancellation plan).

### 3.1 Worked money examples

₱10,000 stay, ₱2,000 down payment paid, nothing else paid yet.

| Policy and timing                            | New dates cost | Paid carries over | Change fee | Balance due at check-in (stay part) |
| -------------------------------------------- | -------------- | ----------------- | ---------- | ----------------------------------- |
| Moderate date change, 10 days before         | ₱8,000         | ₱2,000            | ₱0         | ₱6,000                              |
| Moderate date change, 10 days before         | ₱12,000        | ₱2,000            | ₱0         | ₱10,000                             |
| Firm date change, 10 days before (50% tier)  | ₱12,000        | ₱1,000            | ₱1,000     | ₱11,000                             |
| Firm date change, 20 days before (100% tier) | ₱12,000        | ₱2,000            | ₱0         | ₱10,000                             |
| Moderate date change, 2 days before          | n/a            | n/a               | n/a        | Not allowed; message your host      |
| Nothing paid yet (any tier)                  | ₱12,000        | ₱0                | ₱0         | ₱12,000 (normal booking flow)       |
| Fully prepaid ₱10,000, Moderate              | ₱8,000         | ₱10,000           | ₱0         | ₱0; ₱2,000 not refunded (M2)        |

Fee = `(100 - tier percent)%` of what the guest paid for the stay, whole peso, half up (same rounding as refunds). Security deposit, pet fee and additional fee lines are unchanged by the quote; the host re-confirms them in Review pricing after approval.

---

## 4. Data model

### 4.1 Policy shape (additive, hash-compatible)

```ts
type CancellationPolicy = {
  version: 2;
  presetId: CancellationPresetId; // unchanged list
  tiers: CancellationTier[]; // refundPercent now means "percent of paid that is returned (refund) or carried over (date change)"
  fallbackRefundPercent: number; // stays 0
  /** Absent = 'refund'. Only written when 'reschedule', so existing policies, snapshots and hashes do not change. */
  remedy?: 'reschedule';
  /** Only with remedy 'reschedule'. New check-in must be within this many days of the current check-in. 90 | 180 | 365. */
  rescheduleWindowDays?: number;
  legacyTitle?: string;
  legacyDescription?: string;
  needsReview?: boolean;
};
```

Rules:

- `normalizeCancellationPolicy` keeps `remedy` and `rescheduleWindowDays` for every preset except `non_refundable` (F3). `non_refundable` + `reschedule` normalizes to plain Non-refundable.
- A missing or invalid window with `remedy: 'reschedule'` normalizes to 180.
- `stableStringify` only sees the new keys when they are present, so `cancellationPolicyHash` of every existing policy is unchanged. A test pins the hash of each existing preset to today's value.
- `validateCancellationPolicy`: in Date change mode a custom schedule needs at least one row above 0% ("Add at least one deadline where the payment carries over"); otherwise it is just No refund.
- Keep the stored key name `tiers[].refundPercent` (no data migration). Rename only in UI copy.

### 4.2 Booking columns (`guest_submissions`)

| Column                     | Type                               | Notes                                                                                                                          |
| -------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `guest_date_change_count`  | `INT NOT NULL DEFAULT 0`           | Approved guest-initiated changes. Max 1 enforced in the service.                                                               |
| `date_change_fee_php`      | `NUMERIC(12,2) NOT NULL DEFAULT 0` | Fee from M1. Added to the guest balance in `computeTotalGuestBalanceFromBooking` (server `bookingFinance.ts` + client mirror). |
| `date_change_requested_at` | `TIMESTAMPTZ`                      | Denormalized for the bookings list badge and filter, like `cancellation_requested_at`.                                         |

### 4.3 New table `booking_change_requests`

Generic so `STAY-01` can reuse it for refund-mode bookings later.

```text
id, booking_id, property_id,
kind: 'date_change',
status: 'open' | 'approved' | 'declined' | 'withdrawn' | 'expired' | 'superseded',
from_check_in, from_check_out, to_check_in, to_check_out   -- YYYY-MM-DD text
quote JSONB            -- server quote at request time: current total, estimated new total, paid, carry %, fee, new balance, applied rule, deadline
approved_total_php NUMERIC(12,2), approved_fee_php NUMERIC(12,2)
guest_note TEXT (<= 500), host_message TEXT (<= 500)
requested_at, resolved_at, resolved_by, created_at, updated_at
```

- Partial unique index: one `open` request per booking.
- The service refuses a date change request while a cancellation request is open, and the reverse.
- RLS `SELECT` for scoped property members (`private.user_can_access_guest_submission_property`), same as `booking_cancellation_requests`. Writes go through edge functions only.
- `updated_at` trigger.

### 4.4 Catalog rows

- Notification types: `booking_date_change_requested`, `booking_date_change_resolved` (withdrawn and expired go to the host; approved and declined go to the guest by email).
- Property email templates: `email-date-change-request-guest` (sections: received, approved, declined, expired), `email-date-change-request-host`. Add to `propertyTemplateCatalog.ts`, placeholders, `static_files` in `config.toml`.
- Activity log events: `booking.date_change_requested`, `booking.date_change_approved`, `booking.date_change_declined`, `booking.date_change_withdrawn`, `booking.date_change_expired`, `booking.rescheduled` (one event for both host and guest moves, with `by`, from/to dates, fee, total before/after).

---

## 5. Host experience

### 5.1 Settings: Cancellation policy Manage sheet

Re-organize the sheet into two simple questions instead of one grid of seven cards.

```text
Cancellation policy
─────────────────────────────────────────────
If a guest can't make it
( Refund )  ( Date change )  ( No refund )
 They cancel   No refund, they    They lose what
 and get money can move their     they paid
 back          dates

Until when                      (hidden for No refund)
[ Flexible  ] [ Moderate  Popular ] [ Standard ]
[ Limited   ] [ Firm      ]         [ Custom   ]

New dates must be within        (Date change only)
[ 6 months  v ]
Guests can change dates once. You approve every change.

Example  · Check-in Feb 4, 2027
What they paid          What happens
Down payment ₱1,500     ● Change by Feb 1   ₱2,000 carries over
Pet fee        ₱300     ● After Feb 1       No changes, no refund
...
─────────────────────────────────────────────
                         [Cancel] [Save]
```

- The segmented control maps to the stored shape: Refund = no `remedy`, Date change = `remedy: 'reschedule'`, No refund = `presetId: 'non_refundable'`.
- Switching between Refund and Date change keeps the selected deadline preset and custom rows. Switching to No refund and back restores the last deadline preset (kept in local state).
- Preset summaries reword per mode: Refund "Full refund up to 3 days before check-in"; Date change "Free date change up to 3 days before check-in".
- Custom builder column label: "Refund %" in Refund mode, "Carries over %" in Date change mode, with the fee shown in pesos in the example.
- Example card for Date change shows carry-over and fee per deadline, then "After [date]: no changes, no refund".
- The guest preview card at the top of the section uses the new rendered copy.
- Same component in Page Editor (`embedded`). `useGuardedClose` stays; bottom sheet on phone; 44px targets.
- Setup guide step: unchanged (a policy is still one explicit choice).

### 5.2 Booking detail

- **Policy row:** "Date change policy: free change until Feb 1, 2:00 PM. Changes used: 0 of 1." Badge "Policy on file" rules unchanged.
- **Date change request card** (top of the detail page, like the cancellation request card):
  - Current dates → requested dates, nights before and after.
  - Live availability badge ("Available" / "No longer available").
  - Quote: current total, estimated new total, paid carries over, change fee, new balance due. Guest note.
  - "New stay total" input, prefilled with the estimate, capped at the estimate.
  - Message to guest: optional on approve, required on decline.
  - Approve confirm copy: "The booking goes back to Pending review so you can confirm pricing and re-send documents for the new dates."
  - Read-only for team members without `bookings.detail.stay:edit`.
- **Cancel sheet** on a Date change booking: guest-initiated preview shows ₱0 with "Date change policy: no refund"; host-initiated stays 100%.
- **Reschedule modal** (host): unchanged behavior apart from M3, plus a note "This does not use the guest's date change" when the policy is Date change. An open guest request is marked `superseded` when the host reschedules.

### 5.3 Bookings list, notifications, Telegram

- Row badge "Date change requested" (beside the existing "Cancellation requested").
- Status filter chip for both request types (the cancellation chip was deferred; build both together).
- In-app notification + Telegram on new request; reminder to the host at 24h; notification when the guest withdraws or the request expires.
- Dashboard Needs attention entry for open requests older than 24h.

---

## 6. Guest experience

### 6.1 Listing page and search cards

- `CancellationPolicyDisplay` renders Date change policies with their own copy: title "Free date change", description "No refunds. Change your dates once for free up to 3 days before check-in.", timeline rows "Free change until …", "Change fee of 50% of what you paid until …".
- `shortLabel` "Free date change"; never "Free cancellation" (`showListingHighlight` true, tone neutral).

### 6.2 Booking form

- `GuestFormCancellationPolicy` shows the exact dates for the chosen stay, the window end date ("new dates by Aug 4, 2027") and "one change, approved by your host".
- Warning callout: "This booking is non-refundable. You can change your dates instead." (replaces the plain non-refundable warning for this mode).
- Agreement checkbox label stays "I agree to the cancellation policy"; hint "This is the policy that applies to this booking."
- **Old bundle guard (F4):** the server answers `409 client_outdated` when the stored policy has `remedy` and the client's hash matches the policy hashed without it (the client could not render the new terms). The form shows "Refresh to see the latest booking terms" with a Refresh button and keeps every entered value (same pattern as `policy_changed`).

### 6.3 Trip page

New **Change dates** card above the Cancellation card, only for Date change policies:

| State                                                       | What the guest sees                                                                                                                                                     |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Allowed, free tier                                          | "Free date change until Feb 1, 2:00 PM. New dates by Aug 4, 2027." Button **Change dates**.                                                                             |
| Allowed, fee tier                                           | "Change fee of ₱1,000 until Jan 28, 2:00 PM." Button **Change dates**.                                                                                                  |
| Request open                                                | "Date change requested: Feb 4 to 6 → Mar 10 to 12. Waiting for your host." Button **Withdraw request**. Note "Your current dates stay booked until your host approves." |
| Approved                                                    | "Your new dates are confirmed." Booking details show the new dates. "You've used your date change." Note that documents may be requested again.                         |
| Declined                                                    | Host message. **Try other dates** while a deadline is still open.                                                                                                       |
| Expired                                                     | "Your request expired at check-in. Your original dates stayed booked."                                                                                                  |
| Not allowed (past deadline, change used, OTA, unset policy) | One line why, plus "Message your host" (OTA: "Change dates on Airbnb").                                                                                                 |

**Change dates sheet** (bottom sheet on phone, modal on desktop), two steps:

1. **Pick dates.** Availability calendar from the guest-safe booked-date feed, own nights selectable, dates outside the window and past dates disabled, same-day stays only when the property allows them. Nights count shown.
2. **Review.** Old vs new dates, nights, estimated new total ("Your host confirms the final price"), what you paid carries over, change fee, balance due at check-in. If new total is below what was paid: "₱2,000 of what you paid is not refunded" (M2). Optional note to the host. Button **Send request**.

**Cancellation card** on Date change bookings: "Cancel booking: no refund." The cancel sheet's first screen offers **Change dates instead** while a change is still allowed. Cancelling with an open date change request withdraws it in the same operation.

### 6.4 Emails

| Event                             | Guest                                                                           | Host                      |
| --------------------------------- | ------------------------------------------------------------------------------- | ------------------------- |
| Request sent                      | "We sent your date change request" with dates and quote                         | Email + in-app + Telegram |
| Approved                          | New dates, new total, balance due, document note                                | none                      |
| Declined                          | Host message, link to try other dates                                           | none                      |
| Withdrawn                         | none                                                                            | In-app                    |
| Expired                           | "Your request expired; your original dates stay booked"                         | In-app                    |
| Guest cancel (Date change policy) | Existing cancellation email with "no refund under your date change policy" line | Existing                  |

Suppressed when `guest_email` is blank (same as other guest effects). Sends go through the orchestrator or the request service, never inline in a handler.

---

## 7. Server design

### 7.1 Policy engine (`_shared/cancellationPolicy.ts` + client mirror)

- Types, normalize, build, validate, render for `remedy` and `rescheduleWindowDays` (§4.1).
- New structural helpers replacing the string check (F5): `allowsGuestRefund(policy)`, `allowsGuestDateChange(policy)`, `isNonRefundableForGuest(policy)`.
- `resolveCancellationPolicyDisplay` returns `remedy`, `windowDays` and per-row labels for Date change.
- `buildCancellationPolicySnapshot` unchanged apart from rendered copy.

### 7.2 Refund calculator (`_shared/cancellationRefund.ts` + mirror)

- Guest initiator + `remedy: 'reschedule'` → percent 0, `appliedRule.kind: 'date_change_policy'`, label "No refund under the date change policy". Host initiator unchanged (100%), override rules unchanged.
- Optional `evaluatedAt` input (M4): requests pass `requested_at`; direct cancels pass now.

### 7.3 Date change calculator (new pure module `_shared/dateChangeQuote.ts` + mirror)

`computeDateChangeOutcome({ policy, booking money, checkInTime, evaluatedAt, changesUsed, currentDates, newDates, newStayTotalPhp })` returns:

- `allowed` + `blockReason` (`policy_not_date_change`, `after_last_deadline`, `change_used`, `outside_window`, `same_dates`, `in_past`, `external`, `status`, `unset_policy`).
- `appliedRule`, `carryPercent`, `deadlines`, `windowEndYmd`.
- `paidPhp`, `carriedPhp`, `feePhp`, `currentTotalPhp`, `newTotalPhp`, `newBalancePhp` (never below 0), `notRefundedPhp` (M2).

Availability and pricing are inputs, not computed inside, so the module stays pure and parity-testable.

### 7.4 Shared stay date change helper (`_shared/stayDateChange.ts`)

One write path for the host Reschedule action and guest request approval:

- Status check (`RESCHEDULABLE_STATUSES`), date order, property contract (`assertStayWithinContract`), owner blocks and bookings (`loadBookedDateKeys`, excluding the booking itself).
- Compare-and-swap on status; maps `23P01` to `409 BOOKING_DATE_CONFLICT`.
- Patch: dates, `number_of_nights`, status `PENDING_REVIEW`, document completion clears, request PDF clears for date-bound fields (`requestPdfClearPatchForChangedFormFields` with check-in/out), **payment records preserved** (M3).
- Guest approval also sets `booking_rate` (approved total), recomputed voucher discount, `date_change_fee_php`, `guest_date_change_count + 1`, clears `date_change_requested_at`.
- Linked marketplace parking: warning + host notification, no automatic move (same rule as cancellation E40/E41).
- Activity log `booking.rescheduled`.
- `update-booking-details` `reschedule` operation calls it (behavior unchanged except M3).

### 7.5 Endpoints

| Endpoint                      | Wrapper                                                                           | Purpose                                                                                                                                                                 |
| ----------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `guest-date-change-quote`     | `servePublic`, trip token or signed-in owner (same as `get-guest-trip`)           | Read-only: availability + server price (`loadPropertyPricing` + `computeDefaultBookingRateFromDefaults`) + `computeDateChangeOutcome`. Rate-limited per booking and IP. |
| `guest-date-change-request`   | `servePublic`, same auth                                                          | `create` (recomputes the quote server-side, ignores client amounts, stores it) and `withdraw`. Idempotent.                                                              |
| `respond-date-change-request` | `serveAuthenticated` + `resolveScopedPropertyAccess('bookings.detail.stay:edit')` | `approve` (`approvedTotalPhp` ≤ quoted, optional message) and `decline` (message required). Approve re-checks availability and calls the shared helper.                 |
| `get-guest-trip`              | existing                                                                          | New `dateChange` block: `allowed`, `blockReason`, deadlines, `windowEndYmd`, `changesUsed`, `maxChanges`, open/last request.                                            |
| `cancellation-refund-cron`    | existing                                                                          | Also expires open date change requests at the check-in instant and sends the 24h host reminder.                                                                         |

`config.toml` JWT entries and `static_files` for the new templates.

### 7.6 AI and assistant surfaces

- AI receptionist, voice receptionist, inbox AI: when a booking is in context, read the snapshot and say "no refund, one date change until …"; never promise a refund. Listing context uses the new rendered copy.
- `inboxAiSafetyGuard`: date change questions route to the trip page link, not a promise.
- Dashboard assistant tools that read or write the policy must keep `remedy` and the window (F3) and validate with the shared validator.
- Template placeholders (`cancellation_policy_title`, description) pick up the new rendered copy; add `date_change_deadline` and `date_change_window_end` placeholders.

---

## 8. Edge cases

### 8.1 Policy and configuration

| #   | Scenario                                                  | Expected                                                                                        |
| --- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| R1  | Host switches Refund to Date change with bookings on file | Existing bookings keep their snapshot; only new bookings get Date change terms                  |
| R2  | Host switches while a guest is on the booking form        | `409 policy_changed`, form keeps values, shows the new terms, asks to tick again                |
| R3  | Guest on an old app bundle books a Date change property   | `409 client_outdated`, "Refresh to see the latest booking terms"; never shows refund terms (F4) |
| R4  | Snapshots taken before this feature                       | No `remedy` key means refund; hashes unchanged (pinned test)                                    |
| R5  | Copy settings to properties                               | `remedy` and window copied with the policy                                                      |
| R6  | Dashboard assistant edits tiers on a Date change policy   | `remedy` and window kept; validated by the shared validator                                     |
| R7  | Non-refundable + Date change                              | Not selectable in UI; normalize returns plain Non-refundable                                    |
| R8  | Custom Date change with only 0% rows                      | Validation error "Add at least one deadline where the payment carries over"                     |
| R9  | Legacy free-text policy (`needsReview`) or unset policy   | No self-service date change; host decides                                                       |
| R10 | Window value missing or invalid                           | Normalizes to 180 days                                                                          |

### 8.2 Requests and timing

| #   | Scenario                                                       | Expected                                                                                         |
| --- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| R11 | Guest asks after the last deadline                             | Not allowed; "Message your host"                                                                 |
| R12 | Guest asks before a deadline, host answers after it            | Tier locked at `requested_at` (M4)                                                               |
| R13 | Request still open at the check-in instant                     | Expires; original dates stay; guest email + host notification                                    |
| R14 | Guest already used their change                                | Not allowed; "You've used your date change. Message your host."                                  |
| R15 | Declined, withdrawn or expired requests                        | Do not count toward the one change                                                               |
| R16 | Cancellation request open                                      | Date change request refused, and the reverse                                                     |
| R17 | Guest cancels with a date change request open                  | Request withdrawn in the same operation; one email                                               |
| R18 | Host cancels with a request open                               | Request `superseded`; guest gets only the cancellation email                                     |
| R19 | Host reschedules with a request open                           | Request `superseded`; guest sees the host's new dates                                            |
| R20 | Host moves the status while a request is open                  | Approval uses compare-and-swap; on conflict the card reloads                                     |
| R21 | Double tap or two tabs                                         | Unique open-request index; second call returns the existing request                              |
| R22 | Same dates as now                                              | Rejected in the sheet and on the server                                                          |
| R23 | New check-in in the past, or today after check-in time         | Rejected                                                                                         |
| R24 | New check-in after the window end                              | Disabled in the calendar; rejected on the server                                                 |
| R25 | New check-out after the property's contract end                | Rejected (`assertStayWithinContract`)                                                            |
| R26 | New dates overlap a booking or owner block                     | Rejected at quote; re-checked at approve; DB trigger is final                                    |
| R27 | Dates booked by someone else between request and approval      | Approve returns 409; card shows "No longer available" and pre-fills a decline message            |
| R28 | New dates overlap the booking's own current nights             | Allowed (own booking excluded)                                                                   |
| R29 | Same-day stay                                                  | Allowed only if the property allows day use; occupies one night                                  |
| R30 | Longer or shorter stay                                         | Allowed; price recomputed; same min/max night rules as the booking form (verify where they live) |
| R31 | OTA booking (`external_source`)                                | No self-service change; "Change dates on Airbnb"                                                 |
| R32 | Status `IMPORTED`, `COMPLETED`, `CANCELLED`, or after check-in | Not allowed                                                                                      |
| R33 | Guest with no account                                          | Trip token works the same as a signed-in owner                                                   |
| R34 | Quote endpoint abuse (calendar scraping)                       | Per-booking and per-IP rate limits                                                               |
| R35 | Property archived or transferred while a request is open       | Approve fails the contract or lifecycle check; host can decline; expiry still runs               |

### 8.3 Money

| #   | Scenario                                    | Expected                                                                                                                         |
| --- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| R36 | Nothing paid yet                            | Fee ₱0; review screen hides money lines except the new total                                                                     |
| R37 | Cheaper dates, paid more than the new total | Balance ₱0; "₱X of what you paid is not refunded" shown before sending (M2)                                                      |
| R38 | Pricier dates                               | Balance due at check-in grows; shown before sending                                                                              |
| R39 | Host negotiated a custom rate               | Quote is the calendar price, labeled an estimate; host may approve lower, never higher                                           |
| R40 | Host wants more than the quote              | Decline with a message; guest can request again                                                                                  |
| R41 | Percent voucher applied                     | Discount recomputed on the new total; legacy fixed voucher capped at the new total; voucher expiry checked (verify `voucher.ts`) |
| R42 | Pet, additional or in-stay parking fees     | Unchanged by the quote; host re-confirms in Review pricing after approval; quote says "fees may change"                          |
| R43 | Security deposit                            | Unchanged                                                                                                                        |
| R44 | Rounding                                    | Whole peso, half up; quote lines always sum                                                                                      |
| R45 | Guest cancels after a paid change fee       | No refund under the policy (fee included)                                                                                        |
| R46 | Host cancels after a change                 | 100% of cash actually paid; an unpaid fee is never "refunded"                                                                    |
| R47 | Balance already paid before check-in        | Payment record preserved (M3); new balance accounts for it                                                                       |
| R48 | Linked marketplace parking                  | Warning to guest and host; parking is not moved automatically                                                                    |

### 8.4 Workflow and downstream effects

| #   | Scenario                                                    | Expected                                                                                                             |
| --- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| R49 | Approved change on a `READY_FOR_CHECKIN` booking            | Back to `PENDING_REVIEW`; host confirms pricing; proceed regenerates the GAF request PDF for the new dates           |
| R50 | Acknowledgement email on the next proceed                   | Goes out again with the new dates (acceptable; verify copy reads well)                                               |
| R51 | Stay guide, arrival code, check-in reminders, review timing | All read current dates; verify nothing caches the old dates (scheduled messages with a fixed send time)              |
| R52 | iCal export and Google Calendar                             | iCal reads rows (automatic); verify whether a Google Calendar event exists and is updated                            |
| R53 | Snapshot                                                    | Never rewritten; cancellation deadlines recompute from the new check-in (Date change bookings stay 0% refund anyway) |
| R54 | Superhost and cancellation rate                             | A date change is not a cancellation                                                                                  |
| R55 | Analytics and finance                                       | Occupancy and revenue move with the dates; the change fee counts as guest payment once collected                     |
| R56 | Team member without `bookings.detail.stay:edit`             | Sees the request card read-only                                                                                      |
| R57 | Blank guest email                                           | Guest emails suppressed and recorded; trip page still shows the state                                                |
| R58 | Guest note content                                          | 500 characters, plain text, never logged                                                                             |

---

## 9. Tasks

Each phase is one or two small PRs (about 25 files or 800 lines at most). Every PR follows the ship flow: issue first, red-first tests for fixes, draft PR with the ship card, review gate.

### Phase 0: decisions and issues

- [x] 0.1 Mike answers M1 to M4 (defaults above).
- [ ] 0.2 File F1 and F2 as `agent-found` + `dev-review` issues (money), linked to this plan.
- [x] 0.3 Verify open items: where min/max night rules live (R30), voucher expiry (R41), Google Calendar event handling (R52), date-keyed scheduled messages (R51).
- [ ] 0.4 Create the umbrella GitHub issue and one issue per phase below.

### Phase 1: engine (server + client, no UI)

- [x] 1.1 `cancellationPolicy.ts` (both copies): `remedy`, `rescheduleWindowDays`, normalize/build/validate/render, structural helpers (F3, F5).
- [x] 1.2 Pinned-hash test: every existing preset and the parity fixtures hash exactly as today.
- [x] 1.3 `cancellationRefund.ts` (both copies): Date change guest rule (0%), `evaluatedAt` input.
- [x] 1.4 New `dateChangeQuote.ts` (both copies) with a fixture table for §3.1 and §8.3.
- [x] 1.5 Extend parity tests (`cancellationPolicyParity.test.ts`, `cancellationRefundParity.test.ts`, new date change parity).
- [x] 1.6 Replace every `isCancellationPolicyNonRefundable` call with the structural helpers.
- [x] 1.7 `submit-form` / `submit-form-completion`: `409 client_outdated` guard (F4).

### Phase 2: schema

- [x] 2.1 Migration: `guest_submissions` columns (§4.2).
- [x] 2.2 Migration: `booking_change_requests` + indexes + RLS read + `updated_at` trigger.
- [x] 2.3 Migration: notification types; property email template seeds if templates are seeded.
- [x] 2.4 `computeTotalGuestBalanceFromBooking` (server + client) adds `date_change_fee_php`; tests for every caller's totals.
- [x] 2.5 `docs/archive/operations/migration-runbook.md` entry.

### Phase 3: server flows

- [x] 3.1 `_shared/stayDateChange.ts`; move the host `reschedule` operation onto it (M3 fix, red-first test for F1).
- [x] 3.2 F2 fix in `cancelBooking` for approved requests (red-first test), if M4 is yes.
- [x] 3.3 `guest-date-change-quote`, `guest-date-change-request`, `respond-date-change-request` + `config.toml` + rate limits.
- [x] 3.4 Request service: create, withdraw, decline, approve, supersede, expire; mutual exclusion with cancellation requests; auto-withdraw on guest cancel.
- [x] 3.5 `get-guest-trip` `dateChange` block.
- [x] 3.6 Cron: expiry + 24h reminder inside `cancellation-refund-cron`.
- [x] 3.7 Emails (templates, catalog, placeholders, `static_files`), notifications, Telegram, activity log, PostHog `booking_date_change_requested` / `booking_date_change_resolved`.
- [x] 3.8 Deno handler tests for every endpoint and the cron.

### Phase 4: host booking surfaces

- [x] 4.1 Booking detail policy row (Date change copy, changes used).
- [x] 4.2 Date change request card (approve / decline, capped total, availability badge) + hook.
- [x] 4.3 Cancel sheet preview for Date change bookings.
- [x] 4.4 Reschedule modal note + superseded handling.
- [x] 4.5 Bookings list badge + request filter chip (both request kinds); skeleton update.
- [x] 4.6 Notifications display entries; Needs attention entry.

### Phase 5: guest surfaces

- [x] 5.1 Listing `CancellationPolicyDisplay` + `mapPublicPropertyDetail` copy.
- [x] 5.2 Booking form card, warning and `client_outdated` handling.
- [x] 5.3 Trip page Change dates card + two-step sheet + states table (§6.3).
- [x] 5.4 Cancellation card and sheet changes for Date change bookings ("Change dates instead").
- [ ] 5.5 `guestJourneyCopy.ts` / trip phase copy for pending and approved states.

### Phase 6: AI and assistant

- [x] 6.1 Receptionist, voice, inbox AI context and safety guard (§7.6).
- [x] 6.2 Dashboard assistant tools keep `remedy` and the window; eval fixtures updated.

### Phase 7: host settings (ships last)

- [x] 7.1 Manage sheet redesign (§5.1) incl. embedded Page Editor variant and example card.
- [x] 7.2 Settings validation, clone groups, seeds and defaults accept the new fields.
- [ ] 7.3 Component tests for mode switching (keeps preset, restores after No refund).

### Phase 8: docs, support, QA

- [x] 8.1 `.cursor/rules/booking-workflow.mdc` + `booking-workflow` skill: date change request lifecycle, shared helper as a sanctioned non-orchestrator status write.
- [x] 8.2 `docs/architecture/overview.md`, `docs/PROJECT.md`, `docs/architecture/data-model.md`, `docs/architecture/edge-functions.md`.
- [x] 8.3 Route guides: `org/property/settings.md`, `org/property/public-pages.md`, `org/property/bookings-detail.md`, `org/property/bookings.md`, `trip.md`, `properties.md`, `form.md`.
- [x] 8.4 Support content: Host-facing knowledge Q&A + `docs/guides/support/faqs.md`; run `check:support-content` and `check:ai-knowledge-coverage`.
- [x] 8.5 Legal: `ui/src/lib/legal/termsContent.ts` and `LegalNoticePresets.tsx` mention date change policies.
- [x] 8.6 `plans-feature-matrix.md` (no gate) and team permission docs (no new leaf).
- [x] 8.7 Extend `docs/guides/testing/cancellation-policy-manual.md` with §8.
- [x] 8.8 Mark `STAY-01` partly covered in `04-stay-changes-and-lifecycle.md`; move this plan to in-progress when Phase 1 starts.

## 9.1 Verification results (2026-12-06)

| Gate                                                    | Result                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deno test _shared/cancellationPolicy_test.ts`          | 26 passed                                                                                                                                                                                                                                                                                                     |
| `deno test _shared/dateChangeQuote_test.ts`             | 11 passed                                                                                                                                                                                                                                                                                                     |
| `deno test _shared/stayDateChange_test.ts`              | 5 passed (F1 money-preservation red-first)                                                                                                                                                                                                                                                                    |
| `bun run test:edge`                                     | 2301 passed, 0 failed                                                                                                                                                                                                                                                                                         |
| `bun run test` (Vitest)                                 | 155 passed                                                                                                                                                                                                                                                                                                    |
| `bun run type-check`                                    | clean                                                                                                                                                                                                                                                                                                         |
| `bun run lint`                                          | 0 errors                                                                                                                                                                                                                                                                                                      |
| `bun run check:support-content`                         | OK (217 FAQs)                                                                                                                                                                                                                                                                                                 |
| `bun run check:ai-knowledge-coverage`                   | OK (79 guides)                                                                                                                                                                                                                                                                                                |
| `deno check` on the three new endpoints + services      | clean                                                                                                                                                                                                                                                                                                         |
| `bun run build`                                         | OK                                                                                                                                                                                                                                                                                                            |
| `bun run test:e2e:smoke`                                | 300-303 passed per run; 1-2 flaky failures in unrelated specs (voice receptionist captions, dev sample seed). Each passed on a targeted rerun; the guest form spec passed 3/3 alone.                                                                                                                          |
| `bun run test:edge:handlers`                            | 3 new contract tests (public method/id guards, authenticated wrapper) plus parity manifest updated                                                                                                                                                                                                            |
| `ui/e2e/features/guest-form/dateChangeTrip.spec.ts`     | 2 `@ci @critical` journeys pass                                                                                                                                                                                                                                                                               |
| `ui/e2e/features/bookings/dateChangeHost.spec.ts`       | 1 `@ci @critical` approval journey passes                                                                                                                                                                                                                                                                     |
| `ui/e2e/features/org/propertyCancellationModes.spec.ts` | mode switch saves `remedy` + `rescheduleWindowDays`                                                                                                                                                                                                                                                           |
| Screenshots                                             | `agent-evidence` release assets; index and capture context in [`docs/evidence/date-change-policy/README.md`](../../evidence/date-change-policy/README.md), assets linked in [#652 comment](https://github.com/sprmke/kame-space/pull/652#issuecomment-7452907791) (before `b4e0222f4`, after from the branch) |

## 9.1b Production verification (2026-12-06)

| Step                                                                                                                                              | Result                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| PR #652 merged to `develop`                                                                                                                       | merge commit `9425ab298` at 04:45 UTC                                                                                        |
| `cd-prod.yml` backend deploy                                                                                                                      | success, 29m19s (migration + functions; pre-deploy backup and schema diff artifacts uploaded)                                |
| Release PR #653 `develop` -> `main`                                                                                                               | merged at 05:16 UTC                                                                                                          |
| Production bundle                                                                                                                                 | `assets/index-CL0_KOHC.js` contains `rescheduleWindowDays` and the "Free date change" copy                                   |
| `guest-date-change-quote` probe (bad booking id)                                                                                                  | 404 `Booking not found` (function live, guard runs)                                                                          |
| `guest-date-change-request` probe (bad booking id)                                                                                                | 404 `Booking not found`                                                                                                      |
| `respond-date-change-request` probe (no session)                                                                                                  | 401 `Invalid or expired session`                                                                                             |
| `booking_change_requests` PostgREST read (anon)                                                                                                   | 200 `[]`. An empty table also returns `200 []` when RLS is off, so this probe alone does not prove the table or RLS is live. |
| Production UI, 1440 and 375: `/`, `/properties`, `/properties/in/san-fernando`, `/properties/kame-home`, `/for-hosts/pricing`, `/for-hosts/login` | 200; 0 page errors; 0 app console errors; 0 failed app requests; no horizontal overflow                                      |
| Public listing policy                                                                                                                             | real refund terms render (property has a refund policy, so it correctly shows refund copy, not date change)                  |

`/sign-in` answers 308 to `/for-hosts/login`; the Cloudflare Turnstile challenge asset failed in the headless sandbox and the login page still rendered. No application error.

## 9.2 Known gaps (deliberate, recorded)

| Item                                                            | Why                                                                                                                                                                                                   |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No GitHub issues filed (0.2, 0.4)                               | This run had no issue-tracker write access. The plan file carries the same detail; file the umbrella issue when the PR opens.                                                                         |
| No dedicated request filter chip (4.5)                          | The cancellation chip was already deferred; the list shows row badges for both request kinds. Build both chips together when the filter work is scheduled.                                            |
| No live availability badge on the host request card             | Availability is re-checked on approve and the error names the conflict. A client badge needs a date-aware overlap query on MM-DD-YYYY text; the server is the authority.                              |
| Own current nights still render as booked in the guest calendar | The guest-safe calendar feed has no "exclude this booking" option. The server allows overlap with the booking's own nights; a move that keeps a night is accepted even though the calendar shades it. |

## 10. Rollout order

1. **Phase 1** first and alone. Old app bundles keep working because nothing stores `remedy` yet; new bundles understand it.
2. Wait at least one week (PWA update lag) before any property can save a Date change policy. The `client_outdated` guard covers stragglers.
3. **Phases 2 and 3** (server), then **4** (hosts can act on requests), then **5** and **6** (guests can see and request).
4. **Phase 7** last: the host option appears only when every reader handles it.
5. **Phase 8** docs land with each phase's PR; the support and QA pass closes the plan.

## 11. Testing

- **Deno:** policy normalize/validate/render/hash pins; date change calculator fixtures (§3.1, §8.3); refund calculator Date change rule; shared date change helper (F1 red-first, overlap 409, contract, CAS); request lifecycle (create, duplicate, mutual exclusion, withdraw, decline, approve with cap, supersede, expiry); `client_outdated`; cron.
- **Vitest:** client mirrors and parity; settings mode switching; trip card state mapping; balance with `date_change_fee_php`.
- **Playwright mocked E2E:** guest requests a change → host approves → trip page shows new dates; guest request declined → try other dates; booking form `client_outdated` and `policy_changed` recovery; host settings switch to Date change and save. Before/after screenshots at 375 and 1280 for every UI PR, slow-mo video for the request journey.
- **Manual:** the extended QA script, on seeded data only.

## 12. Plans, permissions, activity log

- **Plans:** core booking feature on every tier, no gate (same as cancellation). Reminder cron follows the existing automation gate.
- **Permissions:** policy edits use `settings.cancellationPolicy:edit`; approve and decline use `bookings.detail.stay:edit` (same leaf as host Reschedule). No new leaf.
- **Activity log:** events in §4.4, plus `property.cancellation_policy_updated` carrying `remedy` in the from/to summary.

## 13. Out of scope (follow-ups)

- Self-service date change requests for refund-mode bookings (`STAY-01`), reusing `booking_change_requests`.
- Keeping the booking's status after a date change when documents still cover the new dates (`STAY-03`).
- Host counter-offers on price; holding the new dates while a request is open.
- More than one guest change per booking, or a per-property change limit.
- Combined policies (partial refund **and** date change) and travel credit that outlives the booking.
- Guest-initiated stay extension after check-in (`STAY-04`).
