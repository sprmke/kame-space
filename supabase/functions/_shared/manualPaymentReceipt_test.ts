import { assertEquals, assertThrows } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import {
  amountCoversExpected,
  ManualPaymentInputError,
  normalizeReference,
  parseManualPaymentAccountsStrict,
  readManualPaymentAccounts,
  sha256Hex,
  sniffReceiptMime,
  validateAmountClaimed,
  validatePaidOn,
  validateReceiptBytes,
  validateReference,
  encodeReviewCursor,
  reviewCursorFilter,
} from './manualPaymentReceipt.ts';

function bytesOf(head: number[] | string, total = 32): Uint8Array {
  const out = new Uint8Array(total);
  const src = typeof head === 'string' ? Array.from(head).map((c) => c.charCodeAt(0)) : head;
  out.set(src);
  return out;
}

const gcash = {
  id: 'acct-gcash',
  type: 'gcash',
  label: 'GCash',
  accountName: 'Kame Space',
  accountNumber: '0917 123 4567',
};

Deno.test('sniffReceiptMime detects the real file type from its bytes', () => {
  assertEquals(sniffReceiptMime(bytesOf([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assertEquals(
    sniffReceiptMime(bytesOf([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    'image/png'
  );
  assertEquals(sniffReceiptMime(bytesOf('RIFF\0\0\0\0WEBPVP8 ')), 'image/webp');
  assertEquals(sniffReceiptMime(bytesOf('%PDF-1.7\n')), 'application/pdf');
  assertEquals(sniffReceiptMime(bytesOf('\0\0\0\x18ftypheic')), 'image/heic');
  // An HTML page renamed to receipt.png is still HTML.
  assertEquals(sniffReceiptMime(bytesOf('<html><script>alert(1)')), null);
  assertEquals(sniffReceiptMime(new Uint8Array(4)), null);
});

Deno.test('validateReceiptBytes rejects empty, oversized and unknown files', () => {
  assertThrows(() => validateReceiptBytes(new Uint8Array(0)), ManualPaymentInputError);
  assertThrows(
    () => validateReceiptBytes(bytesOf([0xff, 0xd8, 0xff]), 16),
    ManualPaymentInputError,
    'too large'
  );
  assertThrows(() => validateReceiptBytes(bytesOf('GIF89a')), ManualPaymentInputError);
  assertEquals(validateReceiptBytes(bytesOf('%PDF-1.4')), 'application/pdf');
});

Deno.test('normalizeReference treats spacing and dashes as the same transfer', () => {
  assertEquals(normalizeReference('1234 5678-90'), '1234567890');
  assertEquals(normalizeReference('ab.cd_ef/12'), 'ABCDEF12');
  assertEquals(validateReference(' 9012 3456 ').normalized, '90123456');
  assertThrows(() => validateReference('12'), ManualPaymentInputError);
  assertThrows(() => validateReference('ref#1234'), ManualPaymentInputError);
  assertThrows(() => validateReference(undefined), ManualPaymentInputError);
  assertThrows(() => validateReference('A'.repeat(65)), ManualPaymentInputError);
});

Deno.test('validatePaidOn counts the 60 day window in Manila calendar days', () => {
  const now = new Date('2026-12-21T10:00:00+08:00');
  assertEquals(validatePaidOn('2026-10-22', now), '2026-10-22');
  assertThrows(() => validatePaidOn('2026-10-21', now), ManualPaymentInputError, 'too old');
});

Deno.test('validatePaidOn accepts recent Manila dates only', () => {
  const now = new Date('2026-12-21T10:00:00+08:00');
  assertEquals(validatePaidOn('2026-12-21', now), '2026-12-21');
  assertEquals(validatePaidOn('2026-12-01', now), '2026-12-01');
  assertThrows(() => validatePaidOn('2026-12-22', now), ManualPaymentInputError, 'future');
  assertThrows(() => validatePaidOn('2026-02-31', now), ManualPaymentInputError);
  assertThrows(() => validatePaidOn('2026-01-01', now), ManualPaymentInputError, 'too old');
  assertThrows(() => validatePaidOn('12-21-2026', now), ManualPaymentInputError);
});

Deno.test('validateAmountClaimed rounds to centavos and rejects non-positive', () => {
  assertEquals(validateAmountClaimed('1500.456'), 1500.46);
  assertEquals(validateAmountClaimed(250), 250);
  assertThrows(() => validateAmountClaimed(0), ManualPaymentInputError);
  assertThrows(() => validateAmountClaimed('abc'), ManualPaymentInputError);
  assertThrows(() => validateAmountClaimed(0.004), ManualPaymentInputError);
  assertEquals(validateAmountClaimed(0.005), 0.01);
});

Deno.test('amountCoversExpected compares in centavos', () => {
  assertEquals(amountCoversExpected(1000, 1000), true);
  assertEquals(amountCoversExpected(999.99, 1000), false);
  assertEquals(amountCoversExpected(1000.004, 1000.001), true);
});

Deno.test('parseManualPaymentAccountsStrict accepts the QR path the upload writes for a max-length id', () => {
  const id = 'a'.repeat(40);
  const [account] = parseManualPaymentAccountsStrict([
    { ...gcash, id, qrPath: `qr/${id}-1a2b3c4d.webp` },
  ]);
  assertEquals(account.qrPath, `qr/${id}-1a2b3c4d.webp`);
});

Deno.test('parseManualPaymentAccountsStrict validates every account', () => {
  const [account] = parseManualPaymentAccountsStrict([{ ...gcash, qrPath: 'qr/acct-gcash-0f9e8d7c.png' }]);
  assertEquals(account.accountNumber, '0917 123 4567');
  assertEquals(account.qrPath, 'qr/acct-gcash-0f9e8d7c.png');
  assertThrows(
    () => parseManualPaymentAccountsStrict([{ ...gcash, type: 'paypal' }]),
    ManualPaymentInputError
  );
  assertThrows(
    () => parseManualPaymentAccountsStrict([{ ...gcash, qrPath: '../receipts/x.png' }]),
    ManualPaymentInputError
  );
  assertThrows(() => parseManualPaymentAccountsStrict([gcash, gcash]), ManualPaymentInputError);
  assertThrows(
    () =>
      parseManualPaymentAccountsStrict(
        Array.from({ length: 7 }, (_, i) => ({ ...gcash, id: `acct-${i}` }))
      ),
    ManualPaymentInputError
  );
});

Deno.test('parseManualPaymentAccountsStrict rejects a long number or name instead of cutting it', () => {
  assertThrows(
    () => parseManualPaymentAccountsStrict([{ ...gcash, accountNumber: '1'.repeat(41) }]),
    ManualPaymentInputError
  );
  assertThrows(
    () => parseManualPaymentAccountsStrict([{ ...gcash, accountName: 'A'.repeat(81) }]),
    ManualPaymentInputError
  );
  const [account] = parseManualPaymentAccountsStrict([
    { ...gcash, accountName: `  ${'A'.repeat(80)}  ` },
  ]);
  assertEquals(account.accountName, 'A'.repeat(80));
});

Deno.test('readManualPaymentAccounts skips bad rows instead of failing', () => {
  const accounts = readManualPaymentAccounts([gcash, { type: 'bank' }, 'junk']);
  assertEquals(accounts.length, 1);
  assertEquals(readManualPaymentAccounts(null), []);
});

Deno.test('sha256Hex is stable', async () => {
  assertEquals(
    await sha256Hex(new TextEncoder().encode('abc')),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );
});

Deno.test('reviewCursorFilter pages by created_at then id and refuses a tampered cursor', () => {
  const id = '6f1c2b8e-0d4a-4c1e-9a55-3f2d1e0b7a10';
  const cursor = encodeReviewCursor({ created_at: '2026-12-21T02:00:00.123456+00:00', id });
  assertEquals(
    reviewCursorFilter(cursor, true),
    `created_at.gt."2026-12-21T02:00:00.123456+00:00",and(created_at.eq."2026-12-21T02:00:00.123456+00:00",id.gt.${id})`
  );
  assertEquals(reviewCursorFilter(cursor, false)?.startsWith('created_at.lt.'), true);
  assertEquals(reviewCursorFilter('2026-12-21T02:00:00Z', true), null);
  assertEquals(reviewCursorFilter(`2026-12-21T02:00:00Z),id.gt.0|${id}`, true), null);
});
