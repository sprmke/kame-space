import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  HOST_TOUR_CHAPTER_STARTS,
  HOST_TOUR_DURATION_IN_FRAMES,
  HOST_TOUR_FEATURE_COUNT,
  HOST_TOUR_FPS,
  HOST_TOUR_NARRATION_START_DELAY,
  hostTourBeatIndexAtFrame,
  hostTourChapterIndexAtFrame,
  hostTourChapters,
} from '@/features/guest/marketing/for-hosts/data/hostTourChapters';
import { hostTourNarration } from '@/features/guest/marketing/for-hosts/data/hostTourNarration';

const PUBLIC_DIR = join(__dirname, '../../../../../../public');

describe('host tour chapters', () => {
  it('has one chapter per narration line, in order', () => {
    expect(hostTourChapters.map((chapter) => chapter.id)).toEqual(
      hostTourNarration.map((line) => line.id)
    );
  });

  it('opens and closes on bookend title cards', () => {
    expect(hostTourChapters[0].bookend).toBe(true);
    expect(hostTourChapters.at(-1)?.bookend).toBe(true);
    expect(HOST_TOUR_FEATURE_COUNT).toBe(hostTourChapters.length - 2);
  });

  it('uses conversational narration with enough room to explain each chapter', () => {
    for (const line of hostTourNarration) {
      const wordCount = line.text.trim().split(/\s+/).length;
      expect(wordCount, line.id).toBeGreaterThanOrEqual(24);
      expect(wordCount, line.id).toBeLessThanOrEqual(36);
      expect(line.text, line.id).not.toMatch(/[–—]/);
    }
  });

  it('ships an MP3 for every chapter', () => {
    for (const chapter of hostTourChapters) {
      expect(existsSync(join(PUBLIC_DIR, chapter.audioSrc)), chapter.audioSrc).toBe(true);
    }
  });

  it('gives every voice line room to finish before the next chapter', () => {
    const manifest = JSON.parse(
      readFileSync(join(PUBLIC_DIR, 'marketing/for-hosts/narration/manifest.json'), 'utf8')
    ) as { id: string; text: string; seconds: number | null }[];
    for (const [index, chapter] of hostTourChapters.entries()) {
      const entry = manifest.find((item) => item.id === chapter.id);
      expect(entry?.text, chapter.id).toBe(chapter.narration);
      const seconds = entry?.seconds;
      expect(seconds, chapter.id).toBeTypeOf('number');
      const voiceEnd = HOST_TOUR_NARRATION_START_DELAY + Math.ceil((seconds ?? 0) * HOST_TOUR_FPS);
      const nextOverlap = hostTourChapters[index + 1]?.transitionInFrames ?? 0;
      expect(HOST_TOUR_NARRATION_START_DELAY, chapter.id).toBeGreaterThanOrEqual(
        chapter.transitionInFrames
      );
      expect(voiceEnd, chapter.id).toBeLessThanOrEqual(chapter.durationInFrames - nextOverlap);
    }
  });

  it('gives each feature three readable beats with time to land', () => {
    for (const [index, chapter] of hostTourChapters.entries()) {
      if (chapter.bookend) {
        expect(chapter.beats).toBeUndefined();
        continue;
      }

      const beats = chapter.beats ?? [];
      const end = chapter.durationInFrames - (hostTourChapters[index + 1]?.transitionInFrames ?? 0);
      expect(beats, chapter.id).toHaveLength(3);
      expect(beats[0]?.at, chapter.id).toBe(0);
      for (const [beatIndex, beat] of beats.entries()) {
        expect(beat.text.split(' ').length, chapter.id).toBeLessThanOrEqual(9);
        expect(beat.text, chapter.id).not.toMatch(/[–—]/);
        expect((beats[beatIndex + 1]?.at ?? end) - beat.at, chapter.id).toBeGreaterThanOrEqual(28);
        expect(hostTourBeatIndexAtFrame(beats, beat.at), chapter.id).toBe(beatIndex);
        if (beatIndex > 0) {
          expect(hostTourBeatIndexAtFrame(beats, beat.at - 1), chapter.id).toBe(beatIndex - 1);
        }
      }
    }
  });

  it('maps frames back to the right chapter', () => {
    expect(hostTourChapterIndexAtFrame(0)).toBe(0);
    HOST_TOUR_CHAPTER_STARTS.forEach((start, index) => {
      expect(hostTourChapterIndexAtFrame(start)).toBe(index);
    });
    expect(hostTourChapterIndexAtFrame(HOST_TOUR_DURATION_IN_FRAMES - 1)).toBe(
      hostTourChapters.length - 1
    );
  });
});
