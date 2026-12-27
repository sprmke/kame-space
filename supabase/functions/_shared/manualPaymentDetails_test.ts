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
  'markParkingPaymentsUnderReview flags only awaiting-payment rows the lookup returns',
  async () => {
    const rows = [
      { id: 'a', status: 'PENDING_PAYMENT' },
      { id: 'b', status: 'PENDING_PAYMENT' },
      { id: 'c', status: 'CONFIRMED' },
    ];
    let asked: string[] = [];
    const marked = await markParkingPaymentsUnderReview(rows, (ids) => {
      asked = ids;
      return Promise.resolve(new Set(['a']));
    });
    assertEquals(asked, ['a', 'b']);
    assertEquals(marked, [
      { id: 'a', status: 'PENDING_PAYMENT', parking_payment_under_review: true },
      { id: 'b', status: 'PENDING_PAYMENT' },
      { id: 'c', status: 'CONFIRMED' },
    ]);
  }
);

Deno.test(
  'markParkingPaymentsUnderReview returns rows unflagged when the lookup fails',
  async () => {
    const rows = [{ id: 'a', status: 'PENDING_PAYMENT' }];
    const marked = await markParkingPaymentsUnderReview(rows, () =>
      Promise.reject(new Error('connection refused'))
    );
    assertEquals(marked, rows);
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
