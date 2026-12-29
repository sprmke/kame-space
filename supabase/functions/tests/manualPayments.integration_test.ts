/**
 * Manual payments (PayMongo off, issue #857) against the real local Postgres and Storage.
 * Runs the same modules the edge functions and crons run: checkout, receipt submit, review,
 * the org payment sweep, the billing cron hold, the parking expiry cron and guest cancel.
 *
 *   LOCAL_MANUAL_PAYMENTS_LIVE=1 TZ=Asia/Manila deno test --config supabase/functions/deno.json \
 *     --allow-net --allow-env --allow-read --allow-import \
 *     supabase/functions/tests/manualPayments.integration_test.ts
 *
 * Needs the local stack with the manual payments migration applied. Every test seeds its own
 * throwaway user, org and rows and removes them afterwards. The PayMongo switch is forced off for
 * the run and restored after.
 */

import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  applyLocalSupabaseTestEnv,
  LOCAL_SUPABASE_SERVICE_ROLE_KEY,
  LOCAL_SUPABASE_URL,
} from './_localSupabaseEnv.ts';

const enabled = Deno.env.get('LOCAL_MANUAL_PAYMENTS_LIVE') === '1';
if (enabled) applyLocalSupabaseTestEnv();

const headers = {
  apikey: LOCAL_SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${LOCAL_SUPABASE_SERVICE_ROLE_KEY}`,
  'Content-Type': 'application/json',
};

async function rest(path: string, init: RequestInit = {}) {
  const res = await fetch(`${LOCAL_SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { ...headers, Prefer: 'return=representation', ...(init.headers ?? {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`REST ${path} -> ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

async function planId(code: string): Promise<string> {
  const [plan] = await rest(`pricing_plans?code=eq.${code}&select=id`);
  if (!plan) throw new Error(`plan ${code} missing`);
  return plan.id as string;
}
const DAY = 24 * 60 * 60 * 1000;
const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY).toISOString();
const manilaToday = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);

/** A PNG header plus random bytes: unique hash per call. */
function receiptPng(): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(64);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  crypto.getRandomValues(bytes.subarray(8));
  return bytes;
}

const reference = () => `IT${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;

type Seed = { userId: string; email: string; orgId: string; propertyIds: string[] };

async function seed(propertyCount: number): Promise<Seed> {
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `manual-pay-it-${suffix}@example.com`;
  const userRes = await fetch(`${LOCAL_SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email, password: `Pw-${suffix}-xyz!`, email_confirm: true }),
  });
  const user = await userRes.json();
  if (!user.id) throw new Error(`auth user create failed: ${JSON.stringify(user)}`);
  const [org] = await rest('organizations', {
    method: 'POST',
    body: JSON.stringify({
      name: `Manual Pay IT ${suffix}`,
      slug: `manual-pay-it-${suffix}`,
      owner_id: user.id,
    }),
  });
  const propertyIds: string[] = [];
  for (let i = 0; i < propertyCount; i += 1) {
    const [property] = await rest('properties', {
      method: 'POST',
      body: JSON.stringify({
        organization_id: org.id,
        name: `Unit ${i + 1} ${suffix}`,
        slug: `mp-unit-${i + 1}-${suffix}`,
      }),
    });
    propertyIds.push(property.id);
  }
  return { userId: user.id, email, orgId: org.id, propertyIds };
}

async function cleanup(s: Seed) {
  const del = (path: string) => rest(path, { method: 'DELETE' });
  await del(`manual_payment_receipts?organization_id=eq.${s.orgId}`);
  await del(`parking_payment_transactions?organization_id=eq.${s.orgId}`);
  const parkings: { id: string }[] = await rest(`parkings?organization_id=eq.${s.orgId}&select=id`);
  if (parkings.length) {
    await del(`guest_submissions?parking_id=in.(${parkings.map((p) => p.id).join(',')})`);
  }
  await del(`organizations?id=eq.${s.orgId}`);
  const res = await fetch(`${LOCAL_SUPABASE_URL}/auth/v1/admin/users/${s.userId}`, {
    method: 'DELETE',
    headers,
  });
  await res.body?.cancel();
}

async function loadModules() {
  const [checkout, manual, reconcile, orchestrator, expire, cancellation, details] =
    await Promise.all([
      import('../_shared/orgSubscriptionCheckout.ts'),
      import('../_shared/manualPayments.ts'),
      import('../_shared/orgPaymentReconcile.ts'),
      import('../_shared/subscriptionOrchestrator.ts'),
      import('../_shared/parkingBroadcastExpireCron.ts'),
      import('../_shared/parkingCancellation.ts'),
      import('../_shared/manualPaymentDetails.ts'),
    ]);
  return { checkout, manual, reconcile, orchestrator, expire, cancellation, details };
}

type Mods = Awaited<ReturnType<typeof loadModules>>;

const TEST_PAYEE_ACCOUNT = {
  id: 'acct-it-gcash',
  type: 'gcash',
  label: 'GCash',
  accountName: 'Kame Space Test',
  accountNumber: '0917 000 0000',
  qrPath: null,
};

/** Manual mode needs the switch off and a payee account; both are restored afterwards. */
async function withSwitchOff(run: () => Promise<void>) {
  const [settings] = await rest(
    'platform_payment_settings?id=eq.1&select=paymongo_enabled,manual_payment_accounts'
  );
  await rest('platform_payment_settings?id=eq.1', {
    method: 'PATCH',
    body: JSON.stringify({
      paymongo_enabled: false,
      manual_payment_accounts: [TEST_PAYEE_ACCOUNT],
    }),
  });
  try {
    await run();
  } finally {
    await rest('platform_payment_settings?id=eq.1', {
      method: 'PATCH',
      body: JSON.stringify({
        paymongo_enabled: settings?.paymongo_enabled === true,
        manual_payment_accounts: settings?.manual_payment_accounts ?? [],
      }),
    });
  }
}

async function withOrg(propertyCount: number, run: (s: Seed, m: Mods) => Promise<void>) {
  await withSwitchOff(async () => {
    const s = await seed(propertyCount);
    try {
      await run(s, await loadModules());
    } finally {
      await cleanup(s);
    }
  });
}

async function txn(table: string, id: string) {
  const rows = await rest(`${table}?id=eq.${id}`);
  return rows[0];
}

async function sub(orgId: string) {
  const rows = await rest(
    `org_subscriptions?organization_id=eq.${orgId}&order=created_at.desc&limit=1`
  );
  return rows[0];
}

const guestActor = { source: 'public_form', actorType: 'guest', role: 'guest' } as const;

async function submitOrg(m: Mods, s: Seed, transactionId: string, ref = reference()) {
  const target = await m.manual.loadManualPaymentTarget('org_subscription', transactionId);
  assert(target);
  return await m.manual.submitManualPayment({
    target,
    submittedBy: { id: s.userId, email: s.email },
    file: { bytes: receiptPng() },
    reference: ref,
    paidOn: manilaToday(),
    amountClaimed: target.amountExpected,
    actor: { ...guestActor, actorType: 'org_owner', role: 'owner', source: 'dashboard' },
  });
}

const opts = { ignore: !enabled, sanitizeResources: false, sanitizeOps: false };

Deno.test({
  ...opts,
  name: 'plan billing: manual checkout, reject, resubmit, approve activates the plan',
  fn: () =>
    withOrg(2, async (s, m) => {
      const PLAN_GROWTH = await planId('growth');
      const proPlan = await planId('pro');
      const checkout = await m.checkout.createOrgSubscriptionCheckoutLink({
        organizationId: s.orgId,
        planId: PLAN_GROWTH,
        initiatedBy: s.userId,
      });
      assertEquals(checkout.checkoutUrl, null);
      assert(checkout.manual, 'expected manual payment details');
      const row = await txn('org_payment_transactions', checkout.transactionId);
      assertEquals(row.provider, 'manual');
      assertEquals(row.status, 'pending');
      assert(row.expires_at, 'unsubmitted manual rows still expire');

      // Same request again reuses the open manual row.
      const again = await m.checkout.createOrgSubscriptionCheckoutLink({
        organizationId: s.orgId,
        planId: PLAN_GROWTH,
      });
      assertEquals(again.transactionId, checkout.transactionId);

      const ref = reference();
      const first = await submitOrg(m, s, checkout.transactionId, ref);
      assertEquals(first.status, 'submitted');
      assertEquals(
        (await txn('org_payment_transactions', checkout.transactionId)).expires_at,
        null
      );

      await assertRejects(
        () => submitOrg(m, s, checkout.transactionId),
        m.manual.ManualPaymentError,
        'already being checked'
      );
      // Changing plans while money is being checked is blocked.
      await assertRejects(() =>
        m.checkout.createOrgSubscriptionCheckoutLink({
          organizationId: s.orgId,
          planId: proPlan,
        })
      );

      // The TTL sweep never expires a row under review, however old.
      await rest(`org_payment_transactions?id=eq.${checkout.transactionId}`, {
        method: 'PATCH',
        body: JSON.stringify({ created_at: iso(-3) }),
      });
      await m.reconcile.sweepOrgPayments({ pendingTtlHours: 1 });
      assertEquals(
        (await txn('org_payment_transactions', checkout.transactionId)).status,
        'pending'
      );
      // Plan changes and cancels close open checkouts, but never one under review.
      assertEquals(await m.reconcile.expireAllPendingOrgCheckouts(s.orgId), 0);
      assertEquals(
        (await txn('org_payment_transactions', checkout.transactionId)).status,
        'pending'
      );
      // A caller that looked before the receipt arrived still cannot expire the row.
      await m.reconcile.expireOrgCheckout(checkout.transactionId);
      assertEquals(
        (await txn('org_payment_transactions', checkout.transactionId)).status,
        'pending'
      );

      await m.manual.rejectManualPayment({
        receiptId: first.id,
        reason: 'The amount on the receipt is unreadable',
        reviewer: { id: s.userId, email: s.email },
      });
      assert((await txn('org_payment_transactions', checkout.transactionId)).expires_at);

      // A rejected receipt frees its reference.
      const second = await submitOrg(m, s, checkout.transactionId, ref);
      await assertRejects(
        () =>
          m.manual.approveManualPayment({
            receiptId: second.id,
            amountReceived: 1,
            reviewer: { id: s.userId, email: s.email },
          }),
        m.manual.ManualPaymentError,
        'refund what arrived'
      );
      const approved = await m.manual.approveManualPayment({
        receiptId: second.id,
        amountReceived: Number(row.amount),
        reviewer: { id: s.userId, email: s.email },
      });
      assertEquals(approved.outcome, 'confirmed');
      await assertRejects(
        () =>
          m.manual.approveManualPayment({
            receiptId: second.id,
            amountReceived: Number(row.amount),
            reviewer: { id: s.userId, email: s.email },
          }),
        m.manual.ManualPaymentError,
        'already reviewed'
      );

      // An outcome that never got written is settled by the billing cron from the ledger row.
      await rest(`manual_payment_receipts?id=eq.${second.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ outcome: null, reviewed_at: iso(-1) }),
      });
      assert((await m.details.settleStrandedOrgReceipts()) >= 1);
      assertEquals((await txn('manual_payment_receipts', second.id)).outcome, 'confirmed');

      const paid = await txn('org_payment_transactions', checkout.transactionId);
      assertEquals(paid.status, 'paid');
      assertEquals(paid.applied, true);
      assertEquals(paid.payment_method_type, 'manual');
      assert(/^KS-R-\d{4}-\d{6}$/.test(paid.receipt_number), paid.receipt_number);
      const subscription = await sub(s.orgId);
      assertEquals(subscription.status, 'active');
      assertEquals(subscription.plan_id, PLAN_GROWTH);

      // The approved reference can't pay for anything else.
      const other = await seed(1);
      try {
        const otherCheckout = await m.checkout.createOrgSubscriptionCheckoutLink({
          organizationId: other.orgId,
          planId: PLAN_GROWTH,
        });
        await assertRejects(
          () => submitOrg(m, other, otherCheckout.transactionId, ref),
          m.manual.ManualPaymentError,
          'reference number was already used'
        );
      } finally {
        await cleanup(other);
      }
    }),
});

Deno.test({
  ...opts,
  name: 'plan billing: the cron does not suspend while a receipt is under review',
  fn: () =>
    withOrg(1, async (s, m) => {
      const PLAN_GROWTH = await planId('growth');
      const checkout = await m.checkout.createOrgSubscriptionCheckoutLink({
        organizationId: s.orgId,
        planId: PLAN_GROWTH,
      });
      const receipt = await submitOrg(m, s, checkout.transactionId);
      await m.manual.approveManualPayment({
        receiptId: receipt.id,
        amountReceived: checkout.chargePhp,
        reviewer: { id: s.userId, email: s.email },
      });
      const active = await sub(s.orgId);

      // Lapse the period past grace, then pay the renewal by transfer.
      await rest(`org_subscriptions?id=eq.${active.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'past_due',
          current_period_end: iso(-10),
          grace_period_ends_at: iso(-1),
        }),
      });
      const renewal = await m.checkout.createOrgSubscriptionCheckoutLink({
        organizationId: s.orgId,
        planId: null,
        ignoreRenewalWindow: true,
      });
      assert(renewal.manual);
      const renewalReceipt = await submitOrg(m, s, renewal.transactionId);

      await m.orchestrator.runPlatformBillingCycle({ organizationIds: [s.orgId] });
      assertEquals((await sub(s.orgId)).status, 'past_due');

      await m.manual.rejectManualPayment({
        receiptId: renewalReceipt.id,
        reason: 'No transfer arrived for this reference',
        reviewer: { id: s.userId, email: s.email },
      });
      await m.orchestrator.runPlatformBillingCycle({ organizationIds: [s.orgId] });
      assertEquals((await sub(s.orgId)).status, 'suspended');
    }),
});

async function seedParkingBooking(s: Seed): Promise<{ bookingId: string; txnId: string }> {
  const suffix = crypto.randomUUID().slice(0, 8);
  const [parking] = await rest('parkings', {
    method: 'POST',
    body: JSON.stringify({
      organization_id: s.orgId,
      name: `Slot ${suffix}`,
      slug: `mp-slot-${suffix}`,
      slot_label: `P-${suffix}`,
    }),
  });
  const [booking] = await rest('guest_submissions', {
    method: 'POST',
    body: JSON.stringify({
      guest_facebook_name: 'Test Guest',
      primary_guest_name: 'Test Guest',
      guest_email: s.email,
      guest_auth_user_id: s.userId,
      guest_phone_number: '09170000000',
      guest_address: 'Test',
      check_in_date: '01-10-2027',
      check_out_date: '01-12-2027',
      parking_check_in_date: '01-10-2027',
      parking_check_out_date: '01-12-2027',
      number_of_nights: 2,
      find_us: 'Test',
      payment_receipt_url: '',
      unit_owner: 'Test',
      tower_and_unit_number: 'Test',
      owner_onsite_contact_person: 'Test',
      owner_contact_number: '0',
      status: 'PENDING_PAYMENT',
      parking_id: parking.id,
      parking_payment_expires_at: iso(1 / 24),
    }),
  });
  const [ledger] = await rest('parking_payment_transactions', {
    method: 'POST',
    body: JSON.stringify({
      booking_id: booking.id,
      parking_id: parking.id,
      organization_id: s.orgId,
      guest_charge_total: 650,
      guest_fee_total: 50,
      host_gross_total: 600,
      commission_pct: 0.1,
      host_net_total: 540,
      payment_fee_amount: 0,
      platform_net_total: 110,
      nights: 2,
      provider: 'manual',
      status: 'pending',
    }),
  });
  return { bookingId: booking.id, txnId: ledger.id };
}

async function submitParking(m: Mods, s: Seed, txnId: string) {
  const target = await m.manual.loadManualPaymentTarget('parking_booking', txnId);
  assert(target);
  return await m.manual.submitManualPayment({
    target,
    submittedBy: { id: s.userId, email: s.email },
    file: { bytes: receiptPng() },
    reference: reference(),
    paidOn: manilaToday(),
    amountClaimed: 650,
    actor: guestActor,
  });
}

Deno.test({
  ...opts,
  name: 'parking: review pauses the window, blocks cancel, reject restarts it, approve confirms',
  fn: () =>
    withOrg(0, async (s, m) => {
      const { bookingId, txnId } = await seedParkingBooking(s);

      const first = await submitParking(m, s, txnId);
      const paused = await txn('guest_submissions', bookingId);
      assertEquals(paused.parking_payment_expires_at, null);

      const [hostRow] = await m.details.markParkingPaymentsUnderReview([paused]);
      assertEquals(hostRow.parking_payment_under_review, true);

      await assertRejects(
        () => m.cancellation.cancelParkingBooking(bookingId, s.userId, s.email),
        Error,
        'being checked'
      );

      // A deadline that slipped past (submit raced the cron) still never releases the slot.
      await rest(`guest_submissions?id=eq.${bookingId}`, {
        method: 'PATCH',
        body: JSON.stringify({ parking_payment_expires_at: iso(-1 / 24) }),
      });
      await m.expire.runExpireParkingPayments();
      assertEquals((await txn('guest_submissions', bookingId)).status, 'PENDING_PAYMENT');

      await m.manual.rejectManualPayment({
        receiptId: first.id,
        reason: 'The receipt is for a different account',
        reviewer: { id: s.userId, email: s.email },
      });
      const restarted = await txn('guest_submissions', bookingId);
      assert(new Date(restarted.parking_payment_expires_at).getTime() > Date.now());
      const [afterReject] = await m.details.markParkingPaymentsUnderReview([restarted]);
      assertEquals(afterReject.parking_payment_under_review, undefined);

      const second = await submitParking(m, s, txnId);
      const result = await m.manual.approveManualPayment({
        receiptId: second.id,
        amountReceived: 650,
        reviewer: { id: s.userId, email: s.email },
      });
      assertEquals(result.outcome, 'confirmed');
      assertEquals((await txn('guest_submissions', bookingId)).status, 'PENDING_REVIEW');
      const ledger = await txn('parking_payment_transactions', txnId);
      assertEquals(ledger.status, 'paid');
      assertEquals(ledger.payment_method_type, 'manual');
    }),
});

Deno.test({
  ...opts,
  name: 'parking: approving after the slot was released records money for a refund',
  fn: () =>
    withOrg(0, async (s, m) => {
      const { bookingId, txnId } = await seedParkingBooking(s);
      const receipt = await submitParking(m, s, txnId);
      // The slot was released some other way (host side, support) while the receipt waited.
      await rest(`guest_submissions?id=eq.${bookingId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'CANCELLED' }),
      });
      await rest(`parking_payment_transactions?id=eq.${txnId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'expired' }),
      });
      const result = await m.manual.approveManualPayment({
        receiptId: receipt.id,
        amountReceived: 650,
        reviewer: { id: s.userId, email: s.email },
      });
      assertEquals(result.outcome, 'needs_refund');
      assertEquals((await txn('guest_submissions', bookingId)).status, 'CANCELLED');
      assertEquals((await txn('parking_payment_transactions', txnId)).status, 'paid');
    }),
});
