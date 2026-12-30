import { createMemoryRouter, RouterProvider } from 'react-router-dom';

import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let online = true;
let sentry: { sentIds: string[]; stop: () => void };
let failure: Error;

/** Renders a route that throws `failure`, with the app's own root handlers and the real SDK. */
async function renderBrokenRoute() {
  const { RouteErrorFallback } = await import('@/components/error/RouteErrorFallback');
  const { withChunkRecovery } = await import('@/lib/chunkReload');
  const { reactRootErrorHandlers } = await import('@/lib/sentry/capture');
  const { startSentryTestClient } = await import('@/lib/sentry/sentryTestClient');
  sentry = startSentryTestClient(() => (online ? 'sent' : 'offline'));

  const Broken = () => {
    throw failure;
  };
  const router = createMemoryRouter([
    {
      path: '/',
      errorElement: <RouteErrorFallback />,
      children: [{ index: true, element: <Broken /> }],
    },
  ]);
  render(<RouterProvider router={router} />, {
    onCaughtError: withChunkRecovery(reactRootErrorHandlers()).onCaughtError,
  });
  return router;
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_SENTRY_DSN', 'https://key@o0.ingest.sentry.io/1');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  online = true;
  // An earlier document already reloaded and a later one already reset the worker.
  window.sessionStorage.setItem(
    'kh-chunk-reload-at',
    JSON.stringify({ pageId: 'earlier-document', attempts: 2, at: Date.now() })
  );
});

afterEach(() => {
  cleanup();
  sentry.stop();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('RouteErrorFallback', () => {
  it.each([
    ['a chunk that will not load', new TypeError('Importing a module script failed.')],
    ['a render bug', new Error('Render bug')],
  ])('shows the ID of the one event that was sent for %s', async (_name, error) => {
    failure = error;
    await renderBrokenRoute();
    const shown = await screen.findByText(/^Ref: /);
    expect(sentry.sentIds).toHaveLength(1);
    expect(shown.textContent).toBe(`Ref: ${sentry.sentIds[0]}`);
  });

  it('shows no reference when the report never left the device', async () => {
    failure = new TypeError('Importing a module script failed.');
    online = false;
    await renderBrokenRoute();
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.queryByText(/^Ref: /)).toBeNull();
  });

  it('never shows the old reference with the next route error', async () => {
    failure = new Error('First bug');
    const router = await renderBrokenRoute();
    await screen.findByText(/^Ref: /);
    const old = sentry.sentIds[0];

    const seen: string[] = [];
    const observer = new MutationObserver(() => seen.push(document.body.textContent ?? ''));
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    await act(() => router.navigate('/missing'));
    observer.disconnect();
    await waitFor(() => expect(screen.queryByText(/^Ref: /)).toBeNull());
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.join()).not.toContain(old);
  });
});
