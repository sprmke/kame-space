import type { Locator, Page } from '@playwright/test';

/**
 * Capture-time evidence marking: draws the red change boxes required by
 * `.cursor/rules/pr-ui-evidence.mdc` directly on the page before a screenshot,
 * so the box hugs the real element instead of a guessed rectangle.
 *
 * Use `markChanged` on the before and the after build with the same selector
 * list. Pair the shots at the same viewport, crop and theme; the rule explains
 * why a mismatched pair is not evidence.
 */

const MARK_COLOR = '#ff1f1f';
const LABEL_BG = '#ff1f1f';
const LABEL_FG = '#ffffff';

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

let markCount = 0;

/** Outline every region in red and, when there is more than one, number it. */
export async function markChanged(
  page: Page,
  regions: EvidenceRegion[],
  options: MarkOptions = {}
): Promise<void> {
  const strokeWidth = options.strokeWidth ?? 4;
  const numbered = regions.length > 1;
  markCount = 0;

  for (const region of regions) {
    const target = region.locator.first();
    if ((await target.count()) === 0) continue;
    if (!(await target.isVisible().catch(() => false))) continue;

    markCount += 1;
    const index = markCount;
    const caption = region.label ?? (numbered ? String(index) : null);

    await target.evaluate(
      (element, config) => {
        const el = element as HTMLElement;
        el.style.setProperty('outline', `${config.strokeWidth}px solid ${config.color}`, 'important');
        el.style.setProperty('outline-offset', '3px', 'important');
        el.dataset.kameEvidenceMark = 'true';

        if (!config.caption) return;
        const rect = el.getBoundingClientRect();
        const badge = document.createElement('div');
        badge.dataset.kameEvidenceBadge = 'true';
        badge.textContent = config.caption;
        Object.assign(badge.style, {
          position: 'fixed',
          left: `${Math.max(rect.left, 0)}px`,
          top: `${Math.max(rect.top - 24, 0)}px`,
          zIndex: '2147483647',
          background: config.bg,
          color: config.fg,
          font: '700 13px/20px system-ui, sans-serif',
          padding: '1px 8px',
          borderRadius: '4px',
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
        } satisfies Partial<CSSStyleDeclaration>);
        document.body.appendChild(badge);
      },
      { strokeWidth, color: MARK_COLOR, bg: LABEL_BG, fg: LABEL_FG, caption }
    );
  }
}

/** Remove the marks so later captures in the same test are clean. */
export async function clearMarks(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.querySelectorAll('[data-kame-evidence-mark]').forEach((el) => {
      const node = el as HTMLElement;
      node.style.removeProperty('outline');
      node.style.removeProperty('outline-offset');
      delete node.dataset.kameEvidenceMark;
    });
    document.querySelectorAll('[data-kame-evidence-badge]').forEach((el) => el.remove());
  });
  markCount = 0;
}

/**
 * Mark the regions, screenshot, then clean up. Animations are disabled so a
 * before/after pair never differs only because a fade was mid-flight.
 */
export async function captureEvidence(
  page: Page,
  filePath: string,
  regions: EvidenceRegion[] = [],
  options: MarkOptions & { fullPage?: boolean } = {}
): Promise<void> {
  if (regions.length) await markChanged(page, regions, options);
  await page.screenshot({
    path: filePath,
    fullPage: options.fullPage ?? false,
    animations: 'disabled',
  });
  if (regions.length) await clearMarks(page);
}
