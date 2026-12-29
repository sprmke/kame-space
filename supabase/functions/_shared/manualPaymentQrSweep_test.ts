import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  missingQrPaths,
  QR_ORPHAN_MIN_AGE_MS,
  rawQrPaths,
  sweepUnusedQrFiles,
  unusedQrPaths,
} from './manualPaymentQrSweep.ts';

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
      return Promise.resolve({ error: null });
    },
  };
  const saved = () => Promise.resolve(['qr/acct-gcash01-aaaa1111.png']);
  assertEquals(await sweepUnusedQrFiles(bucket, saved, NOW), 1);
  assertEquals(removed, [['qr/acct-maya0001-bbbb2222.png']]);
});

Deno.test('sweepUnusedQrFiles keeps a QR a newer save points at again', async () => {
  let removeCalls = 0;
  const bucket = {
    list: () =>
      Promise.resolve({
        data: [{ name: 'acct-maya0001-bbbb2222.png', created_at: OLD }],
        error: null,
      }),
    remove: () => {
      removeCalls += 1;
      return Promise.resolve({ error: null });
    },
  };
  const latest = () => Promise.resolve(['qr/acct-maya0001-bbbb2222.png']);
  assertEquals(await sweepUnusedQrFiles(bucket, latest, NOW), 0);
  assertEquals(removeCalls, 0);
});

Deno.test('sweepUnusedQrFiles pages through the whole folder', async () => {
  const offsets: number[] = [];
  const page = (prefix: string, count: number) =>
    Array.from({ length: count }, (_, i) => ({ name: `${prefix}-${i}.png`, created_at: OLD }));
  const removed: string[][] = [];
  const bucket = {
    list: (_path: string, options: { offset: number }) => {
      offsets.push(options.offset);
      return Promise.resolve({
        data: options.offset === 0 ? page('acct-a', 1000) : page('acct-b', 3),
        error: null,
      });
    },
    remove: (paths: string[]) => {
      removed.push(paths);
      return Promise.resolve({ error: null });
    },
  };
  assertEquals(await sweepUnusedQrFiles(bucket, () => Promise.resolve([]), NOW), 1003);
  assertEquals(offsets, [0, 1000]);
  assertEquals(
    removed.map((batch) => batch.length),
    [1000, 3]
  );
  assertEquals(removed[1].includes('qr/acct-b-2.png'), true);
});

Deno.test('sweepUnusedQrFiles skips reading the saved accounts when nothing is old', async () => {
  let reads = 0;
  const bucket = {
    list: () =>
      Promise.resolve({ data: [{ name: 'acct-new-1.png', created_at: FRESH }], error: null }),
    remove: () => Promise.resolve({ error: null }),
  };
  const saved = () => {
    reads += 1;
    return Promise.resolve([]);
  };
  assertEquals(await sweepUnusedQrFiles(bucket, saved, NOW), 0);
  assertEquals(reads, 0);
});

Deno.test('rawQrPaths keeps every stored path even when the rest of the entry is odd', () => {
  assertEquals(
    rawQrPaths([
      { qrPath: 'qr/a-1.png' },
      { id: 'x', qrPath: 'qr/b-2.png', accountNumber: '' },
      { qrPath: null },
      'junk',
      null,
    ]),
    ['qr/a-1.png', 'qr/b-2.png']
  );
  assertEquals(rawQrPaths(null), []);
});

Deno.test('missingQrPaths names saved paths that are not in storage', () => {
  assertEquals(
    missingQrPaths([{ qrPath: 'qr/a-1.png' }, { qrPath: 'qr/b-2.png' }], [{ name: 'a-1.png' }]),
    ['qr/b-2.png']
  );
});
