import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ReceptionistAvatar } from '@/features/guest/chat/components/voice/ReceptionistAvatar';

// The real rig loads three.js; this test only cares about the WebGL probe around it.
vi.mock('../../../../../../../marketing/social/src/mascot/Kame', () => ({
  Kame: () => <canvas data-testid="kame-rig" />,
}));

/**
 * The avatar re-renders about 30 times a second while the booth is open. Each WebGL probe
 * holds a live context until it is collected, and Chromium drops the oldest context past
 * its cap (16), which is the real rig's. Probing on every render stalled the page (#709).
 */
describe('ReceptionistAvatar WebGL probe', () => {
  it('probes WebGL once per mount and releases the probe context', () => {
    const loseContext = vi.fn();
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () =>
        ({
          getExtension: (name: string) => (name === 'WEBGL_lose_context' ? { loseContext } : null),
        }) as unknown as RenderingContext
    );

    const { rerender } = render(<ReceptionistAvatar state="connecting" />);
    rerender(<ReceptionistAvatar state="listening" />);
    rerender(<ReceptionistAvatar state="speaking" />);
    rerender(<ReceptionistAvatar state="listening" />);

    const webglProbes = getContext.mock.calls.filter(([kind]) => String(kind).startsWith('webgl'));
    expect(webglProbes).toHaveLength(1);
    expect(loseContext).toHaveBeenCalledTimes(1);
  });

  it('asks for a hardware context, so software GL gets the flat avatar', () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    render(<ReceptionistAvatar state="listening" />);

    const webglProbes = getContext.mock.calls.filter(([kind]) => String(kind).startsWith('webgl'));
    expect(webglProbes.length).toBeGreaterThan(0);
    for (const [, options] of webglProbes) {
      expect(options).toMatchObject({ failIfMajorPerformanceCaveat: true });
    }
  });

  it.each([
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)',
    'llvmpipe (LLVM 15.0.7, 256 bits)',
    'Microsoft Basic Render Driver',
  ])('shows the flat avatar on a software renderer: %s', (renderer) => {
    const UNMASKED_RENDERER_WEBGL = 0x9246;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () =>
        ({
          getExtension: (name: string) =>
            name === 'WEBGL_debug_renderer_info'
              ? { UNMASKED_RENDERER_WEBGL }
              : name === 'WEBGL_lose_context'
                ? { loseContext: () => undefined }
                : null,
          getParameter: (param: number) => (param === UNMASKED_RENDERER_WEBGL ? renderer : null),
        }) as unknown as RenderingContext
    );

    const { container } = render(<ReceptionistAvatar state="listening" />);

    expect(container.querySelector('img')).not.toBeNull();
    expect(container.querySelector('[data-testid="kame-rig"]')).toBeNull();
  });

  it('renders the 3D rig on a hardware renderer', async () => {
    const UNMASKED_RENDERER_WEBGL = 0x9246;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () =>
        ({
          getExtension: (name: string) =>
            name === 'WEBGL_debug_renderer_info'
              ? { UNMASKED_RENDERER_WEBGL }
              : name === 'WEBGL_lose_context'
                ? { loseContext: () => undefined }
                : null,
          getParameter: () => 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)',
        }) as unknown as RenderingContext
    );

    const { findByTestId } = render(<ReceptionistAvatar state="listening" />);

    expect(await findByTestId('kame-rig')).not.toBeNull();
  });

  it('shows the flat avatar when WebGL is missing', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    const { container } = render(<ReceptionistAvatar state="listening" />);

    expect(container.querySelector('img')).not.toBeNull();
    expect(container.querySelector('[data-testid="kame-rig"]')).toBeNull();
  });
});
