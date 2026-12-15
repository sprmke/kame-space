import { describe, expect, it } from 'vitest';

import {
  evidenceExclusionMargin,
  placeEvidenceBadges,
  type Rect,
} from './evidenceBadgePlacement';

const badge = { width: 80, height: 22 };
const strokeWidth = 4;

function expanded(rect: Rect): Rect {
  const margin = evidenceExclusionMargin(strokeWidth);
  return {
    left: rect.left - margin,
    top: rect.top - margin,
    right: rect.right + margin,
    bottom: rect.bottom + margin,
  };
}

function intersects(a: Rect, b: Rect): boolean {
  return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
}

describe('placeEvidenceBadges', () => {
  it('finds a free spot for a child inside a changed panel instead of dropping its number', () => {
    const parent = { left: 0, top: 0, right: 375, bottom: 300 };
    const child = { left: 100, top: 100, right: 200, bottom: 150 };
    const placements = placeEvidenceBadges({
      regions: [
        { rect: parent, caption: '1. Panel', badge },
        { rect: child, caption: '2. Button', badge },
      ],
      viewport: { width: 375, height: 800 },
      strokeWidth,
    });

    expect(placements.map((p) => p.caption)).toEqual(['1. Panel', '2. Button']);
    const obstacles = [expanded(parent), expanded(child)];
    for (const [index, placement] of placements.entries()) {
      const box = {
        left: placement.left,
        top: placement.top,
        right: placement.left + placement.width,
        bottom: placement.top + placement.height,
      };
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(375);
      expect(box.bottom).toBeLessThanOrEqual(800);
      for (const obstacle of obstacles) expect(intersects(box, obstacle)).toBe(false);
      for (const other of placements.slice(index + 1)) {
        const otherBox = {
          left: other.left,
          top: other.top,
          right: other.left + other.width,
          bottom: other.top + other.height,
        };
        expect(intersects(box, otherBox)).toBe(false);
      }
    }
  });

  it('keeps a second label clear of an adjacent changed control', () => {
    const a = { left: 100, top: 80, right: 250, bottom: 120 };
    const b = { left: 100, top: 125, right: 250, bottom: 165 };
    const placements = placeEvidenceBadges({
      regions: [
        { rect: a, caption: '1', badge },
        { rect: b, caption: '2', badge },
      ],
      viewport: { width: 375, height: 800 },
      strokeWidth,
    });
    expect(placements).toHaveLength(2);
    const obstacles = [expanded(a), expanded(b)];
    for (const p of placements) {
      const box = { left: p.left, top: p.top, right: p.left + p.width, bottom: p.top + p.height };
      for (const obstacle of obstacles) expect(intersects(box, obstacle)).toBe(false);
    }
  });

  it('rejects the capture when no free position exists', () => {
    expect(() =>
      placeEvidenceBadges({
        regions: [{ rect: { left: 0, top: 0, right: 100, bottom: 50 }, caption: '1', badge }],
        viewport: { width: 100, height: 50 },
        strokeWidth,
      })
    ).toThrow(/without covering changed content/);
  });
});
