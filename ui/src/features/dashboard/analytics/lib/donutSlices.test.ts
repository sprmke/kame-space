import { describe, expect, it } from 'vitest';

import { buildDonutPoints, DONUT_MAX_SLICES } from '@/features/dashboard/analytics/lib/donutSlices';

function slice(key: string, count: number) {
  return { key, label: key, count, color: '#000000' };
}

describe('buildDonutPoints', () => {
  it('folds the tail into Others so the legend stays short', () => {
    const points = buildDonutPoints([
      slice('a', 9),
      slice('b', 8),
      slice('c', 7),
      slice('d', 6),
      slice('e', 5),
      slice('f', 4),
      slice('g', 3),
    ]);

    expect(points).toHaveLength(DONUT_MAX_SLICES);
    expect(points.at(-1)?.label).toBe('Others');
    expect(points.at(-1)?.count).toBe(7);
    expect(points.reduce((sum, point) => sum + point.count, 0)).toBe(42);
  });

  it('keeps a short list as-is, ranked by count', () => {
    const points = buildDonutPoints([slice('small', 2), slice('big', 8)]);

    expect(points.map((point) => point.label)).toEqual(['big', 'small']);
    expect(points[0].pct).toBe(80);
    expect(points[1].pct).toBe(20);
  });

  it('drops empty slices and returns nothing for an empty period', () => {
    expect(buildDonutPoints([slice('none', 0)])).toEqual([]);
    expect(buildDonutPoints([])).toEqual([]);
  });

  it('counts sources the list left out in Others and in every share', () => {
    const points = buildDonutPoints([slice('a', 30), slice('b', 20)], { total: 100 });

    expect(points.map((point) => [point.label, point.count, point.pct])).toEqual([
      ['a', 30, 30],
      ['b', 20, 20],
      ['Others', 50, 50],
    ]);
  });

  it('adds left-out sources to the folded tail', () => {
    const points = buildDonutPoints([slice('a', 5), slice('b', 3), slice('c', 2)], {
      maxSlices: 2,
      total: 20,
    });

    expect(points.map((point) => [point.label, point.count, point.pct])).toEqual([
      ['a', 5, 25],
      ['Others', 15, 75],
    ]);
  });

  it('uses the caller colour for the Others row', () => {
    const points = buildDonutPoints([slice('a', 1), slice('b', 1), slice('c', 1)], {
      maxSlices: 2,
      othersColor: '#abcdef',
    });

    expect(points).toHaveLength(2);
    expect(points[1]).toMatchObject({ label: 'Others', color: '#abcdef', count: 2 });
  });
});
