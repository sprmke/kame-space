---
title: 'Super Admin payment settings — operator guide'
status: active
tags: [guides, routes, admin]
updated: 2026-12-27
---

# Super Admin payment settings — operator guide

Route: `/admin/pricing/payment-settings`

> **Status:** Documented · rebuilt on the shared console scaffold (`SuperAdminPage` +
> `SuperAdminSettingsCard`/`SuperAdminSettingsRow`) — enabled rails are now `Switch` rows in a
> `Card`, not raw checkboxes; behavior and the `platform-payment-settings` PUT payload are unchanged.

## Progress overview

| Section          | E2E save | Validation | Docs | Notes                            |
| ---------------- | -------- | ---------- | ---- | -------------------------------- |
| Payment settings | Done     | Server     | Done | Dunning config + rails reference |
| Online payments  | Done     | Server     | Done | PayMongo switch, confirm dialog  |
| Bank accounts    | Done     | Both       | Done | Payee accounts, QR, instructions |

---

## Overview

Singleton platform config for how payers pay and for org subscription billing dunning (**`platform_payment_settings`**). The top two cards decide whether parking and plan payments go through PayMongo or are bank transfers to Kame Space (issue #857). Super-admin sets the renewal-link lead time, grace period, suspension window and checkout expiry; enabled PayMongo rails are stored for ops reference (PayMongo Payment Links expose all rails enabled on the merchant account — not filtered per link via API).

**Access:** `RequireSuperAdmin`.

**Step-up OTP:** saving here needs a fresh email verification code (~15-min sudo window) — see [`overview.md`](overview.md#step-up-verification-all-admin-pages) / `.cursor/rules/admin-auth.mdc` §8.

**Browser tab title:** `Kame Space - Payment settings`

---

## Behavior

- **Online payments** card — the **PayMongo checkout** switch (`paymongo_enabled`, off by default). Off: new parking reservations and plan payments ask the payer to send a bank transfer or e-wallet payment to the accounts below and upload the receipt, which you approve in [Payment reviews](payment-reviews.md); the online option shows **Coming soon** to payers. Off only takes effect once at least one payee account is saved: with none, payers stay on PayMongo and the card says **Payers stay on PayMongo until you add a payee account below.** On: new payments go through PayMongo. Flipping it asks for confirmation and saves at once (no Save button). It cannot be turned on until `PAYMONGO_SECRET_KEY` is set on the server; the row says so. Nothing already in flight is dropped either way: PayMongo links already sent still work, and receipts already uploaded stay in the review queue.
- **Bank transfer accounts** card — up to 6 accounts payers can send money to (GCash, Maya or bank: name, account name, account or mobile number, optional QR image). **Add account** / the pencil open a dialog with a **GCash · Maya · Bank** toggle; the account or mobile number takes 4 to 40 letters, digits, spaces or hyphens, and a missing or invalid field is marked and read out. **Upload QR** stores the image right away (PNG, JPG or WebP, max 2 MB, private storage) and the account keeps it once you **Save**. Each **Save** also deletes QR images more than a day old that no saved account uses (a QR picked in a dialog you discarded, replaced or removed). If a QR in your draft was removed meanwhile (a dialog left open more than a day while another admin saved), **Save** stops with "A QR image is no longer stored. Upload it again, then save." The dialog cannot be closed or saved while a QR is still uploading. The trash icon removes an account from the draft. **Instructions for payers** (optional, 600 characters) shows under the accounts. With no accounts, a warning reminds you that payers stay on PayMongo until you add one. **Save** sends the whole list and the instructions in one PUT.
- **Enabled rails** — checkboxes for `qrph`, `paymaya`, `dob`. Saved to **`enabled_payment_methods`**. Activate/disable the corresponding rails in the PayMongo dashboard for checkout to match.
- **Renewal link lead (days)** — how many days before **`current_period_end`** the hourly billing cron creates a renewal checkout and sends the "renewal ready" notice (default 5). Each notice is sent once per period.
- **Grace period (days)** — days **counted from the period end** (not from when the cron ran) that a lapsed subscription keeps every paid feature as **`past_due`** before it becomes **`suspended`** (default 5).
- **Suspension window (days)** — how long a **`suspended`** subscription waits for payment before it ends on its own and the org moves to Free (`ended_reason = nonpayment`, default 30, 1 to 365). Suspended orgs behave like Free, not like a lockout.
- **Checkout expiry (hours)** — an unpaid PayMongo checkout expires after this long (at PayMongo and locally) and the host gets a fresh one on demand (default 24, 1 to 168). There is only ever one open checkout per org.
- **Save** — PUT **`platform-payment-settings`**.

---

## API

| Method | Edge function               | Notes                                                                                                               |
| ------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| GET    | `platform-payment-settings` | Returns singleton row                                                                                               |
| PUT    | `platform-payment-settings` | Partial update of rails + dunning integers, `paymongoEnabled`, `manualPaymentAccounts`, `manualPaymentInstructions` |
| POST   | `platform-payment-settings` | Multipart `{ action: 'upload_qr', accountId, file }` → `{ qrPath, qrUrl }`                                          |

---

**Unsaved changes.** Leaving with unsaved edits (another menu item, browser back, closing the tab) asks to **Save & leave**, **Discard**, or **Keep editing**. Save & leave runs the same validation as Save and stays on the page if it fails. Shared guard: [`unsaved-changes.md`](../../../architecture/unsaved-changes.md).

## Implementation map

| Layer | Path                                                                                                                                                             |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page  | `ui/src/features/dashboard/super-admin/pages/SuperAdminPaymentSettingsPage.tsx`                                                                                  |
| Cards | `ui/src/features/dashboard/super-admin/components/super-admin-pricing/OnlinePaymentsCard.tsx`, `ManualPaymentAccountsCard.tsx`, `ManualPaymentAccountDialog.tsx` |
| Hook  | `ui/src/features/dashboard/super-admin/hooks/usePlatformPaymentSettings.ts`                                                                                      |
| Edge  | `supabase/functions/platform-payment-settings/index.ts`                                                                                                          |
| Cron  | `platform-billing-cron` (hourly) reads settings via **`subscriptionOrchestrator`** and the pure **`orgSubscriptionStateMachine`**                                |

---

## Host-facing knowledge

Hosts do not see this page. While online payments are off, hosts pay for plans and guests pay for parking by bank transfer or e-wallet to the accounts listed here, then upload the receipt; Kame Space checks it by hand, and the plan or reservation is confirmed once it is approved. These numbers decide when renewal notices arrive, how long paid features stay on after a missed payment, and when an unpaid plan ends. Suspension turns paid features off but never locks the dashboard, and guest booking flows are never blocked by billing status.
---

## Testing

| Layer  | Path / spec                                                                           | Manual                                                      |
| ------ | ------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Unit   | `superAdminVerification_test.ts` when auth rules change                               | —                                                           |
| E2E    | `ui/e2e/features/admin/superAdminManualPayments.spec.ts` (switch and accounts render) | —                                                           |
| Manual | —                                                                                     | [`super-admin-manual.md`](../testing/super-admin-manual.md) |
