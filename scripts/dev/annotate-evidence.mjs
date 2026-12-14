#!/usr/bin/env node
/**
 * Annotate UX evidence screenshots with red change boxes.
 *
 * Two modes:
 *   1. Diff mode (default when --before and --after are given): compare the pair
 *      pixel by pixel, cluster the changed areas, and draw a red box around each
 *      so a reviewer can see exactly what moved.
 *   2. Manual mode (--box): draw boxes at explicit coordinates.
 *
 * Usage:
 *   bun run evidence:annotate --before before.png --after after.png --out out.png
 *   bun run evidence:annotate --before b.png --after a.png --out-dir ./annotated
 *   bun run evidence:annotate --image shot.png --out out.png --box 10,20,300,120
 *
 * Boxes print as `x,y,w,h`. Percentages are allowed: `--box 5%,10%,40%,20%`.
 * See .cursor/rules/pr-ui-evidence.mdc for when this is required.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

import sharp from 'sharp';

const RED = { r: 255, g: 31, b: 31 };
const WHITE = { r: 255, g: 255, b: 255 };

function parseArgs(argv) {
  const out = { boxes: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const value = argv[i + 1];
    if (key === 'box') {
      out.boxes.push(value);
      i += 1;
      continue;
    }
    out[key] = value;
    i += 1;
  }
  return out;
}

function toNumber(value, total) {
  if (typeof value !== 'string') return Number(value);
  const trimmed = value.trim();
  if (trimmed.endsWith('%')) return Math.round((parseFloat(trimmed) / 100) * total);
  return Math.round(parseFloat(trimmed));
}

function parseBox(spec, width, height) {
  const parts = spec.split(',').map((p) => p.trim());
  if (parts.length !== 4) throw new Error(`Bad --box "${spec}", expected x,y,w,h`);
  const [x, y, w, h] = parts;
  return {
    x: toNumber(x, width),
    y: toNumber(y, height),
    w: toNumber(w, width),
    h: toNumber(h, height),
  };
}

/** Pixel diff -> changed cell grid, clustered into rectangles. */
async function diffBoxes(beforePath, afterPath, opts) {
  const cell = opts.cell ?? 8;
  const threshold = opts.threshold ?? 26;
  const coverage = opts.coverage ?? 0.08;
  const padding = opts.padding ?? 10;
  const gap = opts.gap ?? 24;

  const before = sharp(beforePath);
  const after = sharp(afterPath);
  const [bm, am] = await Promise.all([before.metadata(), after.metadata()]);

  // A pair is only comparable at the same viewport. Full-page shots of the same
  // width may differ in height when the page got shorter; compare the common
  // top region in that case. Anything else is a different framing: refuse.
  const sameWidth = bm.width === am.width;
  const sameHeight = bm.height === am.height;
  if (!sameWidth || (!sameHeight && !opts.cropCommon)) {
    if (!opts.allowSizeMismatch) {
      throw new Error(
        `Frames differ: before ${bm.width}x${bm.height}, after ${am.width}x${am.height}.\n` +
          (sameWidth
            ? 'Same width but different height: pass --crop-common to compare the shared top area, '
            : 'Re-capture the pair at the same viewport and the same crop, ') +
          'or pass --allow-size-mismatch to override.'
      );
    }
  }

  const width = Math.min(bm.width ?? 0, am.width ?? 0);
  const height = Math.min(bm.height ?? 0, am.height ?? 0);
  if (!width || !height) throw new Error('Could not read image dimensions');
  if (!sameHeight) {
    console.log(
      `note: heights differ (${bm.height} vs ${am.height}); comparing the shared top ${height}px`
    );
  }

  const raw = (img) =>
    img.extract({ left: 0, top: 0, width, height }).ensureAlpha().raw().toBuffer();

  const [b, a] = await Promise.all([raw(sharp(beforePath)), raw(sharp(afterPath))]);

  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const grid = new Uint8Array(cols * rows);

  for (let y = 0; y < height; y += 1) {
    const gy = Math.floor(y / cell);
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const dr = Math.abs(b[i] - a[i]);
      const dg = Math.abs(b[i + 1] - a[i + 1]);
      const db = Math.abs(b[i + 2] - a[i + 2]);
      if (Math.max(dr, dg, db) > threshold) {
        grid[gy * cols + Math.floor(x / cell)] += 1;
      }
    }
  }

  const perCell = cell * cell;
  const changed = new Uint8Array(cols * rows);
  for (let i = 0; i < grid.length; i += 1) {
    if (grid[i] / perCell >= coverage) changed[i] = 1;
  }

  // connected components (4-way)
  const seen = new Uint8Array(cols * rows);
  const rects = [];
  for (let start = 0; start < changed.length; start += 1) {
    if (!changed[start] || seen[start]) continue;
    const stack = [start];
    seen[start] = 1;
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

  const pad = (r) => ({
    x: Math.max(0, r.x - padding),
    y: Math.max(0, r.y - padding),
    w: Math.min(width - Math.max(0, r.x - padding), r.w + padding * 2),
    h: Math.min(height - Math.max(0, r.y - padding), r.h + padding * 2),
  });

  const near = (p, q) =>
    !(
      p.x + p.w + gap < q.x ||
      q.x + q.w + gap < p.x ||
      p.y + p.h + gap < q.y ||
      q.y + q.h + gap < p.y
    );

  // merge nearby rects until stable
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

  // drop noise: keep boxes that are meaningful in size
  merged = merged.filter((r) => r.w * r.h >= 900);
  merged.sort((p, q) => q.w * q.h - p.w * p.h);
  return { boxes: merged.slice(0, opts.maxBoxes ?? 12), width, height };
}

function boxSvg(boxes, width, height) {
  const stroke = 4;
  const parts = boxes.map((box, index) => {
    // clamp inside the frame so the stroke is never half-clipped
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

/**
 * Side-by-side BEFORE | AFTER composite cropped to the changed region, so a
 * reviewer sees the actual change at a readable size instead of hunting for a
 * box inside a full page.
 */
async function pairComposite({ beforePath, afterPath, boxes, out, height = 380 }) {
  const pad = 28;
  const metaB = await sharp(beforePath).metadata();
  const metaA = await sharp(afterPath).metadata();
  const w = Math.min(metaB.width ?? 0, metaA.width ?? 0);
  const h = Math.min(metaB.height ?? 0, metaA.height ?? 0);
  if (!w || !h) throw new Error('Could not read image dimensions');

  // clamp the crop inside the smaller of the two frames
  const rawX = Math.min(...boxes.map((b) => b.x)) - pad;
  const rawY = Math.min(...boxes.map((b) => b.y)) - pad;
  const rawR = Math.max(...boxes.map((b) => b.x + b.w)) + pad;
  const rawB = Math.max(...boxes.map((b) => b.y + b.h)) + pad;
  const unionX = Math.min(Math.max(0, rawX), Math.max(0, w - 240));
  const unionY = Math.min(Math.max(0, rawY), Math.max(0, h - 120));
  const cropW = Math.max(1, Math.min(Math.max(240, rawR - unionX), w - unionX));
  const cropH = Math.max(1, Math.min(Math.max(120, rawB - unionY), h - unionY));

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
  await sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background: '#ffffff' },
  })
    .composite([
      { input: bufB, top: headerH, left: 0 },
      { input: bufA, top: headerH, left: outW + gap },
      { input: overlay, top: 0, left: 0 },
    ])
    .png()
    .toFile(out);
  return out;
}

async function annotate({ source, out, boxes, width, height }) {
  const overlay = boxSvg(boxes, width, height);
  await mkdir(path.dirname(out), { recursive: true });
  await sharp(source)
    .composite([{ input: overlay, top: 0, left: 0 }])
    .png()
    .toFile(out);
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.before && args.after) {
    const { boxes, width, height } = await diffBoxes(args.before, args.after, {
      cell: args.cell ? Number(args.cell) : undefined,
      threshold: args.threshold ? Number(args.threshold) : undefined,
      coverage: args.coverage ? Number(args.coverage) : undefined,
      padding: args.padding ? Number(args.padding) : undefined,
      gap: args.gap ? Number(args.gap) : undefined,
      maxBoxes: args['max-boxes'] ? Number(args['max-boxes']) : undefined,
      allowSizeMismatch: args['allow-size-mismatch'] === 'true',
      cropCommon: args['crop-common'] === 'true' || args['crop-common'] === undefined,
    });

    if (!boxes.length) {
      console.log('No changed regions above threshold. Nothing to annotate.');
      return;
    }

    const stem = path.basename(args.after, path.extname(args.after));
    const outAfter = args.out ?? path.join(args['out-dir'] ?? '.', `${stem}.annotated.png`);
    const outBefore =
      args['annotate-before'] === 'false'
        ? null
        : (args['out-before'] ??
          path.join(
            path.dirname(outAfter),
            `${path.basename(args.before, path.extname(args.before))}.annotated.png`
          ));

    await annotate({ source: args.after, out: outAfter, boxes, width, height });
    console.log(`after  -> ${outAfter}`);

    if (args['pair-out']) {
      await pairComposite({
        beforePath: args.before,
        afterPath: args.after,
        boxes,
        out: args['pair-out'],
      });
      console.log(`pair   -> ${args['pair-out']}`);
    }

    const union = boxes.reduce((sum, b) => sum + b.w * b.h, 0) / (width * height);
    console.log(`focus: ${boxes.length} boxes, ${(union * 100).toFixed(1)}% of the frame`);

    if (outBefore) {
      // same boxes on the before shot: shows where to look in both frames
      const beforeMeta = await sharp(args.before).metadata();
      await annotate({
        source: args.before,
        out: outBefore,
        boxes,
        width: beforeMeta.width ?? width,
        height: beforeMeta.height ?? height,
      });
      console.log(`before -> ${outBefore}`);
    }

    console.log(`boxes: ${boxes.map((b) => `[${b.x},${b.y} ${b.w}x${b.h}]`).join(' ')}`);
    for (const box of boxes) console.log(`  ${box.x},${box.y},${box.w},${box.h}`);
    return;
  }

  if (args.image) {
    const meta = await sharp(args.image).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (!args.boxes.length) throw new Error('Manual mode needs at least one --box x,y,w,h');
    const boxes = args.boxes.map((b) => parseBox(b, width, height));
    const out =
      args.out ??
      path.join('.', `${path.basename(args.image, path.extname(args.image))}.annotated.png`);
    await annotate({ source: args.image, out, boxes, width, height });
    console.log(`-> ${out}`);
    return;
  }

  throw new Error('Pass --before and --after (diff mode) or --image with --box (manual mode).');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
