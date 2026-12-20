import { Suspense } from 'react';

import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ReceptionistAvatar } from './ReceptionistAvatar';

const pending = new Promise<never>(() => {});

function SuspendWhen({ suspend }: { suspend: boolean }) {
  if (suspend) throw pending;
  return null;
}

function Booth({ suspend }: { suspend: boolean }) {
  return (
    <Suspense fallback={<p>Loading</p>}>
      <ReceptionistAvatar state="speaking" />
      <SuspendWhen suspend={suspend} />
    </Suspense>
  );
}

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

  it('keeps animating while a Suspense boundary hides it and after it shows again', () => {
    const { rerender } = render(<Booth suspend={false} />);
    runFrame(100);

    rerender(<Booth suspend />);
    runFrame(200);
    runFrame(300);
    expect(frames).toHaveLength(1);

    rerender(<Booth suspend={false} />);
    runFrame(400);
    expect(frames).toHaveLength(1);
  });

  it('cancels the pending frame on unmount', () => {
    const { unmount } = render(<ReceptionistAvatar state="idle" />);
    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalledWith(nextId);
  });
});
