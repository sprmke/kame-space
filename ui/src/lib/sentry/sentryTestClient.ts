import * as Sentry from '@sentry/react';

import { trackSentErrors } from './sentReference';

export type NetworkAnswer = 'sent' | 'rate limited' | 'offline';

/**
 * Tests only: makes the real SDK client the current one, with a fake network. `nextAnswer` says
 * what happens to each event; `sentIds` collects the ones that got through.
 */
export function startSentryTestClient(nextAnswer: () => NetworkAnswer) {
  const sentIds: string[] = [];
  const client = new Sentry.BrowserClient({
    dsn: 'https://key@o0.ingest.sentry.io/1',
    stackParser: Sentry.defaultStackParser,
    integrations: [Sentry.dedupeIntegration()],
    transport: () => ({
      send: async ([headers]) => {
        const answer = nextAnswer();
        if (answer === 'offline') throw new TypeError('Failed to fetch');
        if (answer === 'rate limited') return { statusCode: 429 };
        sentIds.push(String((headers as { event_id?: string }).event_id));
        return { statusCode: 200 };
      },
      flush: async () => true,
    }),
  });
  trackSentErrors(client);
  Sentry.setCurrentClient(client);
  client.init();
  return { sentIds, stop: () => Sentry.getCurrentScope().setClient(undefined) };
}
