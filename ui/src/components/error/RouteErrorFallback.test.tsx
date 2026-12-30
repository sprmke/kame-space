import { createMemoryRouter, RouterProvider } from 'react-router-dom';

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RouteErrorFallback } from '@/components/error/RouteErrorFallback';

const captureError = vi.hoisted(() => vi.fn());
const captureRenderError = vi.hoisted(() => vi.fn());
vi.mock('@/lib/sentry/capture', () => ({ captureError, captureRenderError }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('RouteErrorFallback', () => {
  it('shows the one report filed for the chunk error the route threw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    captureError.mockReturnValue('chunk-event-id');
    // An earlier document already reloaded and a later one already reset the worker.
    window.sessionStorage.setItem(
      'kh-chunk-reload-at',
      JSON.stringify({ pageId: 'earlier-document', attempts: 2, at: Date.now() })
    );
    const error = new TypeError('Importing a module script failed.');
    const Broken = () => {
      throw error;
    };
    const router = createMemoryRouter([
      { path: '/', element: <Broken />, errorElement: <RouteErrorFallback /> },
    ]);
    render(<RouterProvider router={router} />);

    expect(await screen.findByText(/chunk-event-id/)).toBeTruthy();
    expect(captureError).toHaveBeenCalledTimes(1);
    expect(captureError.mock.calls[0]?.[0]).toMatchObject({ cause: error });
    expect(captureRenderError).not.toHaveBeenCalled();
  });

  it('drops the reference when the next error has no report', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    captureRenderError.mockReturnValue('render-event-id');
    const Broken = () => {
      throw new Error('Render bug');
    };
    const router = createMemoryRouter([
      {
        path: '/',
        errorElement: <RouteErrorFallback />,
        children: [{ index: true, element: <Broken /> }],
      },
    ]);
    render(<RouterProvider router={router} />);
    expect(await screen.findByText(/render-event-id/)).toBeTruthy();

    await act(() => router.navigate('/missing'));
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.queryByText(/render-event-id/)).toBeNull();
  });
});
