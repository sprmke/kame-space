export type Rect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export type Size = {
  width: number;
  height: number;
};

export type BadgePlacementInput = {
  regions: Array<{
    rect: Rect;
    caption: string | null;
    badge?: Size;
  }>;
  viewport: Size;
  strokeWidth: number;
};

export type BadgePlacement = {
  caption: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

/** Match the outline + offset drawn around each changed region. */
export function evidenceExclusionMargin(strokeWidth: number): number {
  return strokeWidth / 2 + 4 + 3;
}

function overlaps(a: Rect, b: Rect): boolean {
  return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
}

function isFree(box: Rect, obstacles: Rect[]): boolean {
  return !obstacles.some((obstacle) => overlaps(box, obstacle));
}

function distanceToRect(box: Rect, rect: Rect): number {
  const dx = box.left + (box.right - box.left) / 2 - (rect.left + (rect.right - rect.left) / 2);
  const dy = box.top + (box.bottom - box.top) / 2 - (rect.top + (rect.bottom - rect.top) / 2);
  return dx * dx + dy * dy;
}

/**
 * Place numbered badges outside every expanded changed region and every badge
 * already placed. Throws when no non-overlapping position exists so a capture
 * never succeeds with an unlabeled changed region.
 */
export function placeEvidenceBadges({
  regions,
  viewport,
  strokeWidth,
}: BadgePlacementInput): BadgePlacement[] {
  const expand = evidenceExclusionMargin(strokeWidth);
  const regionBoxes = regions.map(({ rect }) => ({
    left: rect.left - expand,
    top: rect.top - expand,
    right: rect.right + expand,
    bottom: rect.bottom + expand,
  }));
  const placedBadges: Rect[] = [];
  const placements: BadgePlacement[] = [];

  for (const region of regions) {
    if (!region.caption || !region.badge) continue;
    const bw = region.badge.width;
    const bh = region.badge.height;
    if (bw > viewport.width || bh > viewport.height) {
      throw new Error(`Evidence label "${region.caption}" does not fit in the viewport.`);
    }

    const maxLeft = Math.max(0, viewport.width - bw);
    const maxTop = Math.max(0, viewport.height - bh);
    const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));
    const r = region.rect;
    const preferred: Rect[] = [
      { left: r.left, top: r.top - expand - bh },
      { left: r.right - bw, top: r.top - expand - bh },
      { left: r.left, top: r.bottom + expand },
      { left: r.right - bw, top: r.bottom + expand },
      { left: r.right + expand, top: r.top },
      { left: r.left - expand - bw, top: r.top },
      { left: r.right + expand, top: r.bottom - bh },
      { left: r.left - expand - bw, top: r.bottom - bh },
    ].map((c) => {
      const left = clamp(c.left, maxLeft);
      const top = clamp(c.top, maxTop);
      return { left, top, right: left + bw, bottom: top + bh };
    });

    const obstacles = [...regionBoxes, ...placedBadges];
    let chosen = preferred.find((candidate) => isFree(candidate, obstacles));

    // No local spot clears the exclusion boxes (for example a changed button
    // inside a changed panel). Search every gap boundary around the obstacles.
    if (!chosen) {
      const xs = new Set<number>([0, maxLeft]);
      const ys = new Set<number>([0, maxTop]);
      for (const obstacle of obstacles) {
        xs.add(clamp(obstacle.left - bw, maxLeft));
        xs.add(clamp(obstacle.right, maxLeft));
        ys.add(clamp(obstacle.top - bh, maxTop));
        ys.add(clamp(obstacle.bottom, maxTop));
      }
      const grid: Rect[] = [];
      for (const left of xs) {
        for (const top of ys) {
          grid.push({ left, top, right: left + bw, bottom: top + bh });
        }
      }
      grid.sort((a, b) => distanceToRect(a, r) - distanceToRect(b, r));
      chosen = grid.find((candidate) => isFree(candidate, obstacles));
    }

    if (!chosen) {
      throw new Error(
        `Could not place evidence label "${region.caption}" without covering changed content.`
      );
    }

    placedBadges.push(chosen);
    placements.push({
      caption: region.caption,
      left: chosen.left,
      top: chosen.top,
      width: bw,
      height: bh,
    });
  }

  return placements;
}
