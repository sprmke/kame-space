import type { ElementHandle, Locator, Page } from '@playwright/test';

/**
 * Capture-time evidence marking: draws the red change boxes required by
 * `.cursor/rules/pr-ui-evidence.mdc` directly on the page before a screenshot,
 * so the box hugs the real element instead of a guessed rectangle.
 *
 * Use `markChanged` on the before and the after build with the same `regions`
 * list. Numbers come from each region's position in that list, so a region keeps
 * the same number on both frames even when it only exists on one of them.
 */

const MARK_COLOR = '#ff1f1f';
const LABEL_BG = '#ff1f1f';
const LABEL_FG = '#ffffff';
const BADGE_HEIGHT = 22;

export type EvidenceRegion = {
  /** Element to box. The first visible match is used. */
  locator: Locator;
  /** Optional caption drawn in the red label, e.g. "Guest card header". */
  label?: string;
};

type MarkOptions = {
  /** Stroke width in px. Defaults to 4. */
  strokeWidth?: number;
};

type PriorStyles = {
  outline: { value: string; priority: string };
  offset: { value: string; priority: string };
};

type MarkedElement = {
  element: ElementHandle<Element>;
  outline: PriorStyles['outline'];
  offset: PriorStyles['offset'];
};

type PageState = {
  marks: MarkedElement[];
  badges: ElementHandle<Element>[];
};

/** Annotation state is per Page so marking one page never restores another's marks. */
const stateByPage = new WeakMap<Page, PageState>();

function stateFor(page: Page): PageState {
  let state = stateByPage.get(page);
  if (!state) {
    state = { marks: [], badges: [] };
    stateByPage.set(page, state);
  }
  return state;
}

type RegionRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

type PlacedRegion = {
  rect: RegionRect;
  caption: string | null;
};

/** Outline every region in red, numbering each one from its index in `regions`. */
export async function markChanged(
  page: Page,
  regions: EvidenceRegion[],
  options: MarkOptions = {}
): Promise<void> {
  const strokeWidth = options.strokeWidth ?? 4;
  const numbered = regions.length > 1;

  await clearMarks(page);

  const placed: PlacedRegion[] = [];

  for (let index = 0; index < regions.length; index += 1) {
    const region = regions[index];
    // `filter({ visible: true })` skips hidden matches so a leading hidden node does
    // not swallow the region.
    const target = region.locator.filter({ visible: true }).first();
    if ((await target.count()) === 0) continue;

    const handle = await target.elementHandle();
    if (!handle) continue;

    const caption = region.label
      ? numbered
        ? `${index + 1}. ${region.label}`
        : region.label
      : numbered
        ? String(index + 1)
        : null;

    const prior = (await handle.evaluate(
      (el, config) => {
        const node = el as HTMLElement;
        const saved = {
          outline: {
            value: node.style.getPropertyValue('outline'),
            priority: node.style.getPropertyPriority('outline'),
          },
          offset: {
            value: node.style.getPropertyValue('outline-offset'),
            priority: node.style.getPropertyPriority('outline-offset'),
          },
        };
        node.style.setProperty('outline', `${config.strokeWidth}px solid ${config.color}`, 'important');
        node.style.setProperty('outline-offset', '3px', 'important');
        node.dataset.kameEvidenceMark = 'true';
        return saved;
      },
      { strokeWidth, color: MARK_COLOR }
    )) as PriorStyles;

    const state = stateFor(page);
    state.marks.push({
      element: handle as ElementHandle<Element>,
      outline: prior.outline,
      offset: prior.offset,
    });

    // `boundingBox()` is relative to the main-page viewport, so targets inside
    // child frames line up with badges drawn in the main document.
    const box = await target.boundingBox();
    if (!box) continue;
    const rect: RegionRect = {
      left: box.x,
      top: box.y,
      right: box.x + box.width,
      bottom: box.y + box.height,
      width: box.width,
      height: box.height,
    };
    placed.push({ rect, caption });
  }

  if (placed.some((region) => region.caption)) {
    await page.evaluate(
      (config) => {
        const doc = document;
        // Match the outline + offset drawn around each changed region so a badge
        // never covers a region's red stroke or content.
        const expand = config.strokeWidth / 2 + 4 + 3;
        const regionBoxes = config.items.map((item) => ({
          left: item.rect.left - expand,
          top: item.rect.top - expand,
          right: item.rect.right + expand,
          bottom: item.rect.bottom + expand,
        }));
        const placedBadges: { left: number; top: number; right: number; bottom: number }[] = [];
        const overlaps = (a: { left: number; top: number; right: number; bottom: number }, b: { left: number; top: number; right: number; bottom: number }) =>
          !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);

        for (const item of config.items) {
          if (!item.caption) continue;
          const badge = doc.createElement('div');
          badge.dataset.kameEvidenceBadge = 'true';
          badge.textContent = item.caption;
          Object.assign(badge.style, {
            position: 'fixed',
            left: '0px',
            top: '0px',
            zIndex: '2147483647',
            background: config.bg,
            color: config.fg,
            font: '700 13px/20px system-ui, sans-serif',
            padding: '1px 8px',
            borderRadius: '4px',
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
          } satisfies Partial<CSSStyleDeclaration>);
          doc.body.appendChild(badge);
          const bw = badge.offsetWidth;
          const bh = Math.max(badge.offsetHeight, config.badgeHeight);
          const r = item.rect;
          // Clear the full exclusion margin around every changed region.
          const candidates = [
            { left: r.left, top: r.top - expand - bh },
            { left: r.right - bw, top: r.top - expand - bh },
            { left: r.left, top: r.bottom + expand },
            { left: r.right - bw, top: r.bottom + expand },
            { left: r.right + expand, top: r.top },
            { left: r.left - expand - bw, top: r.top },
            { left: r.right + expand, top: r.bottom - bh },
            { left: r.left - expand - bw, top: r.bottom - bh },
          ].map((c) => ({
            left: Math.max(0, Math.min(c.left, window.innerWidth - bw)),
            top: Math.max(0, Math.min(c.top, window.innerHeight - bh)),
          }));
          const free = (c: { left: number; top: number }) => {
            const box = { left: c.left, top: c.top, right: c.left + bw, bottom: c.top + bh };
            return (
              !regionBoxes.some((rb) => overlaps(box, rb)) &&
              !placedBadges.some((pb) => overlaps(box, pb))
            );
          };
          const chosen = candidates.find(free);
          if (!chosen) {
            badge.remove();
            continue;
          }
          badge.style.left = `${chosen.left}px`;
          badge.style.top = `${chosen.top}px`;
          placedBadges.push({
            left: chosen.left,
            top: chosen.top,
            right: chosen.left + bw,
            bottom: chosen.top + bh,
          });
        }
      },
      {
        items: placed,
        badgeHeight: BADGE_HEIGHT,
        bg: LABEL_BG,
        fg: LABEL_FG,
        strokeWidth,
      }
    );
    const state = stateFor(page);
    state.badges = ((await page.$$('[data-kame-evidence-badge]')) ?? []) as ElementHandle<Element>[];
  }
}

/** Remove the marks so later captures in the same test are clean. */
export async function clearMarks(page: Page): Promise<void> {
  const state = stateByPage.get(page);
  if (!state) {
    await page
      .evaluate(() => {
        document.querySelectorAll('[data-kame-evidence-badge]').forEach((el) => el.remove());
      })
      .catch(() => undefined);
    return;
  }

  for (const mark of state.marks) {
    await mark.element
      .evaluate((el, prior) => {
        const node = el as HTMLElement;
        for (const [prop, saved] of [
          ['outline', prior.outline],
          ['outline-offset', prior.offset],
        ] as const) {
          if (saved.value) node.style.setProperty(prop, saved.value, saved.priority);
          else node.style.removeProperty(prop);
        }
        delete node.dataset.kameEvidenceMark;
      }, { outline: mark.outline, offset: mark.offset })
      .catch(() => undefined);
  }
  for (const badge of state.badges) {
    await badge.evaluate((el) => el.remove()).catch(() => undefined);
  }
  state.marks = [];
  state.badges = [];
  await page
    .evaluate(() => {
      document.querySelectorAll('[data-kame-evidence-badge]').forEach((el) => el.remove());
    })
    .catch(() => undefined);
}

/**
 * Settle finite animations so a badge measured now still matches the pixels the
 * screenshot captures (Playwright finishes animations during screenshot prep).
 */
async function settleAnimations(page: Page): Promise<void> {
  await page
    .evaluate(() => {
      for (const animation of document.getAnimations()) {
        try {
          animation.finish();
        } catch {
          // Infinite animations cannot finish; leave them running.
        }
      }
    })
    .catch(() => undefined);
}

/**
 * Mark the regions, screenshot, then always clean up. A cleanup failure never
 * hides the original capture failure.
 */
export async function captureEvidence(
  page: Page,
  filePath: string,
  regions: EvidenceRegion[] = [],
  options: MarkOptions & { fullPage?: boolean } = {}
): Promise<void> {
  let failure: unknown;
  try {
    // Wait for web fonts so wrapped text has settled before positions are read.
    await page
      .evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve()))
      .catch(() => undefined);
    await settleAnimations(page);
    // Read target positions only after fonts and animations have settled.
    await page
      .evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve()))
      .catch(() => undefined);
    if (regions.length) await markChanged(page, regions, options);
    await page.screenshot({
      path: filePath,
      fullPage: options.fullPage ?? false,
      animations: 'disabled',
    });
  } catch (error) {
    failure = error;
  }

  // Always clean up, including after a failed capture, without hiding the capture error.
  let cleanupFailure: unknown;
  if (regions.length) {
    try {
      await clearMarks(page);
    } catch (error) {
      cleanupFailure = error;
    }
  }

  if (failure) throw failure;
  if (cleanupFailure) throw cleanupFailure;
}
