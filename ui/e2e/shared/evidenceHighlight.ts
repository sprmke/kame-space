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

/** Outline every region in red, numbering each one from its index in `regions`. */
export async function markChanged(
  page: Page,
  regions: EvidenceRegion[],
  options: MarkOptions = {}
): Promise<void> {
  const strokeWidth = options.strokeWidth ?? 4;
  const numbered = regions.length > 1;

  await clearMarks(page);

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

    if (!caption) continue;

    // Return the badge itself as the handle we keep; disposing its wrapper would
    // destroy the element handle we need later for cleanup.
    const badgeHandle = await handle.evaluateHandle(
      (el, config) => {
        const node = el as HTMLElement;
        const doc = node.ownerDocument;
        const rect = node.getBoundingClientRect();
        const badge = doc.createElement('div');
        badge.dataset.kameEvidenceBadge = 'true';
        badge.textContent = config.caption;
        // Keep the badge outside the changed content: above when there is room,
        // otherwise below the element.
        const fitsAbove = rect.top >= config.badgeHeight;
        const top = fitsAbove ? rect.top - config.badgeHeight : rect.bottom + 2;
        Object.assign(badge.style, {
          position: 'fixed',
          left: `${Math.max(rect.left, 0)}px`,
          top: `${Math.max(top, 0)}px`,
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
        return badge;
      },
      { caption, bg: LABEL_BG, fg: LABEL_FG, badgeHeight: BADGE_HEIGHT }
    );
    const badgeElement = badgeHandle.asElement();
    if (badgeElement) state.badges.push(badgeElement as ElementHandle<Element>);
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
    await settleAnimations(page);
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
