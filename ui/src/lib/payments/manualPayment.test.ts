import { describe, expect, it } from 'vitest';

import { RECEIPT_ACCEPT, receiptFileError } from '@/lib/payments/manualPayment';

function fakeFile(name: string, type: string, size: number): File {
  return { name, type, size } as File;
}

describe('receiptFileError', () => {
  it('accepts a photo or PDF up to 10 MB', () => {
    expect(receiptFileError(fakeFile('receipt.jpg', 'image/jpeg', 1024))).toBeNull();
    expect(
      receiptFileError(fakeFile('receipt.pdf', 'application/pdf', 10 * 1024 * 1024))
    ).toBeNull();
  });

  it('accepts HEIC by name when the picker reports no type', () => {
    expect(receiptFileError(fakeFile('IMG_0001.HEIC', '', 2048))).toBeNull();
  });

  it('rejects empty, oversized and unsupported files', () => {
    expect(receiptFileError(fakeFile('empty.png', 'image/png', 0))).toBe('This file is empty.');
    expect(receiptFileError(fakeFile('big.png', 'image/png', 10 * 1024 * 1024 + 1))).toBe(
      'The file is too large (max 10 MB).'
    );
    expect(receiptFileError(fakeFile('notes.txt', 'text/plain', 10))).toBe(
      'Upload a JPG, PNG, WebP, HEIC or PDF file.'
    );
  });
});

describe('RECEIPT_ACCEPT', () => {
  it('lets the picker offer HEIC files that have no MIME type', () => {
    expect(RECEIPT_ACCEPT.split(',')).toEqual(expect.arrayContaining(['.heic', '.heif']));
  });
});
