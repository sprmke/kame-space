/**
 * Builds the before/after review page for a UX pass.
 *
 *   node scripts/dev/build-ui-review.mjs <review-dir> <title>
 *
 * Reads `<review-dir>/before` and `<review-dir>/after`, pairs the frames by file name and
 * writes `<review-dir>/review.html`: a width filter, a sticky section nav and one row per
 * surface. Frames that exist in only one state render on their own.
 */

import { readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

const [dir, title = 'UI review'] = process.argv.slice(2);
if (!dir) {
  console.error('usage: node scripts/dev/build-ui-review.mjs <review-dir> [title]');
  process.exit(1);
}

const frames = (state) => {
  const path = join(dir, state);
  if (!existsSync(path)) return [];
  return readdirSync(path)
    .filter((f) => f.endsWith('.png'))
    .map((f) => basename(f, '.png'));
};

const before = frames('before');
const after = frames('after');
const all = [...new Set([...before, ...after])].sort();

const widthOf = (name) => {
  const m = name.match(/-(\d{3,4})$/);
  return m ? m[1] : 'dialog';
};

const rows = all
  .map((name) => {
    const w = widthOf(name);
    const hasBefore = before.includes(name);
    const hasAfter = after.includes(name);
    const cell = (state, present) =>
      present
        ? `<a class="shot" href="${state}/${name}.png" target="_blank" rel="noreferrer"><img loading="lazy" src="${state}/${name}.png" alt="${state} ${name}"></a>`
        : '<div class="shot missing">not captured</div>';
    return `<tr data-width="${w}" id="${name}">
      <th scope="row"><span class="name">${name}</span><span class="w">${w === 'dialog' ? 'dialog' : w + 'px'}</span></th>
      <td><span class="tag tag-before">before</span>${cell('before', hasBefore)}</td>
      <td><span class="tag tag-after">after</span>${cell('after', hasAfter)}</td>
    </tr>`;
  })
  .join('\n');

const widths = [...new Set(all.map(widthOf))];

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  :root { color-scheme: light; --ink:#0f172a; --muted:#64748b; --line:#e2e8f0; --teal:#0f766e; --bg:#f8fafc; }
  * { box-sizing: border-box; }
  body { margin:0; font:14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color:var(--ink); background:var(--bg); }
  header { position:sticky; top:0; z-index:5; background:#fff; border-bottom:1px solid var(--line); padding:12px 20px; display:flex; gap:16px; align-items:center; flex-wrap:wrap; }
  h1 { font-size:15px; margin:0; font-weight:650; }
  .meta { color:var(--muted); font-size:12px; }
  .filters { margin-left:auto; display:flex; gap:6px; }
  button { font:inherit; font-size:12px; padding:4px 10px; border-radius:999px; border:1px solid var(--line); background:#fff; cursor:pointer; }
  button[aria-pressed="true"] { background:var(--teal); border-color:var(--teal); color:#fff; }
  main { padding:16px 20px 60px; }
  table { border-collapse:separate; border-spacing:0 14px; width:100%; }
  th { text-align:left; vertical-align:top; width:190px; padding:6px 12px 0 0; font-weight:500; }
  .name { display:block; font-size:12px; word-break:break-word; }
  .w { display:block; color:var(--muted); font-size:11px; }
  td { vertical-align:top; padding:0 8px; width:calc((100% - 190px)/2); }
  .tag { display:inline-block; font-size:10px; letter-spacing:.04em; text-transform:uppercase; padding:1px 6px; border-radius:4px; margin-bottom:4px; }
  .tag-before { background:#fee2e2; color:#991b1b; }
  .tag-after { background:#ccfbf1; color:#115e59; }
  .shot { display:block; border:1px solid var(--line); border-radius:8px; overflow:hidden; background:#fff; }
  .shot img { display:block; width:100%; height:auto; }
  .shot.missing { display:flex; align-items:center; justify-content:center; min-height:80px; color:var(--muted); font-size:12px; }
  tr[hidden] { display:none; }
</style>
</head>
<body>
<header>
  <div>
    <h1>${title}</h1>
    <div class="meta">${all.length} surfaces · before <code>origin/develop</code> · after this branch · click a frame to open full size</div>
  </div>
  <div class="filters" role="group" aria-label="Width">
    <button data-w="all" aria-pressed="true">All</button>
    ${widths.map((w) => `<button data-w="${w}" aria-pressed="false">${w === 'dialog' ? 'Dialogs' : w + 'px'}</button>`).join('')}
  </div>
</header>
<main>
<table>
<tbody>
${rows}
</tbody>
</table>
</main>
<script>
  const buttons = [...document.querySelectorAll('.filters button')];
  const rows = [...document.querySelectorAll('tbody tr')];
  buttons.forEach((b) => b.addEventListener('click', () => {
    buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    const w = b.dataset.w;
    rows.forEach((r) => { r.hidden = w !== 'all' && r.dataset.width !== w; });
  }));
</script>
</body>
</html>
`;

writeFileSync(join(dir, 'review.html'), html);
console.log(`wrote ${join(dir, 'review.html')} (${all.length} surfaces)`);
