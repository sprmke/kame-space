import { afterEach, describe, expect, it, vi } from 'vitest';

import { decideChunkRecovery, isChunkLoadError, reloadForChunkError } from '@/lib/chunkReload';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}

describe('isChunkLoadError', () => {
  it('matches Chromium, Safari, Firefox and HTML-for-chunk messages', () => {
    expect(
      isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /assets/a.js'))
    ).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(
      isChunkLoadError(new TypeError('error loading dynamically imported module: /assets/b.js'))
    ).toBe(true);
    expect(
      isChunkLoadError(
        new TypeError("'text/html' is not a valid JavaScript MIME type for module script")
      )
    ).toBe(true);
    expect(isChunkLoadError('Unable to preload CSS for /assets/c.css')).toBe(true);
  });

  it('matches the strict MIME and mixed-build messages browsers actually throw', () => {
    expect(
      isChunkLoadError(
        new TypeError(
          'Failed to load module script: Expected a JavaScript module script but the server responded with a MIME type of "text/html".'
        )
      )
    ).toBe(true);
    expect(
      isChunkLoadError(new SyntaxError('The requested module does not provide an export named X'))
    ).toBe(true);
    expect(isChunkLoadError(new SyntaxError("Unexpected token '<'"))).toBe(true);
  });

  it('ignores ordinary errors', () => {
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isChunkLoadError(new SyntaxError('Unexpected token } in JSON at position 3'))).toBe(
      false
    );
    // JSON.parse on an HTML response, in Chromium, older Chromium and Safari wording.
    for (const message of [
      `Unexpected token '<', "<!DOCTYPE "... is not valid JSON`,
      'Unexpected token < in JSON at position 0',
      "JSON Parse error: Unrecognized token '<'",
    ]) {
      expect(isChunkLoadError(new SyntaxError(message))).toBe(false);
    }
    expect(isChunkLoadError(null)).toBe(false);
  });
});

describe('decideChunkRecovery', () => {
  it('reloads first, resets the worker on a repeat, then gives up', () => {
    const first = decideChunkRecovery(null, 1_000, 'page-a');
    expect(first.action).toBe('reload');

    const second = decideChunkRecovery(first.state, 5_000, 'page-b');
    expect(second.action).toBe('reset');

    const third = decideChunkRecovery(second.state, 9_000, 'page-c');
    expect(third.action).toBe('give-up');
  });

  it('does not escalate when the same document reports the failure twice', () => {
    const first = decideChunkRecovery(null, 1_000, 'page-a');
    expect(decideChunkRecovery(first.state, 1_050, 'page-a').action).toBe('handled');
  });

  it('starts over once the window has passed', () => {
    const first = decideChunkRecovery(null, 1_000, 'page-a');
    const second = decideChunkRecovery(first.state, 5_000, 'page-b');
    const later = decideChunkRecovery(second.state, 120_000, 'page-c');
    expect(later.action).toBe('reload');
    expect(later.state.attempts).toBe(1);
  });
});

describe('reloadForChunkError', () => {
  it('reloads once per incident, then resets, then refuses', () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    const reset = vi.fn();

    expect(reloadForChunkError({ storage, now: 1_000, pageId: 'a', reload, reset })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reset).not.toHaveBeenCalled();

    // After the reload a new document reports the same failure: the worker is stale.
    expect(reloadForChunkError({ storage, now: 4_000, pageId: 'b', reload, reset })).toBe(true);
    expect(reset).toHaveBeenCalledTimes(1);

    // Second document after a reset still fails: the build is broken.
    expect(reloadForChunkError({ storage, now: 7_000, pageId: 'c', reload, reset })).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('does nothing while offline: a reload cannot fetch the missing chunk', () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    const reset = vi.fn();
    expect(
      reloadForChunkError({ storage, now: 1_000, pageId: 'a', online: false, reload, reset })
    ).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(reset).not.toHaveBeenCalled();
  });

  it('still reloads when storage is unavailable', () => {
    const reload = vi.fn();
    expect(reloadForChunkError({ storage: null, now: 1, reload })).toBe(true);
    const throwing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => undefined,
    };
    expect(reloadForChunkError({ storage: throwing, now: 2, reload })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('resets through the injectable path instead of a bare reload', () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    const reset = vi.fn();
    expect(reloadForChunkError({ storage, now: 5_000, pageId: 'a', reload })).toBe(true);
    expect(reloadForChunkError({ storage, now: 6_000, pageId: 'b', reload, reset })).toBe(true);
    expect(reset).toHaveBeenCalledWith(reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('installChunkErrorRecovery', () => {
  // Vite 7 `__vitePreload` (vite/dist/node/chunks/config.js, `preload`): a rejected lazy import
  // dispatches `vite:preloadError`; when a listener calls preventDefault() the import resolves
  // to undefined instead of rethrowing.
  function vitePreload<T>(baseModule: () => Promise<T>): Promise<T> {
    return baseModule().catch((err: unknown) => {
      const event = Object.assign(new Event('vite:preloadError', { cancelable: true }), {
        payload: err,
      });
      window.dispatchEvent(event);
      if (!event.defaultPrevented) throw err;
    }) as Promise<T>;
  }

  async function setUpGiveUp() {
    vi.resetModules();
    const capture = vi.fn();
    vi.doMock('@/lib/sentry/capture', () => ({ captureError: capture }));
    const storage = memoryStorage();
    // An earlier document already reloaded and a later one already reset the worker.
    storage.setItem(
      'kh-chunk-reload-at',
      JSON.stringify({ pageId: 'earlier-document', attempts: 2, at: Date.now() })
    );
    vi.stubGlobal(
      'window',
      Object.assign(new EventTarget(), { sessionStorage: storage, location: { reload: vi.fn() } })
    );
    const { installChunkErrorRecovery } = await import('@/lib/chunkReload');
    installChunkErrorRecovery();
    const browserError = new TypeError('Importing a module script failed.');
    // Same shape as the route: lazy(() => import(...).then((m) => ({ default: m.PropertyDetailPage })))
    const loadRoute = () =>
      vitePreload(() => Promise.reject<{ PropertyDetailPage: () => null }>(browserError)).then(
        (m) => ({ default: m.PropertyDetailPage })
      );
    return { capture, browserError, loadRoute };
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock('@/lib/sentry/capture');
  });

  it('lets a lazy route that still fails after recovery reject with the browser error', async () => {
    const { browserError, loadRoute } = await setUpGiveUp();
    await expect(loadRoute()).rejects.toBe(browserError);
  });

  it('rejects with the browser error while the reload is still under way', async () => {
    const { browserError, loadRoute } = await setUpGiveUp();
    window.sessionStorage.setItem('kh-chunk-reload-at', 'null');
    await expect(loadRoute()).rejects.toBe(browserError);
    expect(window.location.reload).toHaveBeenCalled();
  });

  it('lets a lazy route continue when only its stylesheet failed to preload', async () => {
    await setUpGiveUp();
    const event = Object.assign(new Event('vite:preloadError', { cancelable: true }), {
      payload: new Error('Unable to preload CSS for /assets/page.css'),
    });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('does not hand one failure the report ID of another', async () => {
    const { capture, browserError, loadRoute } = await setUpGiveUp();
    capture.mockReturnValue('event-1');
    await loadRoute().catch(() => undefined);
    const { chunkFailureReport } = await import('@/lib/chunkReload');
    expect(chunkFailureReport(browserError)).toMatchObject({ reference: 'event-1' });
    expect(chunkFailureReport(new TypeError('Importing a module script failed.'))).toBeNull();
  });

  it('reports the browser error as the cause of the give-up event', async () => {
    const { capture, browserError, loadRoute } = await setUpGiveUp();
    await loadRoute().catch(() => undefined);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture.mock.calls[0]?.[0]).toMatchObject({ cause: browserError });
  });

  it('reports a give-up once per document when the boundary calls recovery again', async () => {
    const { capture, browserError, loadRoute } = await setUpGiveUp();
    await loadRoute().catch(() => undefined);
    const { reloadForChunkError } = await import('@/lib/chunkReload');
    expect(reloadForChunkError({ cause: browserError })).toBe(false);
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it('keeps rejecting later failed imports once recovery is exhausted', async () => {
    const { browserError, loadRoute } = await setUpGiveUp();
    await expect(loadRoute()).rejects.toBe(browserError);
    await expect(loadRoute()).rejects.toBe(browserError);
  });

  it('stays exhausted for the lifetime of the document', async () => {
    const { browserError, loadRoute } = await setUpGiveUp();
    await loadRoute().catch(() => undefined);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
    await expect(loadRoute()).rejects.toBe(browserError);
    vi.restoreAllMocks();
  });

  it('hands the give-up report ID to the crash screen', async () => {
    const { capture, browserError, loadRoute } = await setUpGiveUp();
    capture.mockReturnValue('event-1');
    await loadRoute().catch(() => undefined);
    const { chunkFailureReport } = await import('@/lib/chunkReload');
    expect(chunkFailureReport(browserError)).toMatchObject({ reference: 'event-1' });
  });

  it('warns once when the preload listener and the boundary both see an offline failure', async () => {
    const { capture, browserError, loadRoute } = await setUpGiveUp();
    vi.stubGlobal('navigator', { onLine: false });
    await loadRoute().catch(() => undefined);
    const { reloadForChunkError } = await import('@/lib/chunkReload');
    expect(reloadForChunkError({ cause: browserError })).toBe(false);
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it('gives the script failure its own report when its stylesheet failed first', async () => {
    const { capture, browserError, loadRoute } = await setUpGiveUp();
    capture.mockReturnValueOnce('css-event').mockReturnValueOnce('script-event');
    const cssError = new Error('Unable to preload CSS for /assets/page.css');
    window.dispatchEvent(
      Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload: cssError })
    );
    await loadRoute().catch(() => undefined);
    const { chunkFailureReport } = await import('@/lib/chunkReload');
    expect(chunkFailureReport(cssError)).toMatchObject({ reference: 'css-event' });
    expect(chunkFailureReport(browserError)).toMatchObject({ reference: 'script-event' });
    expect(capture).toHaveBeenCalledTimes(2);
  });

  it('shows only references Sentry kept when CSS and script both fail offline', async () => {
    const { browserError } = await setUpGiveUp();
    vi.doUnmock('@/lib/sentry/capture');
    vi.stubEnv('VITE_SENTRY_DSN', 'https://key@o0.ingest.sentry.io/1');
    vi.resetModules();
    const Sentry = await import('@sentry/react');
    const kept: Array<string | undefined> = [];
    const client = new Sentry.BrowserClient({
      dsn: 'https://key@o0.ingest.sentry.io/1',
      stackParser: Sentry.defaultStackParser,
      transport: () => ({ send: async () => ({}), flush: async () => true }),
      integrations: [Sentry.linkedErrorsIntegration(), Sentry.dedupeIntegration()],
      beforeSend: (event) => {
        kept.push(event.event_id);
        return event;
      },
    });
    Sentry.setCurrentClient(client);
    client.init();
    vi.stubGlobal('window', Object.assign(new EventTarget(), { sessionStorage: memoryStorage() }));
    vi.stubGlobal('navigator', { onLine: false });
    const { chunkFailureReport, installChunkErrorRecovery } = await import('@/lib/chunkReload');
    installChunkErrorRecovery();
    const cssError = new Error('Unable to preload CSS for /assets/page.css');
    for (const error of [cssError, browserError]) {
      await vitePreload(() => Promise.reject(error)).catch(() => undefined);
    }
    await client.flush(1000);
    vi.unstubAllEnvs();

    expect(kept).toHaveLength(2);
    expect(kept).toEqual([
      chunkFailureReport(cssError)?.reference,
      chunkFailureReport(browserError)?.reference,
    ]);
  });

  it('leaves an error thrown while a module starts to the normal reporting', async () => {
    const { capture } = await setUpGiveUp();
    window.sessionStorage.setItem('kh-chunk-reload-at', 'null');
    const { withChunkRecovery } = await import('@/lib/chunkReload');
    const bug = new TypeError("Cannot read properties of undefined (reading 'theme')");
    await expect(vitePreload(() => Promise.reject(bug))).rejects.toBe(bug);
    const rootCapture = vi.fn();
    withChunkRecovery({ onCaughtError: rootCapture }).onCaughtError?.(bug, {});

    expect(window.location.reload).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
    expect(rootCapture).toHaveBeenCalledWith(bug, {});
  });

  it('never matches a report that has no cause to another error', async () => {
    await setUpGiveUp();
    const { chunkFailureReport, reloadForChunkError } = await import('@/lib/chunkReload');
    expect(reloadForChunkError()).toBe(false);
    expect(chunkFailureReport(new TypeError('Importing a module script failed.'))).toBeNull();
  });

  it('reports the same offline failure once, however long the page stays open', async () => {
    const { capture, loadRoute } = await setUpGiveUp();
    vi.stubGlobal('navigator', { onLine: false });
    await loadRoute().catch(() => undefined);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
    await loadRoute().catch(() => undefined);
    vi.restoreAllMocks();
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it('shares the first report between failures Sentry cannot tell apart', async () => {
    const { capture, browserError, loadRoute } = await setUpGiveUp();
    capture.mockReturnValueOnce('event-1').mockReturnValueOnce('dropped-by-dedupe');
    await loadRoute().catch(() => undefined);
    const { chunkFailureReport, reloadForChunkError } = await import('@/lib/chunkReload');
    const twin = Object.assign(new TypeError(browserError.message), { stack: browserError.stack });
    expect(reloadForChunkError({ cause: twin })).toBe(false);
    expect(chunkFailureReport(twin)).toMatchObject({ reference: 'event-1' });
  });

  it('files a separate report for the same message from another chunk', async () => {
    const { capture, browserError, loadRoute } = await setUpGiveUp();
    capture.mockReturnValueOnce('event-1').mockReturnValueOnce('event-2');
    await loadRoute().catch(() => undefined);
    const { chunkFailureReport, reloadForChunkError } = await import('@/lib/chunkReload');
    const otherChunk = Object.assign(new TypeError(browserError.message), {
      stack: 'openInbox@https://app.test/assets/inbox.js:1:2',
    });
    expect(reloadForChunkError({ cause: otherChunk })).toBe(false);
    expect(chunkFailureReport(otherChunk)).toMatchObject({ reference: 'event-2' });
  });

  it.each([
    ['given up', undefined],
    ['reloading', 'null'],
  ])('keeps the React root handler out while recovery has %s', async (_name, state) => {
    const { browserError, loadRoute } = await setUpGiveUp();
    if (state) window.sessionStorage.setItem('kh-chunk-reload-at', state);
    const { withChunkRecovery } = await import('@/lib/chunkReload');
    const capture = vi.fn();
    const handlers = withChunkRecovery({ onCaughtError: capture, onUncaughtError: capture });
    await loadRoute().catch(() => undefined);
    handlers.onCaughtError?.(browserError, {});
    handlers.onUncaughtError?.(browserError, {});
    expect(capture).not.toHaveBeenCalled();
  });

  it('owns a chunk error that reaches the React root handler with no Vite event', async () => {
    const { capture } = await setUpGiveUp();
    capture.mockReturnValue('event-1');
    const { chunkFailureReport, reloadForChunkError, withChunkRecovery } =
      await import('@/lib/chunkReload');
    const rootCapture = vi.fn();
    const error = new SyntaxError("Unexpected token '<'");
    // React calls the root handler first, then the boundary.
    withChunkRecovery({ onCaughtError: rootCapture }).onCaughtError?.(error, {});
    expect(reloadForChunkError({ cause: error })).toBe(false);
    expect(rootCapture).not.toHaveBeenCalled();
    expect(capture).toHaveBeenCalledTimes(1);
    expect(chunkFailureReport(error)).toMatchObject({ reference: 'event-1' });
  });

  it('leaves every other error to the React root handler', async () => {
    const { capture } = await setUpGiveUp();
    const { withChunkRecovery } = await import('@/lib/chunkReload');
    const rootCapture = vi.fn();
    const badJson = new SyntaxError(`Unexpected token '<', "<!DOCTYPE "... is not valid JSON`);
    withChunkRecovery({ onCaughtError: rootCapture }).onCaughtError?.(badJson, {});
    expect(rootCapture).toHaveBeenCalledWith(badJson, {});
    expect(capture).not.toHaveBeenCalled();
    expect(withChunkRecovery({})).toEqual({});
  });

  it('keeps a failed background import from the global rejection handler', async () => {
    const { capture, browserError, loadRoute } = await setUpGiveUp();
    // Stands in for Sentry's `onunhandledrejection`, which is set after ours.
    const sentry = vi.fn();
    window.addEventListener('unhandledrejection', (event) => sentry(event.reason));
    const reject = (reason: unknown) =>
      window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }));

    // `void import('...').then(...)`: nothing catches the rejection.
    await loadRoute().catch(reject);
    const other = new Error('A real fault');
    reject(other);
    expect(sentry.mock.calls).toEqual([[other]]);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture.mock.calls[0]?.[0]).toMatchObject({ cause: browserError });
  });

  it('shows the boundary the reference of the error it caught', async () => {
    const { capture } = await setUpGiveUp();
    capture.mockReturnValue('event-1');
    const captureRenderError = vi.fn();
    vi.doMock('@/lib/sentry/capture', () => ({ captureError: capture, captureRenderError }));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { AppErrorBoundary } = await import('@/components/error/AppErrorBoundary');
    const boundary = new AppErrorBoundary({ children: null });
    const setState = vi.spyOn(boundary, 'setState').mockImplementation(() => undefined);
    const error = new TypeError('Importing a module script failed.');
    boundary.componentDidCatch(error, { componentStack: '' });
    vi.restoreAllMocks();
    expect(capture.mock.calls[0]?.[0]).toMatchObject({ cause: error });
    expect(setState).toHaveBeenCalledWith({ reference: 'event-1' });
    expect(captureRenderError).not.toHaveBeenCalled();
  });
});

describe('chunk-load reporting', () => {
  it('stays quiet through reload and reset, and reports only when recovery failed', async () => {
    vi.resetModules();
    const capture = vi.fn();
    vi.doMock('@/lib/sentry/capture', () => ({ captureError: capture }));

    const { reloadForChunkError: reload } = await import('@/lib/chunkReload');
    const storage = memoryStorage();
    const fn = vi.fn();

    // First failure: the normal stale-tab-after-deploy case. Reloading is the fix.
    expect(reload({ storage, now: 5_000, pageId: 'a', reload: fn })).toBe(true);
    expect(capture).not.toHaveBeenCalled();

    // Second failure: reset the stale worker. Still recovery, not an incident.
    expect(reload({ storage, now: 6_000, pageId: 'b', reload: fn })).toBe(true);
    expect(capture).not.toHaveBeenCalled();

    // Recovery failed twice: the new build itself cannot load.
    expect(reload({ storage, now: 7_000, pageId: 'c', reload: fn })).toBe(false);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture.mock.calls[0]?.[1]).toMatchObject({
      level: 'error',
      fingerprint: ['chunk_load', 'repeat_failure'],
    });

    vi.doUnmock('@/lib/sentry/capture');
  });
});
