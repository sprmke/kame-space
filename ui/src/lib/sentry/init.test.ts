import * as Sentry from '@sentry/react';
import type { Breadcrumb, ErrorEvent } from '@sentry/react';
import { describe, expect, it, vi } from 'vitest';

import {
  installNoiseRejectionFilter,
  isNoiseRejection,
  isSentryInitialised,
  isSentrySdkEnabled,
  resolveTracePropagationTargets,
  resolveTracesSampleRate,
  scrubBreadcrumb,
  scrubEvent,
} from '@/lib/sentry/init';

describe('resolveTracesSampleRate', () => {
  it('uses an explicit rate when it is a real 0..1 number', () => {
    expect(resolveTracesSampleRate('0.5', 'production')).toBe(0.5);
    expect(resolveTracesSampleRate('0', 'production')).toBe(0);
    expect(resolveTracesSampleRate(' 1 ', 'production')).toBe(1);
  });

  it('ignores a malformed or out-of-range rate', () => {
    for (const raw of ['abc', '-1', '2', '']) {
      expect(resolveTracesSampleRate(raw, 'production')).toBe(0.05);
    }
  });

  it('samples 5% in production, 20% in preview and nothing locally', () => {
    expect(resolveTracesSampleRate(undefined, 'production')).toBe(0.05);
    expect(resolveTracesSampleRate(undefined, 'preview')).toBe(0.2);
    expect(resolveTracesSampleRate(undefined, 'local')).toBe(0);
  });
});

describe('resolveTracePropagationTargets', () => {
  it('narrows to our own edge functions origin', () => {
    expect(resolveTracePropagationTargets('https://abc.supabase.co/functions/v1')).toEqual([
      'https://abc.supabase.co/functions/v1',
    ]);
  });

  it('never propagates to a blank or invalid URL', () => {
    expect(resolveTracePropagationTargets('')).toEqual([]);
    expect(resolveTracePropagationTargets('   ')).toEqual([]);
    expect(resolveTracePropagationTargets('not a url')).toEqual([]);
  });
});

describe('scrubBreadcrumb', () => {
  it('strips capability tokens from url, from and to', () => {
    const scrubbed = scrubBreadcrumb({
      category: 'navigation',
      data: {
        from: 'https://app.test/a?token=secret',
        to: 'https://app.test/b?t=abc&utm_source=fb',
        url: 'https://app.test/c?code=123',
      },
    } as Breadcrumb);

    expect(scrubbed?.data).toEqual({
      from: 'https://app.test/a',
      to: 'https://app.test/b?utm_source=fb',
      url: 'https://app.test/c',
    });
  });

  it('leaves a breadcrumb without data alone', () => {
    const crumb: Breadcrumb = { category: 'console', message: 'hello' };
    expect(scrubBreadcrumb(crumb)).toBe(crumb);
  });
});

describe('scrubEvent', () => {
  it('scrubs request URLs, tenant-safe tags and extra fields', () => {
    const event = {
      request: { url: 'https://app.test/x?token=secret&utm_source=fb' },
      tags: { url: 'https://app.test/y?t=1', surface: 'host_dashboard' },
      extra: { email: 'guest@example.test', note: 'kept', nested: { phone: '0917' } },
      breadcrumbs: [{ data: { url: 'https://app.test/z?code=1' } }, { data: { step: 'ok' } }],
    } as unknown as ErrorEvent;

    const scrubbed = scrubEvent(event);

    expect(scrubbed.request?.url).toBe('https://app.test/x?utm_source=fb');
    expect(scrubbed.tags).toEqual({ url: 'https://app.test/y', surface: 'host_dashboard' });
    expect(scrubbed.extra).toEqual({ note: 'kept', nested: {} });
    expect(scrubbed.breadcrumbs?.[0]?.data).toEqual({ url: 'https://app.test/z' });
    expect(scrubbed.breadcrumbs?.[1]?.data).toEqual({ step: 'ok' });
  });

  it('copes with an event that carries no request, tags, extra or breadcrumbs', () => {
    const event = { message: 'boom' } as ErrorEvent;

    expect(() => scrubEvent(event)).not.toThrow();
    expect(scrubEvent(event)).toBe(event);
  });
});

const DELETED = 'Database deleted by request of the user';
const EXTENSION = 'Object Not Found Matching Id:3, MethodName:update, ParamCount:4';

/** Shaped like the browser's own rejection: a named error with no stack unless one is given. */
function browserError(message: string, stack = '') {
  return Object.assign(new Error(message), { name: 'UnknownError', stack });
}

describe('isNoiseRejection', () => {
  it('matches browser storage deletion and extension rejections with no app frames', () => {
    expect(isNoiseRejection(browserError(DELETED))).toBe(true);
    expect(isNoiseRejection(browserError(`${DELETED}.`))).toBe(true);
    expect(isNoiseRejection(browserError(DELETED, 'transaction@[native code]'))).toBe(true);
    expect(isNoiseRejection(EXTENSION)).toBe(true);
  });

  it('keeps the same message when app code is in the stack', () => {
    const chromium = `UnknownError: ${DELETED}\n    at saveDraft (https://app.test/assets/draft.js:1:2)`;
    const safari = 'saveDraft@https://app.test/assets/draft.js:1:2';

    expect(isNoiseRejection(browserError(DELETED, chromium))).toBe(false);
    expect(isNoiseRejection(browserError(DELETED, safari))).toBe(false);
  });

  it('does not count extension files as app code', () => {
    const chromium = `UnknownError: ${DELETED}\n    at wipe (chrome-extension://abcdef/content.js:1:2)`;
    for (const stack of [
      chromium,
      'wipe@moz-extension://abcdef/content.js:1:2',
      'wipe@safari-web-extension://ABC-DEF/content.js:1:2',
      'wipe@webkit-masked-url://hidden/:1:2',
    ]) {
      expect(isNoiseRejection(browserError(DELETED, stack))).toBe(true);
    }
    const mixed = `${chromium}\n    at saveDraft (https://app.test/assets/draft.js:1:2)`;
    expect(isNoiseRejection(browserError(DELETED, mixed))).toBe(false);
  });

  it('keeps an app frame that the Sentry stack parser would strip', () => {
    const stack = `UnknownError: ${DELETED}\n    at captureException (https://app.test/assets/draft.js:1:2)`;

    expect(isNoiseRejection(browserError(DELETED, stack))).toBe(false);
  });

  it('keeps an app error that only mentions the noise in its cause', () => {
    const wrapped = Object.assign(new Error('Could not restore the draft'), {
      cause: browserError(DELETED),
    });

    expect(isNoiseRejection(wrapped)).toBe(false);
  });

  it('keeps longer messages, another parameter count and every other fault', () => {
    for (const reason of [
      `Saving the draft failed: ${EXTENSION}`,
      `${EXTENSION}0`,
      browserError(`${DELETED} while saving`),
      new TypeError('Cannot read properties of undefined'),
      undefined,
      null,
    ]) {
      expect(isNoiseRejection(reason)).toBe(false);
    }
  });
});

describe('noise rejections and the Sentry SDK', () => {
  it('never reach the SDK, so the app can still report the same error object', async () => {
    const sent: string[] = [];
    // The browser calls listeners in the order they were added; Sentry's `onunhandledrejection`
    // property is set during init, after ours.
    const page = new EventTarget();
    vi.stubGlobal('window', page);
    vi.stubGlobal('onunhandledrejection', null);
    installNoiseRejectionFilter();

    const client = new Sentry.BrowserClient({
      dsn: 'https://key@o0.ingest.sentry.io/1',
      stackParser: Sentry.defaultStackParser,
      transport: () => ({
        send: async (envelope) => {
          sent.push(JSON.stringify(envelope));
          return {};
        },
        flush: async () => true,
      }),
      integrations: [Sentry.globalHandlersIntegration(), Sentry.dedupeIntegration()],
    });
    Sentry.setCurrentClient(client);
    client.init();
    page.addEventListener('unhandledrejection', (event) =>
      (globalThis as unknown as { onunhandledrejection: (e: Event) => void }).onunhandledrejection(
        event
      )
    );
    const reject = (reason: unknown) =>
      page.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }));

    const noise = browserError(DELETED);
    reject(noise);
    reject(EXTENSION);
    await client.flush(1000);
    expect(sent).toHaveLength(0);

    Sentry.captureException(noise);
    reject(new TypeError('A real fault'));
    await client.flush(1000);
    vi.unstubAllGlobals();

    expect(sent).toHaveLength(2);
    expect(sent[0]).toContain(DELETED);
    expect(sent[1]).toContain('A real fault');
  });

  it('are filtered from before the SDK starts', async () => {
    const page = Object.assign(new EventTarget(), { location: new URL('https://app.test/') });
    const listen = vi.spyOn(page, 'addEventListener');
    const init = vi.fn();
    vi.resetModules();
    vi.stubEnv('VITE_SENTRY_DSN', 'https://key@o0.ingest.sentry.io/1');
    vi.stubGlobal('window', page);
    vi.doMock('@sentry/react', async (original) => ({
      ...(await original<typeof Sentry>()),
      init,
    }));
    const { initSentry } = await import('./init');
    initSentry();
    vi.doUnmock('@sentry/react');
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();

    expect(init).toHaveBeenCalledTimes(1);
    const filter = listen.mock.calls.findIndex(([type]) => type === 'unhandledrejection');
    expect(filter).toBeGreaterThanOrEqual(0);
    expect(listen.mock.invocationCallOrder[filter]).toBeLessThan(
      init.mock.invocationCallOrder[0] ?? 0
    );
  });
});

describe('Sentry enablement', () => {
  it('reports disabled without a DSN, and has not initialised', () => {
    // vitest.setup.ts leaves VITE_SENTRY_DSN unset.
    expect(isSentrySdkEnabled).toBe(false);
    expect(isSentryInitialised()).toBe(false);
  });
});
