import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('openpolotno/config', () => ({ onLoadError: vi.fn() }));

import { collectDocumentImageUrls } from '@/features/dashboard/marketing/lib/polotno/documentImages';
import {
  matchFailedUrls,
  PosterRenderError,
  probeDocumentImages,
  recordLoadFailureForTests,
  resetLoadFailuresForTests,
  startLoadGuard,
} from '@/features/dashboard/marketing/lib/polotno/polotnoLoadGuard';

const doc = {
  pages: [
    {
      children: [
        { type: 'image', src: 'https://cdn.test/a.jpg' },
        { type: 'text', text: 'hi' },
        { type: 'image', src: 'https://cdn.test/b.jpg' },
        { type: 'image', src: 'https://cdn.test/a.jpg' },
      ],
    },
  ],
};

const loadsEveryImage = async () => undefined;

describe('collectDocumentImageUrls', () => {
  it('returns each image src once', () => {
    expect(collectDocumentImageUrls(doc)).toEqual([
      'https://cdn.test/a.jpg',
      'https://cdn.test/b.jpg',
    ]);
  });

  it('tolerates junk input', () => {
    expect(collectDocumentImageUrls(null)).toEqual([]);
    expect(collectDocumentImageUrls('x')).toEqual([]);
  });

  it('can exclude video sources when probing images', () => {
    const withVideo = {
      pages: [
        {
          children: [
            { type: 'image', src: 'https://cdn.test/a.jpg' },
            { type: 'video', src: 'https://cdn.test/clip.mp4' },
          ],
        },
      ],
    };
    expect(collectDocumentImageUrls(withVideo, { imagesOnly: true })).toEqual([
      'https://cdn.test/a.jpg',
    ]);
  });
});

describe('matchFailedUrls', () => {
  it('matches labels that carry the url', () => {
    const labels = ['image with id 7 url: https://cdn.test/b.jpg'];
    expect(matchFailedUrls(labels, ['https://cdn.test/a.jpg', 'https://cdn.test/b.jpg'])).toEqual([
      'https://cdn.test/b.jpg',
    ]);
  });

  it('matches long urls that the label cut at 200 characters', () => {
    const long = `https://cdn.test/${'x'.repeat(300)}.jpg`;
    expect(matchFailedUrls([`image with id 1 url: ${long.slice(0, 200)}`], [long])).toEqual([long]);
  });

  it('returns nothing without failures', () => {
    expect(matchFailedUrls([], ['https://cdn.test/a.jpg'])).toEqual([]);
  });
});

describe('probeDocumentImages', () => {
  it('reports an image that fails to decode without mocking onLoadError', async () => {
    const loadImage = async (url: string) => {
      if (url.endsWith('b.jpg')) throw new Error('404');
    };
    expect(await probeDocumentImages(doc, loadImage)).toEqual(['https://cdn.test/b.jpg']);
  });

  it('returns nothing when every image decodes', async () => {
    expect(await probeDocumentImages(doc, loadsEveryImage)).toEqual([]);
  });
});

describe('startLoadGuard', () => {
  beforeEach(() => {
    resetLoadFailuresForTests();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-15T00:00:00.000Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('passes when nothing failed', async () => {
    await expect(
      startLoadGuard(doc, { loadImage: loadsEveryImage }).assertClean()
    ).resolves.toBeUndefined();
  });

  it('throws a typed error naming the failed photo', async () => {
    const guard = startLoadGuard(doc, {
      loadImage: async (url) => {
        if (url.endsWith('b.jpg')) throw new Error('failed');
      },
    });
    await expect(guard.assertClean()).rejects.toThrow(PosterRenderError);
    expect(await guard.failed()).toEqual(['https://cdn.test/b.jpg']);
  });

  it('ignores failures for photos that are not in this document', async () => {
    const guard = startLoadGuard(doc, { loadImage: loadsEveryImage });
    recordLoadFailureForTests('image with id 9 url: https://other.test/z.jpg');
    await expect(guard.assertClean()).resolves.toBeUndefined();
  });

  it('counts a recorded failure in the same millisecond the guard started', async () => {
    recordLoadFailureForTests('image with id 3 url: https://cdn.test/b.jpg');
    const guard = startLoadGuard(doc, { loadImage: loadsEveryImage });
    expect(await guard.failed()).toEqual(['https://cdn.test/b.jpg']);
    guard.reset();
    expect(await guard.failed()).toEqual([]);
  });

  it('ignores a recorded failure from an earlier millisecond', async () => {
    recordLoadFailureForTests('image with id 3 url: https://cdn.test/b.jpg');
    vi.advanceTimersByTime(1);
    const guard = startLoadGuard(doc, { loadImage: loadsEveryImage });
    expect(await guard.failed()).toEqual([]);
  });
});
