import * as Sentry from '@sentry/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { sentReference, subscribeToSentReferences } from './sentReference';
import { startSentryTestClient, type NetworkAnswer } from './sentryTestClient';

let stop = () => undefined as void;
afterEach(() => stop());

/** `answers` is what the network does with each event, in order. */
function client(...answers: NetworkAnswer[]) {
  const started = startSentryTestClient(() => answers.shift() ?? 'sent');
  stop = started.stop;
  const capture = async (error: unknown) => {
    const id = Sentry.captureException(error);
    await new Promise((resolve) => setTimeout(resolve, 0));
    return id;
  };
  return { capture, sentIds: started.sentIds };
}

describe('sentReference', () => {
  it('is the ID of the event that was sent for exactly this error', async () => {
    const { capture, sentIds } = client('sent');
    const onChange = vi.fn();
    const unsubscribe = subscribeToSentReferences(onChange);
    const error = new Error('Render bug');
    expect(sentReference(error)).toBeUndefined();
    await capture(error);
    unsubscribe();
    expect(sentReference(error)).toBe(sentIds[0]);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(sentReference(new Error('Render bug'))).toBeUndefined();
  });

  it('ignores the unsent ID the SDK returns for an error it has already seen', async () => {
    const { capture, sentIds } = client('sent', 'sent');
    const error = new Error('Render bug');
    await capture(error);
    const second = await capture(error);
    expect(sentIds).toHaveLength(1);
    expect(second).not.toBe(sentIds[0]);
    expect(sentReference(error)).toBe(sentIds[0]);
  });

  it('gives none for a twin that Dedupe drops', async () => {
    const { capture, sentIds } = client('sent', 'sent');
    const error = new Error('Importing a module script failed.');
    const twin = Object.assign(new Error(error.message), { stack: error.stack });
    await capture(error);
    await capture(twin);
    expect(sentIds).toHaveLength(1);
    expect(sentReference(twin)).toBeUndefined();
  });

  it.each(['offline', 'rate limited'] as const)(
    'gives none when the event is %s',
    async (answer) => {
      const { capture } = client(answer);
      const error = new Error(`Not delivered: ${answer}`);
      await capture(error);
      expect(sentReference(error)).toBeUndefined();
    }
  );

  it('covers the browser error that a report carries as its cause', async () => {
    const { capture, sentIds } = client('sent');
    const browserError = new TypeError('Importing a module script failed.');
    await capture(Object.assign(new Error('Chunk load still failing'), { cause: browserError }));
    expect(sentReference(browserError)).toBe(sentIds[0]);
  });
});
