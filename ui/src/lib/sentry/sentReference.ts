import { useSyncExternalStore } from 'react';

import type { getClient } from '@sentry/react';

/** `captureException` returns an ID even for an event it drops, so only accepted events count. */
const references = new WeakMap<object, string>();
const listeners = new Set<() => void>();

export function trackSentErrors(client: NonNullable<ReturnType<typeof getClient>>): void {
  const inFlight = new Map<string | undefined, Error>();
  client.on('beforeSendEvent', (event, hint) => {
    const error = hint?.originalException;
    if (error instanceof Error) inFlight.set(event.event_id, error);
  });
  client.on('afterSendEvent', (event, response) => {
    const error = inFlight.get(event.event_id);
    inFlight.delete(event.event_id);
    const accepted = response?.statusCode !== undefined && response.statusCode < 300;
    if (!error || !event.event_id || !accepted) return;
    references.set(error, event.event_id);
    const { cause } = error as { cause?: unknown };
    if (cause instanceof Error) references.set(cause, event.event_id);
    listeners.forEach((listener) => listener());
  });
}

export function sentReference(error: Error): string | undefined {
  return references.get(error);
}

export function subscribeToSentReferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSentReference(error: Error): string | undefined {
  return useSyncExternalStore(subscribeToSentReferences, () => sentReference(error));
}
