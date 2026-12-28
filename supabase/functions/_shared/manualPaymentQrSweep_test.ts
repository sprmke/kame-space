import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { QR_ORPHAN_MIN_AGE_MS, sweepUnusedQrFiles, unusedQrPaths } from './manualPaymentQrSweep.ts';

const NOW = Date.parse('2026-12-28T12:00:00.000Z');
const OLD = new Date(NOW - QR_ORPHAN_MIN_AGE_MS - 60_000).toISOString();
const FRESH = new Date(NOW - 60_000).toISOString();

Deno.test('unusedQrPaths keeps saved and recent files and returns old unused ones', () => {
  const files = [
    { name: 'acct-gcash01-aaaa1111.png', created_at: OLD },
    { name: 'acct-maya0001-bbbb2222.png', created_at: OLD },
    { name: 'acct-bank0001-cccc3333.webp', created_at: FRESH },
    { name: 'acct-bank0002-dddd4444.jpg', created_at: null },
  ];
  assertEquals(unusedQrPaths(files, new Set(['qr/acct-gcash01-aaaa1111.png']), NOW), [
    'qr/acct-maya0001-bbbb2222.png',
  ]);
});

Deno.test('sweepUnusedQrFiles removes old unused QR files and nothing else', async () => {
  const removed: string[][] = [];
  const bucket = {
    list: () =>
      Promise.resolve({
        data: [
          { name: 'acct-gcash01-aaaa1111.png', created_at: OLD },
          { name: 'acct-maya0001-bbbb2222.png', created_at: OLD },
        ],
        error: null,
      }),
    remove: (paths: string[]) => {
      removed.push(paths);
      return Promise.resolve({ data: [], error: null });
    },
  };
  const deleted = await sweepUnusedQrFiles(bucket, ['qr/acct-gcash01-aaaa1111.png'], NOW);
  assertEquals(deleted, 1);
  assertEquals(removed, [['qr/acct-maya0001-bbbb2222.png']]);
});

Deno.test('sweepUnusedQrFiles does nothing when every file is in use', async () => {
  let removeCalls = 0;
  const bucket = {
    list: () =>
      Promise.resolve({
        data: [{ name: 'acct-gcash01-aaaa1111.png', created_at: OLD }],
        error: null,
      }),
    remove: () => {
      removeCalls += 1;
      return Promise.resolve({ data: [], error: null });
    },
  };
  assertEquals(await sweepUnusedQrFiles(bucket, ['qr/acct-gcash01-aaaa1111.png'], NOW), 0);
  assertEquals(removeCalls, 0);
});
