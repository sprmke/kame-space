#!/usr/bin/env node
/**
 * annotate-ui-diff — draw red boxes around the regions that changed between a
 * before and an after screenshot, so a reviewer sees the exact UI delta.
 *
 * Pairs are matched by relative filename. Both sides must share pixel
 * dimensions. The tool writes annotated copies of both images plus an
 * `index.html` side-by-side viewer. Media stays in the local evidence root or
 * goes to the `agent-evidence` release; never git.
 *
 * Usage:
 *   bun run evidence:annotate -- --before <dir> --after <dir> --out <dir>
 *   bun run evidence:annotate -- --before a.png --after b.png --out dir
 *
 * Options:
 *   --threshold 24   max channel delta that still counts as "same pixel"
 *   --min-area 140   ignore changed regions smaller than this many pixels
 *   --gap 18         merge boxes closer than this
 *   --padding 6      grow each box by this many pixels
 *   --stroke 4       red box line width
 *   --label          print the changed region count per pair
 */

import sharp from 'sharp';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative } from 'node:path';

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);

function parseArgs(argv) {
  const args = {
    before: '',
    after: '',
    out: '',
    threshold: 24,
    minArea: 140,
    gap: 18,
    padding: 6,
    stroke: 4,
    label: false,
  };
  const numeric = {
    '--threshold': 'threshold',
    '--min-area': 'minArea',
    '--gap': 'gap',
    '--padding': 'padding',
    '--stroke': 'stroke',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === '--before') {
      args.before = value;
      i += 1;
    } else if (key === '--after') {
      args.after = value;
      i += 1;
    } else if (key === '--out') {
      args.out = value;
      i += 1;
    } else if (key in numeric) {
      args[numeric[key]] = Number(value);
      i += 1;
    } else if (key === '--label') {
      args.label = true;
    } else if (key === '-h' || key === '--help') {
      console.log(
        'Usage: bun run evidence:annotate -- --before <dir|file> --after <dir|file> --out <dir> [--threshold 24] [--min-area 140] [--gap 18] [--padding 6] [--stroke 4] [--label]'
      );
      process.exit(0);
    }
  }
  return args;
}

function listImages(root) {
  if (!existsSync(root)) throw new Error(`Missing path: ${root}`);
  const stat = statSync(root);
  if (stat.isFile()) return new Map([[basename(root), root]]);
  const found = new Map();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (IMAGE_EXT.has(extname(entry.name).toLowerCase()))
        found.set(relative(root, full), full);
    }
  };
  walk(root);
  return found;
}

async function loadPixels(file) {
  const { data, info } = await sharp(file)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

function changedMask(before, after, threshold) {
  const { width, height } = after;
  const mask = new Uint8Array(width * height);
  let count = 0;
  for (let p = 0, i = 0; p < mask.length; p += 1, i += 3) {
    const d = Math.max(
      Math.abs(after.data[i] - before.data[i]),
      Math.abs(after.data[i + 1] - before.data[i + 1]),
      Math.abs(after.data[i + 2] - before.data[i + 2])
    );
    if (d > threshold) {
      mask[p] = 1;
      count += 1;
    }
  }
  return { mask, count };
}

function connectedBoxes(mask, width, height, minArea) {
  const seen = new Uint8Array(mask.length);
  const stack = new Int32Array(mask.length);
  const boxes = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || seen[start]) continue;
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let area = 0;
    while (top > 0) {
      const p = stack[--top];
      const x = p % width;
      const y = (p - x) / width;
      area += 1;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (x > 0) {
        const q = p - 1;
        if (mask[q] && !seen[q]) {
          seen[q] = 1;
          stack[top++] = q;
        }
      }
      if (x + 1 < width) {
        const q = p + 1;
        if (mask[q] && !seen[q]) {
          seen[q] = 1;
          stack[top++] = q;
        }
      }
      if (y > 0) {
        const q = p - width;
        if (mask[q] && !seen[q]) {
          seen[q] = 1;
          stack[top++] = q;
        }
      }
      if (y + 1 < height) {
        const q = p + width;
        if (mask[q] && !seen[q]) {
          seen[q] = 1;
          stack[top++] = q;
        }
      }
    }
    if (area >= minArea)
      boxes.push({ x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, area });
  }
  return boxes;
}

function mergeBoxes(input, gap) {
  let boxes = input.map((b) => ({ ...b }));
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        if (
          a.x - gap < b.x + b.w &&
          b.x - gap < a.x + a.w &&
          a.y - gap < b.y + b.h &&
          b.y - gap < a.y + a.h
        ) {
          const x = Math.min(a.x, b.x);
          const y = Math.min(a.y, b.y);
          const w = Math.max(a.x + a.w, b.x + b.w) - x;
          const h = Math.max(a.y + a.h, b.y + b.h) - y;
          boxes.splice(j, 1);
          boxes[i] = { x, y, w, h, area: a.area + b.area };
          merged = true;
          break outer;
        }
      }
    }
  }
  return boxes;
}

function clampBox(box, width, height, padding) {
  const x = Math.max(0, box.x - padding);
  const y = Math.max(0, box.y - padding);
  const w = Math.min(width - x, box.w + padding * 2);
  const h = Math.min(height - y, box.h + padding * 2);
  return { ...box, x, y, w, h };
}

function overlaySvg(width, height, boxes, stroke) {
  const halo = stroke + 4;
  const rects = boxes
    .map(
      (b) =>
        `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="none" stroke="#ffffff" stroke-width="${halo}"/>` +
        `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="none" stroke="#ff1744" stroke-width="${stroke}"/>`
    )
    .join('');
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${rects}</svg>`
  );
}

async function annotate(file, width, height, boxes, outFile, stroke) {
  mkdirSync(dirname(outFile), { recursive: true });
  await sharp(file)
    .composite([{ input: overlaySvg(width, height, boxes, stroke), top: 0, left: 0 }])
    .png()
    .toFile(outFile);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.before || !args.after || !args.out) {
    console.error('Need --before, --after and --out. Run with --help.');
    process.exit(1);
  }
  const beforeMap = listImages(args.before);
  const afterMap = listImages(args.after);
  const names = [...beforeMap.keys()].filter((name) => afterMap.has(name)).sort();
  if (names.length === 0) {
    console.error('No filename pairs matched. Check the directory structure.');
    process.exit(1);
  }

  const rows = [];
  mkdirSync(args.out, { recursive: true });
  let annotated = 0;
  let unchanged = 0;
  for (const name of names) {
    const beforeFile = beforeMap.get(name);
    const afterFile = afterMap.get(name);
    const [beforePixels, afterPixels] = await Promise.all([
      loadPixels(beforeFile),
      loadPixels(afterFile),
    ]);
    if (beforePixels.width !== afterPixels.width || beforePixels.height !== afterPixels.height) {
      console.warn(
        `skip ${name}: ${beforePixels.width}x${beforePixels.height} vs ${afterPixels.width}x${afterPixels.height}`
      );
      continue;
    }
    const { mask } = changedMask(beforePixels, afterPixels, args.threshold);
    let boxes = connectedBoxes(mask, afterPixels.width, afterPixels.height, args.minArea);
    boxes = mergeBoxes(boxes, args.gap).map((b) =>
      clampBox(b, afterPixels.width, afterPixels.height, args.padding)
    );
    if (boxes.length === 0) {
      unchanged += 1;
      rows.push({ name, count: 0 });
      continue;
    }
    annotated += 1;
    const beforeOut = join(args.out, 'before', name);
    const afterOut = join(args.out, 'after', name);
    await Promise.all([
      annotate(beforeFile, beforePixels.width, beforePixels.height, boxes, beforeOut, args.stroke),
      annotate(afterFile, afterPixels.width, afterPixels.height, boxes, afterOut, args.stroke),
    ]);
    rows.push({ name, count: boxes.length, boxes });
    if (args.label) console.log(`${name}: ${boxes.length} changed region(s)`);
  }

  const esc = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const cards = rows
    .map((row) => {
      if (row.count === 0) {
        return `<section class="pair empty"><h2>${esc(row.name)}</h2><p>No visible change at this viewport.</p><div class="shots"><figure><img src="before/${esc(row.name)}" alt="before"><figcaption>Before</figcaption></figure><figure><img src="after/${esc(row.name)}" alt="after"><figcaption>After</figcaption></figure></div></section>`;
      }
      return `<section class="pair"><h2>${esc(row.name)}</h2><p>${row.count} changed region(s), outlined in red on both sides.</p><div class="shots"><figure><img src="before/${esc(row.name)}" alt="before"><figcaption>Before</figcaption></figure><figure><img src="after/${esc(row.name)}" alt="after"><figcaption>After</figcaption></figure></div></section>`;
    })
    .join('\n');

  writeFileSync(
    join(args.out, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>UI before / after</title><style>
body{margin:0;padding:24px;font:14px/1.5 system-ui,sans-serif;background:#f6f7f9;color:#111}
h1{font-size:20px;margin:0 0 4px}p.lede{margin:0 0 24px;color:#555}
.pair{background:#fff;border:1px solid #e3e6ea;border-radius:12px;padding:16px;margin-bottom:20px}
.pair h2{font-size:13px;font-family:ui-monospace,monospace;margin:0 0 2px}
.pair p{margin:0 0 12px;color:#555}
.pair.empty p{color:#1b7f4d}
.shots{display:grid;grid-template-columns:1fr 1fr;gap:12px}
figure{margin:0}img{width:100%;height:auto;border:1px solid #d7dbe0;border-radius:8px;display:block}
figcaption{font-size:12px;color:#666;margin-top:4px}
@media(max-width:900px){.shots{grid-template-columns:1fr}}
</style></head><body><h1>UI before / after</h1><p class="lede">Red boxes mark the regions that changed. ${annotated} pair(s) with a visible change, ${unchanged} unchanged.</p>${cards}</body></html>`
  );

  console.log(
    `Annotated ${annotated} pair(s), ${unchanged} unchanged. Viewer: ${join(args.out, 'index.html')}`
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
