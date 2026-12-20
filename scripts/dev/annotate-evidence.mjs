#!/usr/bin/env node
/**
 * Annotate UX evidence screenshots with red change boxes.
 *
 * Two modes:
 *   1. Diff mode (--before and --after): compare the pair pixel by pixel, cluster the
 *      changed areas, and draw a red box around each. With --pair-out it also writes a
 *      BEFORE | AFTER composite cropped to the change.
 *   2. Manual mode (--image with --box): draw boxes at explicit coordinates.
 *
 * Usage:
 *   bun run evidence:annotate --before before.png --after after.png --out after.annotated.png
 *   bun run evidence:annotate --before b.png --after a.png --pair-out pair.png
 *   bun run evidence:annotate --image shot.png --out out.png --box 10,20,300,120
 *   bun run evidence:annotate --image shot.png --out b.ann.png --box 10,20,300,120 \
 *     --after-shot a.png --out-after a.ann.png --pair-out pair.png   # manual pair
 *
 * Flags without a value: --crop-common, --allow-size-mismatch, --annotate-before
 * (pass --annotate-before false to disable it).
 *
 * See .cursor/rules/pr-ui-evidence.mdc.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

import sharp from 'sharp';

const RED = { r: 255, g: 31, b: 31 };
const WHITE = { r: 255, g: 255, b: 255 };
const BOOLEAN_FLAGS = new Set(['crop-common', 'allow-size-mismatch']);

function parseArgs(argv) {
  const out = { boxes: [], cropCommon: false, allowSizeMismatch: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);

    if (BOOLEAN_FLAGS.has(key)) {
      out[key] = true;
      continue;
    }

    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      // annotate-before is the one flag whose value is optional (bare = true).
      if (key === 'annotate-before') {
        out[key] = 'true';
        continue;
      }
      throw new Error(`--${key} needs a value`);
    }
    if (key === 'box') {
      out.boxes.push(next);
      i += 1;
      continue;
    }
    out[key] = next;
    i += 1;
  }
  return out;
}

/** Validate an optional numeric flag: absent -> undefined, present -> finite in range. */
function numeric(args, key, { min = -Infinity, max = Infinity } = {}) {
  if (args[key] === undefined) return undefined;
  const value = Number(args[key]);
  if (!Number.isFinite(value)) throw new Error(`--${key} must be a number, got "${args[key]}"`);
  if (value < min || value > max) {
    throw new Error(`--${key} must be between ${min} and ${max}, got ${value}`);
  }
  return value;
}

function toNumber(value, total) {
  const trimmed = String(value).trim();
  if (trimmed.endsWith('%')) {
    const pct = Number(trimmed.slice(0, -1));
    if (!Number.isFinite(pct)) throw new Error(`Bad percentage "${value}"`);
    return Math.round((pct / 100) * total);
  }
  const n = Number(trimmed);
  if (!Number.isFinite(n)) throw new Error(`Bad coordinate "${value}"`);
  return Math.round(n);
}

function parseBox(spec, width, height) {
  const parts = spec.split(',').map((p) => p.trim());
  if (parts.length !== 4) throw new Error(`Bad --box "${spec}", expected x,y,w,h`);
  const [x, y, w, h] = parts;
  const box = {
    x: toNumber(x, width),
    y: toNumber(y, height),
    w: toNumber(w, width),
    h: toNumber(h, height),
  };
  if (box.w <= 0 || box.h <= 0) throw new Error(`--box "${spec}" needs a positive width and height`);
  return box;
}

async function assertDistinct(paths) {
  const seen = new Map();
  for (const [label, p] of Object.entries(paths)) {
    if (!p) continue;
    const resolved = path.resolve(p);
    if (seen.has(resolved)) {
      throw new Error(`Output paths collide: ${seen.get(resolved)} and ${label} both resolve to ${resolved}`);
    }
    seen.set(resolved, label);
  }
}

async function assertOutputsNotInputs(outputs, inputs) {
  const inputPaths = new Set();
  for (const p of Object.values(inputs)) {
    if (p) inputPaths.add(path.resolve(p));
  }
  for (const [label, p] of Object.entries(outputs)) {
    if (!p) continue;
    if (inputPaths.has(path.resolve(p))) {
      throw new Error(`--${label} would overwrite an input image (${path.resolve(p)})`);
    }
  }
}

/** Pixel diff -> changed cell grid, clustered into rectangles. */
async function diffBoxes(beforePath, afterPath, opts) {
  const cell = opts.cell ?? 8;
  const threshold = opts.threshold ?? 26;
  const coverage = opts.coverage ?? 0.08;
  const padding = opts.padding ?? 10;
  const gap = opts.gap ?? 24;

  const [bm, am] = await Promise.all([
    sharp(beforePath).metadata(),
    sharp(afterPath).metadata(),
  ]);
  const sameWidth = bm.width === am.width;
  const sameHeight = bm.height === am.height;

  if (!sameWidth || (!sameHeight && !opts.cropCommon && !opts.allowSizeMismatch)) {
    if (!sameWidth) {
      throw new Error(
        `Frames differ: before ${bm.width}x${bm.height}, after ${am.width}x${am.height}.\n` +
          'Re-capture the pair at the same viewport and crop, or pass --allow-size-mismatch.'
      );
    }
    throw new Error(
      `Heights differ: before ${bm.height}, after ${am.height}.\n` +
        'Pass --crop-common to compare the shared top area, or re-capture at the same height.'
    );
  }

  const width = Math.min(bm.width ?? 0, am.width ?? 0);
  const height = Math.min(bm.height ?? 0, am.height ?? 0);
  if (!width || !height) throw new Error('Could not read image dimensions');
  if (!sameHeight) {
    console.log(`note: heights differ (${bm.height} vs ${am.height}); comparing the shared top ${height}px`);
  }

  const raw = (img) =>
    img.extract({ left: 0, top: 0, width, height }).ensureAlpha().raw().toBuffer();
  const [b, a] = await Promise.all([raw(sharp(beforePath)), raw(sharp(afterPath))]);

  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  // Uint32 holds cell*cell counts far beyond any allowed cell size (max 64 -> 4096).
  const counts = new Uint32Array(cols * rows);

  for (let y = 0; y < height; y += 1) {
    const gy = Math.floor(y / cell);
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const dr = Math.abs(b[i] - a[i]);
      const dg = Math.abs(b[i + 1] - a[i + 1]);
      const db = Math.abs(b[i + 2] - a[i + 2]);
      const da = Math.abs(b[i + 3] - a[i + 3]);
      if (Math.max(dr, dg, db, da) > threshold) {
        counts[gy * cols + Math.floor(x / cell)] += 1;
      }
    }
  }

  const perCell = cell * cell;
  const changed = new Uint8Array(cols * rows);
  for (let i = 0; i < counts.length; i += 1) {
    if (counts[i] > 0 && counts[i] / perCell >= coverage) changed[i] = 1;
  }

  const seen = new Uint8Array(cols * rows);
  const rects = [];
  for (let startIndex = 0; startIndex < changed.length; startIndex += 1) {
    if (!changed[startIndex] || seen[startIndex]) continue;
    const stack = [startIndex];
    seen[startIndex] = 1;
    let minX = cols;
    let minY = rows;
    let maxX = 0;
    let maxY = 0;
    while (stack.length) {
      const idx = stack.pop();
      const cx = idx % cols;
      const cy = Math.floor(idx / cols);
      if (cx < minX) minX = cx;
      if (cy < minY) minY = cy;
      if (cx > maxX) maxX = cx;
      if (cy > maxY) maxY = cy;
      const neighbours = [
        cx > 0 ? idx - 1 : -1,
        cx < cols - 1 ? idx + 1 : -1,
        cy > 0 ? idx - cols : -1,
        cy < rows - 1 ? idx + cols : -1,
      ];
      for (const n of neighbours) {
        if (n >= 0 && changed[n] && !seen[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    rects.push({
      x: minX * cell,
      y: minY * cell,
      w: Math.min((maxX - minX + 1) * cell, width - minX * cell),
      h: Math.min((maxY - minY + 1) * cell, height - minY * cell),
    });
  }

  const pad = (r) => {
    const x = Math.min(Math.max(0, Math.round(r.x - padding)), Math.max(0, width - 1));
    const y = Math.min(Math.max(0, Math.round(r.y - padding)), Math.max(0, height - 1));
    return {
      x,
      y,
      w: Math.max(1, Math.min(width - x, Math.round(r.w + padding * 2))),
      h: Math.max(1, Math.min(height - y, Math.round(r.h + padding * 2))),
    };
  };

  const near = (p, q) =>
    !(
      p.x + p.w + gap < q.x ||
      q.x + q.w + gap < p.x ||
      p.y + p.h + gap < q.y ||
      q.y + q.h + gap < p.y
    );

  let merged = rects.map(pad);
  let didMerge = true;
  while (didMerge) {
    didMerge = false;
    outer: for (let i = 0; i < merged.length; i += 1) {
      for (let j = i + 1; j < merged.length; j += 1) {
        if (near(merged[i], merged[j])) {
          const aR = merged[i];
          const bR = merged[j];
          const x = Math.min(aR.x, bR.x);
          const y = Math.min(aR.y, bR.y);
          merged[i] = {
            x,
            y,
            w: Math.max(aR.x + aR.w, bR.x + bR.w) - x,
            h: Math.max(aR.y + aR.h, bR.y + bR.h) - y,
          };
          merged.splice(j, 1);
          didMerge = true;
          break outer;
        }
      }
    }
  }

  // No unconditional area cutoff: a small icon change that passed the pixel and
  // coverage thresholds is real evidence. Never drop regions silently; only an
  // explicit --max-boxes cap may truncate, and it must fail loudly when hit.
  merged.sort((p, q) => q.w * q.h - p.w * p.h);
  if (opts.maxBoxes !== undefined && merged.length > opts.maxBoxes) {
    throw new Error(
      `Found ${merged.length} changed regions, more than --max-boxes ${opts.maxBoxes}. ` +
        'Increase --max-boxes so every changed region is boxed.'
    );
  }
  return { boxes: merged, width, height };
}

function boxSvg(boxes, width, height) {
  const stroke = 4;
  const parts = boxes.map((box, index) => {
    const x = Math.min(Math.max(box.x, 1), width - 3);
    const y = Math.min(Math.max(box.y, 1), height - 3);
    const w = Math.max(4, Math.min(box.w, width - x - 1));
    const h = Math.max(4, Math.min(box.h, height - y - 1));
    const label = String(index + 1);
    const labelW = 9 * label.length + 14;
    const labelY = y - 22 >= 0 ? y - 22 : y + 2;
    return `
      <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none"
            stroke="rgb(${RED.r},${RED.g},${RED.b})" stroke-width="${stroke}" rx="4" />
      <rect x="${x}" y="${labelY}" width="${labelW}" height="22" rx="4"
            fill="rgb(${RED.r},${RED.g},${RED.b})" />
      <text x="${x + 7}" y="${labelY + 16}" font-family="system-ui, sans-serif"
            font-size="14" font-weight="700" fill="rgb(${WHITE.r},${WHITE.g},${WHITE.b})">${label}</text>`;
  });
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${parts.join('')}</svg>`
  );
}

async function annotate({ source, out, boxes, width, height }) {
  const overlay = boxSvg(boxes, width, height);
  await mkdir(path.dirname(out), { recursive: true });
  await sharp(source).composite([{ input: overlay, top: 0, left: 0 }]).png().toFile(out);
  return out;
}

/**
 * Split a tall stack of boxes into chunks whose union stays readable, so distant
 * changes are not shrunk to a few pixels. Returns arrays of box groups.
 */
function chunkBoxes(boxes, maxHeight = 760) {
  if (boxes.length <= 1) return [boxes];
  // Boxes already carry their full-frame number `n`; sorting for grouping must not renumber.
  const sorted = [...boxes].sort((a, b) => a.y - b.y);
  // Never emit a wall of composites: allow each chunk up to a third of the span.
  const span = Math.max(...sorted.map((b) => b.y + b.h)) - Math.min(...sorted.map((b) => b.y));
  const limit = Math.max(maxHeight, Math.ceil(span / 3));
  const chunks = [];
  let current = [];
  let top = 0;
  let bottom = 0;
  for (const box of sorted) {
    const nextTop = current.length ? top : box.y;
    const nextBottom = Math.max(bottom, box.y + box.h);
    if (current.length && nextBottom - nextTop > limit) {
      chunks.push(current);
      current = [box];
      top = box.y;
      bottom = box.y + box.h;
    } else {
      current.push(box);
      top = nextTop;
      bottom = nextBottom;
    }
  }
  if (current.length) chunks.push(current);
  return chunks;
}

async function pairComposite({ beforePath, afterPath, boxes, out, height = 380 }) {
  const pad = 28;
  const [metaB, metaA] = await Promise.all([
    sharp(beforePath).metadata(),
    sharp(afterPath).metadata(),
  ]);
  const w = Math.min(metaB.width ?? 0, metaA.width ?? 0);
  const h = Math.min(metaB.height ?? 0, metaA.height ?? 0);
  if (!w || !h) throw new Error('Could not read image dimensions');

  const rawX = Math.min(...boxes.map((b) => b.x)) - pad;
  const rawY = Math.min(...boxes.map((b) => b.y)) - pad;
  const rawR = Math.max(...boxes.map((b) => b.x + b.w)) + pad;
  const rawB = Math.max(...boxes.map((b) => b.y + b.h)) + pad;
  const unionX = Math.round(Math.min(Math.max(0, rawX), Math.max(0, w - 240)));
  const unionY = Math.round(Math.min(Math.max(0, rawY), Math.max(0, h - 120)));
  const cropW = Math.round(Math.max(1, Math.min(Math.max(240, rawR - unionX), w - unionX)));
  const cropH = Math.round(Math.max(1, Math.min(Math.max(120, rawB - unionY), h - unionY)));

  const crop = (p) => sharp(p).extract({ left: unionX, top: unionY, width: cropW, height: cropH });
  const scale = height / cropH;
  const outW = Math.max(240, Math.round(cropW * scale));

  const [bufB, bufA] = await Promise.all([
    crop(beforePath).resize({ height }).png().toBuffer(),
    crop(afterPath).resize({ height }).png().toBuffer(),
  ]);

  const headerH = 34;
  const gap = 12;
  const canvasW = outW * 2 + gap;
  const canvasH = height + headerH;

  const marks = boxes
    .map((b, i) => {
      const x1 = Math.max(0, (b.x - unionX) * scale);
      const y1 = Math.max(0, (b.y - unionY) * scale);
      const bw = Math.min(outW - x1, b.w * scale);
      const bh = Math.min(height - y1, b.h * scale);
      if (bw < 2 || bh < 2) return '';
      const label = String(i + 1);
      const labelW = 9 * label.length + 12;
      return `
        <rect x="${x1}" y="${y1}" width="${bw}" height="${bh}" fill="none"
              stroke="rgb(${RED.r},${RED.g},${RED.b})" stroke-width="3" rx="3" />
        <rect x="${x1}" y="${Math.max(0, y1 - 20)}" width="${labelW}" height="20" rx="3"
              fill="rgb(${RED.r},${RED.g},${RED.b})" />
        <text x="${x1 + 6}" y="${Math.max(14, y1 - 6)}" font-family="system-ui, sans-serif"
              font-size="13" font-weight="700" fill="rgb(${WHITE.r},${WHITE.g},${WHITE.b})">${label}</text>`;
    })
    .join('');

  const overlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}">
      <rect x="0" y="0" width="${outW + gap / 2}" height="${headerH}" fill="#f1f5f9"/>
      <rect x="${outW + gap / 2}" y="0" width="${outW + gap / 2}" height="${headerH}" fill="#e2e8f0"/>
      <text x="10" y="23" font-family="system-ui, sans-serif" font-size="15" font-weight="700" fill="#0f172a">BEFORE</text>
      <text x="${outW + gap / 2 + 10}" y="23" font-family="system-ui, sans-serif" font-size="15" font-weight="700" fill="#0f172a">AFTER</text>
      <g transform="translate(0,${headerH})">${marks}</g>
      <g transform="translate(${outW + gap},${headerH})">${marks}</g>
    </svg>`
  );

  await mkdir(path.dirname(out), { recursive: true });
  await sharp({ create: { width: canvasW, height: canvasH, channels: 4, background: '#ffffff' } })
    .composite([
      { input: bufB, top: headerH, left: 0 },
      { input: bufA, top: headerH, left: outW + gap },
      { input: overlay, top: 0, left: 0 },
    ])
    .png()
    .toFile(out);
  return out;
}

async function annotatePair({ before, after, boxes, out, outBefore, pairOut, width, height }) {
  await annotate({ source: after, out, boxes, width, height });
  console.log(`after  -> ${out}`);
  if (outBefore) {
    const meta = await sharp(before).metadata();
    await annotate({ source: before, out: outBefore, boxes, width: meta.width ?? width, height: meta.height ?? height });
    console.log(`before -> ${outBefore}`);
  }
  if (pairOut) {
    const numbered = boxes.map((box, i) => ({ ...box, n: box.n ?? i + 1 }));
    const chunks = chunkBoxes(numbered);
    const ext = path.extname(pairOut);
    const base = ext ? pairOut.slice(0, -ext.length) : pairOut;
    const suffix = ext || '.png';
    const outputs = [];
    for (let i = 0; i < chunks.length; i += 1) {
      const target = i === 0 ? pairOut : `${base}-${i + 1}${suffix}`;
      await pairComposite({ beforePath: before, afterPath: after, boxes: chunks[i], out: target });
      outputs.push(target);
    }
    for (const p of outputs) console.log(`pair   -> ${p}`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  const cell = numeric(args, 'cell', { min: 2, max: 64 });
  const threshold = numeric(args, 'threshold', { min: 0, max: 255 });
  const coverage = numeric(args, 'coverage', { min: 0, max: 1 });
  const padding = numeric(args, 'padding', { min: 0, max: 500 });
  const gap = numeric(args, 'gap', { min: 0, max: 500 });
  const maxBoxes = numeric(args, 'max-boxes', { min: 1, max: 100 });

  if (args.before && args.after) {
    const { boxes, width, height } = await diffBoxes(args.before, args.after, {
      cell,
      threshold,
      coverage,
      padding,
      gap,
      maxBoxes,
      cropCommon: args['crop-common'] === true,
      allowSizeMismatch: args['allow-size-mismatch'] === true,
    });

    if (!boxes.length) {
      console.log('No changed regions above threshold. Nothing to annotate.');
      return;
    }

    const afterStem = path.basename(args.after, path.extname(args.after));
    const beforeStem = path.basename(args.before, path.extname(args.before));
    const dir = path.dirname(args.after);
    const outAfter = args.out ?? path.join(dir, `${afterStem}.annotated.png`);
    const outBefore =
      args['annotate-before'] === 'false'
        ? null
        : (args['out-before'] ?? path.join(path.dirname(args.before), `${beforeStem}.annotated.png`));

    await assertOutputsNotInputs(
      { out: outAfter, 'out-before': outBefore, 'pair-out': args['pair-out'] },
      { before: args.before, after: args.after }
    );
    await assertDistinct({ out: outAfter, 'out-before': outBefore });

    await annotatePair({
      before: args.before,
      after: args.after,
      boxes,
      out: outAfter,
      outBefore,
      pairOut: args['pair-out'],
      width,
      height,
    });

    const union = boxes.reduce((sum, b) => sum + b.w * b.h, 0) / (width * height);
    console.log(`focus: ${boxes.length} boxes, ${(union * 100).toFixed(1)}% of the frame`);
    console.log('boxes: ' + boxes.map((b) => `[${b.x},${b.y} ${b.w}x${b.h}]`).join(' '));
    return;
  }

  if (args.image) {
    const meta = await sharp(args.image).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (!args.boxes.length) throw new Error('Manual mode needs at least one --box x,y,w,h');
    const boxes = args.boxes.map((b) => parseBox(b, width, height));
    const stem = path.basename(args.image, path.extname(args.image));
    const out = args.out ?? path.join(path.dirname(args.image), `${stem}.annotated.png`);
    const outAfter = args['out-after'];
    const pairOut = args['pair-out'];

    await assertOutputsNotInputs(
      { out, 'out-after': outAfter, 'pair-out': pairOut },
      { image: args.image, 'after-shot': args['after-shot'] }
    );
    await assertDistinct({ out, 'out-after': outAfter });

    let afterMeta = null;
    if (args['after-shot']) {
      afterMeta = await sharp(args['after-shot']).metadata();
      if (afterMeta.width !== width || afterMeta.height !== height) {
        throw new Error(
          `Manual pair frames differ: before ${width}x${height}, after ${afterMeta.width}x${afterMeta.height}. Re-capture at the same viewport and crop.`
        );
      }
    }

    await annotate({ source: args.image, out, boxes, width, height });
    console.log(`-> ${out}`);

    // Manual pair: boxes given once, applied to both frames plus a composite.
    if (args['after-shot'] && afterMeta) {
      const afterOut = outAfter ?? path.join(path.dirname(args['after-shot']), `${path.basename(args['after-shot'], path.extname(args['after-shot']))}.annotated.png`);
      await annotate({
        source: args['after-shot'],
        out: afterOut,
        boxes,
        width: afterMeta.width ?? width,
        height: afterMeta.height ?? height,
      });
      console.log(`after -> ${afterOut}`);
      if (pairOut) {
        await pairComposite({
          beforePath: args.image,
          afterPath: args['after-shot'],
          boxes,
          out: pairOut,
        });
        console.log(`pair  -> ${pairOut}`);
      }
    }
    return;
  }

  throw new Error('Pass --before and --after (diff mode) or --image with --box (manual mode).');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
