import { captureError } from './capture';

/**
 * Page-side half of the service worker error relay.
 *
 * The worker cannot load the SDK, so it posts errors to open clients and this bridge
 * captures them with the page's already-initialised Sentry. Tagged `runtime:
 * service_worker` so a broken notification handler is never confused with a render crash.
 *
 * No-op when the browser has no service worker or nothing is registered.
 */

const SW_ERROR_MESSAGE_TYPE = 'gfm:sw-error';

/**
 * Browser storage and connectivity outcomes are not code faults. Safari reports "unable to open
 * database file on disk" when its storage is evicted or exhausted; a worker fetch failure
 * ("A network error occurred.", "Failed to fetch", bare "Load failed") is an offline/transport
 * outcome. Reporting one per device buries the faults we can act on.
 */
const NON_FAULT_PATTERNS = [
  /unable to open database file/i,
  /quotaexceeded/i,
  /database (?:connection is closing|is closed)/i,
  /database deleted by request of the user/i,
  // Whole messages only: a failed module load starts with the same words and must be reported.
  /^(a )?network error occurred\.?$/i,
  /^(typeerror: )?failed to fetch$/i,
  /^(typeerror: )?load failed$/i,
  /^(typeerror: )?networkerror when attempting to fetch resource\.?$/i,
];

export function isServiceWorkerNonFault(message: string): boolean {
  return NON_FAULT_PATTERNS.some((pattern) => pattern.test(message));
}

type SwErrorPayload = {
  type?: string;
  handler?: unknown;
  message?: unknown;
  stack?: unknown;
};

let installed = false;

export function installServiceWorkerErrorBridge(): void {
  if (installed) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

  installed = true;

  navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
    const data = event.data as SwErrorPayload | undefined;
    if (!data || data.type !== SW_ERROR_MESSAGE_TYPE) return;

    const handler = typeof data.handler === 'string' && data.handler ? data.handler : 'unknown';
    const message =
      typeof data.message === 'string' && data.message ? data.message : 'Service worker error';

    const error = new Error(`Service worker (${handler}): ${message}`);
    if (typeof data.stack === 'string' && data.stack) error.stack = data.stack;

    if (isServiceWorkerNonFault(message)) return;

    captureError(error, {
      tags: { runtime: 'service_worker', sw_handler: handler },
      // One broken handler is one issue, not one per device.
      fingerprint: ['service_worker', handler],
    });
  });
}
