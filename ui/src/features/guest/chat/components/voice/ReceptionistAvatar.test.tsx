import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ReceptionistAvatar } from './ReceptionistAvatar';

describe('ReceptionistAvatar animation loop', () => {
  let frames: FrameRequestCallback[];
  let nextId: number;

  beforeEach(() => {
    frames = [];
    nextId = 0;
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        frames.push(callback);
        nextId += 1;
        return nextId;
      })
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function runFrame(now: number) {
    const callback = frames.shift();
    expect(callback).toBeDefined();
    act(() => callback!(now));
  }

  it('keeps scheduling frames while mounted, including frames it skips', () => {
    const { container } = render(<ReceptionistAvatar state="speaking" />);
    const host = container.firstElementChild as HTMLElement;
    host.style.setProperty('--voice-out', '0.8');

    for (const now of [100, 110, 200, 300, 400]) {
      runFrame(now);
      expect(frames).toHaveLength(1);
    }
  });

  it('cancels the pending frame on unmount', () => {
    const { unmount } = render(<ReceptionistAvatar state="idle" />);
    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalledWith(nextId);
  });
});
