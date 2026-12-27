import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { paymentModeFromSettings } from './manualPaymentDetails.ts';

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
