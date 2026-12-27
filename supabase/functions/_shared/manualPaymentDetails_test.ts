import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { paymentModeFromSettings, toManualReceiptSummary } from './manualPaymentDetails.ts';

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

const receiptRow = {
  id: 'r1',
  reference_number: 'GC 1',
  amount_claimed: '650',
  paid_on: '2026-12-26',
  created_at: '2026-12-26T01:00:00Z',
  reviewed_at: '2026-12-26T02:00:00Z',
  review_note: null,
};

Deno.test('an approved receipt that is still being applied reads as being checked', () => {
  assertEquals(
    toManualReceiptSummary({ ...receiptRow, status: 'approved', outcome: null }).status,
    'submitted'
  );
  assertEquals(
    toManualReceiptSummary({ ...receiptRow, status: 'approved', outcome: 'confirmed' }).status,
    'approved'
  );
});
