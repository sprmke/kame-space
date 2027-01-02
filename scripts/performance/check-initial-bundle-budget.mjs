#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const dist = resolve(root, 'ui/dist');
const html = readFileSync(resolve(dist, 'index.html'), 'utf8');

const entryMatch = html.match(/<script[^>]+type="module"[^>]+src="([^"]+\.js)"/);
if (!entryMatch?.[1]) {
  throw new Error('Could not find the module entry script in ui/dist/index.html');
}

const assetPaths = new Set([entryMatch[1]]);
for (const match of html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+\.js)"/g)) {
  assetPaths.add(match[1]);
}

function gzipBytes(publicPath) {
  const relativePath = publicPath.replace(/^\/+/, '');
  return gzipSync(readFileSync(resolve(dist, relativePath))).byteLength;
}

const entryGzipBytes = gzipBytes(entryMatch[1]);
const initialGzipBytes = [...assetPaths].reduce((total, path) => total + gzipBytes(path), 0);

// Ratcheted to the measured build on 2026-11-09 (entry 246.4 KiB, initial 633.2 KiB) with
// about 5% headroom. The previous 500 / 1200 KiB ceilings passed at roughly 2x the real size,
// which meant the gate could not detect a regression at all. When a change legitimately needs
// more, raise these deliberately in the same PR and say why.
//
// Raised 2026-11-16 (release/2026-11-16-mobile-search): the phone search pill, its summary,
// recent-search save and the Back-to-close history hook must work at first paint on the
// landing hero. The full-screen sheet and its steps already ship as a lazy chunk. With them,
// develop's Vercel build measured entry ~260.4 KiB / initial ~660.7 KiB (main ~259.4 /
// ~659.4), so the ceilings move to about 3% above that.
// Raised 2026-12-15: after merging develop, the Vercel preview for this branch
// measured entry 268.4 KiB. GitHub CI on the same commit measured 266.4 KiB, and
// the previous preview sat exactly on 268.0. 269 KiB keeps the production build
// inside the gate without treating a 0.4 KiB measurement gap as a product regression.
// Raised 2026-12-28 (#1001): manual bank transfer payments add the payment reviews admin
// route, its route skeleton, the payment settings skeleton cards and the Checking payment
// status label to the entry. Vercel then measured 269.0 KiB on both develop (pass) and main
// (fail by bytes); local builds measure 266.2 KiB.
// Lowered 2026-12-28 (#1007): the /admin route tree and its skeletons load as one lazy chunk,
// so the entry measures 258.7 KiB locally (about 261.5 KiB on Vercel, which reads ~2.8 KiB
// higher). 266 KiB leaves about 4.5 KiB over the Vercel number.
const entryBudgetBytes = 266 * 1024;
const initialBudgetBytes = 676 * 1024;
const formatKiB = (bytes) => `${(bytes / 1024).toFixed(1)} KiB`;

console.log(
  `Initial bundle: entry ${formatKiB(entryGzipBytes)}, ` +
    `${assetPaths.size} initial chunks ${formatKiB(initialGzipBytes)} gzip`
);

const failures = [];
if (entryGzipBytes > entryBudgetBytes) {
  failures.push(`entry exceeds ${formatKiB(entryBudgetBytes)}`);
}
if (initialGzipBytes > initialBudgetBytes) {
  failures.push(`initial chunks exceed ${formatKiB(initialBudgetBytes)}`);
}

if (failures.length) {
  throw new Error(`Bundle budget failed: ${failures.join('; ')}`);
}
