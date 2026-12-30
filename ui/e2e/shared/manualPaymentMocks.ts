/** Bank transfer payment details and receipts as the checkout endpoints return them while
 * PayMongo is off. Seed values only. */

export const MANUAL_PAYMENT_DETAILS = {
  accounts: [
    {
      id: 'acct-gcash',
      type: 'gcash',
      label: 'GCash',
      accountName: 'Kame Space Test',
      accountNumber: '0917 000 0000',
      qrUrl: null,
    },
  ],
  instructions: 'Send the exact amount, then upload the receipt.',
} as const;

export const MANUAL_RECEIPT_REFERENCE = 'TEST-REF-1001';

export function manualReceiptSummary(
  status: 'submitted' | 'rejected',
  overrides: Record<string, unknown> = {}
) {
  return {
    id: 'receipt-e2e-001',
    status,
    referenceNumber: MANUAL_RECEIPT_REFERENCE,
    amountClaimed: 0,
    paidOn: '2027-08-20',
    submittedAt: '2027-08-20T02:00:00.000Z',
    reviewedAt: status === 'rejected' ? '2027-08-20T03:00:00.000Z' : null,
    rejectionReason: status === 'rejected' ? 'The amount on the receipt does not match.' : null,
    ...overrides,
  };
}

/** A tiny valid PNG for the receipt file input. */
export const RECEIPT_PNG = {
  name: 'receipt.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64'
  ),
};
