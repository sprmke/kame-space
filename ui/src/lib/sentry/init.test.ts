import * as Sentry from '@sentry/react';
import type { Breadcrumb, ErrorEvent } from '@sentry/react';
import { describe, expect, it } from 'vitest';

import {
  filterEvent,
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

describe('filterEvent', () => {
  const EXTENSION = 'Object Not Found Matching Id:3, MethodName:update, ParamCount:4';

  /** Runs the real SDK with its global handler and returns what it would send. */
  async function sentFor(run: (reject: (reason: unknown) => void) => void) {
    const sent: Array<string | undefined> = [];
    const client = new Sentry.BrowserClient({
      dsn: 'https://key@o0.ingest.sentry.io/1',
      stackParser: Sentry.defaultStackParser,
      transport: () => ({ send: async () => ({}), flush: async () => true }),
      integrations: [Sentry.globalHandlersIntegration(), Sentry.dedupeIntegration()],
      beforeSend: (event, hint) => {
        const kept = filterEvent(event, hint);
        if (kept) sent.push(kept.exception?.values?.[0]?.value ?? kept.message);
        return kept;
      },
    });
    Sentry.setCurrentClient(client);
    client.init();
    run((reason) =>
      (
        globalThis as unknown as { onunhandledrejection: (event: unknown) => void }
      ).onunhandledrejection({ reason })
    );
    await client.flush(1000);
    return sent;
  }

  it('drops the unhandled rejection a browser extension raises', async () => {
    expect(await sentFor((reject) => reject(EXTENSION))).toEqual([]);
  });

  it('keeps everything that only looks like it', async () => {
    const sent = await sentFor((reject) => {
      reject(`${EXTENSION}0`);
      reject(`Saving the draft failed: ${EXTENSION}`);
      reject(new Error(EXTENSION));
      Sentry.captureException(EXTENSION);
    });
    expect(sent).toHaveLength(4);
  });

  it('keeps an error the app captures with the whole rejection text', async () => {
    const text = `Non-Error promise rejection captured with value: ${EXTENSION}`;
    const sent = await sentFor((reject) => {
      reject(EXTENSION);
      Sentry.captureException(new Error(text));
    });
    expect(sent).toEqual([text]);
  });

  it('keeps deleted storage, which can be a guest draft that was not saved', async () => {
    const deleted = Object.assign(new Error('Database deleted by request of the user'), {
      name: 'UnknownError',
      stack: '',
    });
    expect(await sentFor((reject) => reject(deleted))).toHaveLength(1);
  });
});

describe('Sentry enablement', () => {
  it('reports disabled without a DSN, and has not initialised', () => {
    // vitest.setup.ts leaves VITE_SENTRY_DSN unset.
    expect(isSentrySdkEnabled).toBe(false);
    expect(isSentryInitialised()).toBe(false);
  });
});
