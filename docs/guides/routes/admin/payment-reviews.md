---
title: 'Super Admin payment reviews — operator guide'
status: active
tags: [guides, routes, admin, payments]
updated: 2026-12-27
---

# Super Admin payment reviews — operator guide

Route: `/admin/pricing/payment-reviews`

> **Status:** Documented · new for manual payments while PayMongo is off (issue #857).

## Progress overview

| Section        | E2E save | Validation | Docs | Notes                                    |
| -------------- | -------- | ---------- | ---- | ---------------------------------------- |
| Receipt queue  | Done     | Server     | Done | Status tabs, payment type filter, cursor |
| Receipt review | Done     | Both       | Done | Approve with amount received, or reject  |

---

## Overview

When online payments are off ([Payment settings](payment-settings.md)), guests pay for parking reservations and org owners pay for plans by bank transfer or e-wallet, then upload a receipt. Every receipt lands here. Approving it runs the same steps a PayMongo payment runs: the parking reservation is confirmed, or the plan payment is applied.

**Access:** `RequireSuperAdmin`. Sidebar: **Billing & catalog → Payment reviews**. The Overview **Needs attention** panel shows **Payment receipts to review** with the waiting count.

**Step-up OTP:** Approve and Reject need a fresh email verification code (~15-min sudo window) — see [`overview.md`](overview.md#step-up-verification-all-admin-pages). Reading the queue does not.

**Browser tab title:** `Kame Space - Payment reviews`

---

## Behavior

- **Tabs** — **Waiting** (default, oldest first, shows the count for the type picked), **Approved**, **Rejected**, **All** (newest first). The type filter narrows to **Parking** or **Plans** (a select on desktop, a choice sheet on phones and tablets). Both live in the URL (`?status=`, `?kind=`). **Load more** pages 25 at a time; if a page fails, the loaded rows stay and the button reads **Try again**. An approve amount far above the amount due shows a warning to check it. While the list loads, the tabs and filter stay usable and only the rows show placeholders.
- **Rows** — amount due, payment type, a status badge outside the **Waiting** tab, the guest (parking) or organization (plans), reference number and upload time in Manila time. A waiting row whose payer says they sent less than is due shows the claimed amount in amber.
- **Receipt dialog** (bottom sheet on phones, header and buttons stay put while the body scrolls) — the open receipt is in the URL (`?receipt=<id>`), so a link opens it directly and closing removes it. It shows amount due next to what the payer says they sent, the receipt image (tap to open full size) or an **Open receipt PDF** button, then what it is for, organization, reference, date paid, upload time, payer email and note. Reviewed receipts also show who reviewed it, the amount received, the result and the note or rejection reason. The file link is signed for 10 minutes.
- **Approve** — asks for **Amount received** (prefilled with the amount due) and an optional note. It must be at least the amount due; if less arrived, reject it and refund what arrived. **Confirm payment** applies it. If the parking slot was already released before you approved, the money is recorded but the reservation is not confirmed, and a toast tells you to refund the guest.
- **Reject** — pick a preset reason or write one (at least 4 characters; the payer sees it). The short transfer preset tells the payer what arrived will be refunded and to send the full amount again. A picked preset reads as pressed to screen readers. **Reject receipt** frees the reference number and file so the payer can upload again, restarts their payment window and emails (parking) or notifies (plans) them.
- A receipt can be reviewed once. If a refresh finds it was reviewed elsewhere, the amount and reason fields close. If another admin got there first, the dialog shows "This receipt was already reviewed." and reloads to show their result instead of the buttons. If that reload fails, the buttons stay hidden and **Refresh** tries again.
- Closing the dialog after typing a reason or note, or changing the amount received, asks to discard or keep editing. The prompt never approves or rejects; only **Confirm payment** and **Reject receipt** do.
- **Back** returns to the receipt and keeps what you typed, so closing afterwards still asks first.
- If a receipt fails to load, the dialog shows **Try again**.
- If the receipt image itself does not show (for example the 10 minute link expired), the dialog says so and offers **Load again**, which fetches a fresh link.

---

## API

| Method | Edge function            | Notes                                                                                                  |
| ------ | ------------------------ | ------------------------------------------------------------------------------------------------------ |
| GET    | `manual-payment-reviews` | `?status=&kind=&cursor=` list with `pendingCount`, or `?id=` with `fileUrl`                            |
| POST   | `manual-payment-reviews` | `{ action: 'approve', receiptId, amountReceived, note? }` or `{ action: 'reject', receiptId, reason }` |

---

## Implementation map

| Layer  | Path                                                                                                 |
| ------ | ---------------------------------------------------------------------------------------------------- |
| Page   | `ui/src/features/dashboard/super-admin/pages/SuperAdminPaymentReviewsPage.tsx`                       |
| Dialog | `ui/src/features/dashboard/super-admin/components/super-admin-pricing/ManualPaymentReviewDialog.tsx` |
| Hook   | `ui/src/features/dashboard/super-admin/hooks/useManualPaymentReviews.ts`                             |
| Edge   | `supabase/functions/manual-payment-reviews/index.ts`, `_shared/manualPayments.ts`                    |

---

## Host-facing knowledge

Hosts and guests do not see this page. While online payments are off, a payment counts once Kame Space approves its receipt here. Until then the parking request waits without expiring and the guest cannot cancel it, and a plan does not lapse, get suspended or get payment reminders. A rejected receipt comes back to the payer with the reason, and they can upload a new one.

---

## Testing

| Layer | Path / spec                                                      | Manual |
| ----- | ---------------------------------------------------------------- | ------ |
| Edge  | `bun run test:edge:manual-payments` (local stack)                | —      |
| E2E   | `ui/e2e/features/admin/superAdminManualPayments.spec.ts` (`@ci`) | —      |
