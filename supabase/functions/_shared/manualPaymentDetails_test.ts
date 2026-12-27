import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  awaitingPaymentBookingIds,
  markParkingPaymentsUnderReview,
  paymentModeFromSettings,
} from './manualPaymentDetails.ts';

Deno.test('awaitingPaymentBookingIds keeps only rows waiting for payment', () => {
  assertEquals(
    awaitingPaymentBookingIds([
      { id: 'a', status: 'PENDING_PAYMENT' },
      { id: 'b', status: 'READY_FOR_CHECKIN' },
      { id: 'c', status: 'PENDING_HOST_ACCEPTANCE' },
    ]),
    ['a']
  );
});

Deno.test(
  'markParkingPaymentsUnderReview leaves rows not waiting for payment unchanged',
  async () => {
    const rows = [{ id: 'b', status: 'READY_FOR_CHECKIN' }];
    assertEquals(await markParkingPaymentsUnderReview(rows), rows);
  }
);

Deno.test(
  'markParkingPaymentsUnderReview returns rows unflagged when the lookup fails',
  async () => {
    const saved = Deno.env.get('SUPABASE_URL');
    Deno.env.set('SUPABASE_URL', 'http://127.0.0.1:9');
    try {
      const rows = [{ id: 'a', status: 'PENDING_PAYMENT' }];
      assertEquals(await markParkingPaymentsUnderReview(rows), rows);
    } finally {
      if (saved === undefined) Deno.env.delete('SUPABASE_URL');
      else Deno.env.set('SUPABASE_URL', saved);
    }
  }
);

const account = {
  id: 'acct-gcash',
  type: 'gcash' as const,
  label: 'GCash',
  accountName: 'Kame Space Test',
  accountNumber: '0917 000 0000',
  qrPath: null,
};

Deno.test('paymentModeFromSettings goes manual only with PayMongo off and a payee account', () => {
  assertEquals(
    paymentModeFromSettings({ paymongoEnabled: false, manualPaymentAccounts: [account] }),
    'manual'
  );
  assertEquals(
    paymentModeFromSettings({ paymongoEnabled: false, manualPaymentAccounts: [] }),
    'online'
  );
  assertEquals(
    paymentModeFromSettings({ paymongoEnabled: true, manualPaymentAccounts: [account] }),
    'online'
  );
});
