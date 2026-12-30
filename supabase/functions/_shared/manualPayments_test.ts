import {
  assertEquals,
  assertRejects,
  assertStringIncludes,
} from 'https://deno.land/std@0.224.0/assert/mod.ts';

import type { ActorContext } from './activityLog.ts';

Deno.env.set('SUPABASE_URL', 'http://127.0.0.1:9');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-key');
const { ManualPaymentError, submitManualPayment } = await import('./manualPayments.ts');

Deno.test(
  'a receipt for a closed payment tells the payer what to do if they already paid',
  async () => {
    const error = await assertRejects(
      () =>
        submitManualPayment({
          target: {
            kind: 'org_subscription',
            transactionId: 'txn-1',
            organizationId: 'org-1',
            bookingId: null,
            parkingId: null,
            amountExpected: 799,
            status: 'expired',
            provider: 'manual',
          },
          submittedBy: { id: 'user-1' },
          file: { bytes: new Uint8Array(new ArrayBuffer(0)) },
          reference: 'REF-1234',
          paidOn: '2026-12-26',
          amountClaimed: 799,
          actor: {} as ActorContext,
        }),
      ManualPaymentError
    );
    assertEquals(error.code, 'not_pending');
    assertStringIncludes(error.message, 'contact support with your reference number');
  }
);
