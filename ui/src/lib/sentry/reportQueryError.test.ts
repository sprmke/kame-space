import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminEdgeFetchError } from '@/lib/api/adminEdgeFetch';

vi.mock('./capture', () => ({ captureError: vi.fn(() => 'event-id') }));

const { captureError } = await import('./capture');
const { reportQueryError } = await import('./reportQueryError');

const captureMock = vi.mocked(captureError);

function edgeError(status: number, requestId: string | null = null) {
  return new AdminEdgeFetchError('boom', status, false, null, requestId);
}

describe('reportQueryError', () => {
  beforeEach(() => {
    captureMock.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does not re-report AdminEdgeFetchError - reportEdgeFailure already ran', () => {
    reportQueryError(edgeError(500, 'req-1'), 'query', ['bookings', 'org-1']);
    expect(captureMock).not.toHaveBeenCalled();
  });

  it('does not report a 4xx - the handler answered correctly', () => {
    for (const status of [400, 404, 409, 429]) {
      reportQueryError(edgeError(status), 'query', ['bookings']);
    }
    expect(captureMock).not.toHaveBeenCalled();
  });

  it('does not re-report callEdgeFunction errors marked sentryReported', () => {
    const error = new Error('Failed to update booking') as Error & {
      status: number;
      sentryReported: boolean;
    };
    error.status = 500;
    error.sentryReported = true;
    reportQueryError(error, 'mutation', ['update-booking']);
    expect(captureMock).not.toHaveBeenCalled();
  });

  it('still reports a raw 5xx thrown without an edge wrapper mark', () => {
    const error = new Error('upstream exploded') as Error & { status: number };
    error.status = 502;
    reportQueryError(error, 'query', ['custom-fetch']);
    expect(captureMock).toHaveBeenCalledTimes(1);
    expect(captureMock.mock.calls[0]![1]?.fingerprint).toEqual(['query', 'custom-fetch', '5xx']);
  });

  it('does not report a 401 - the auth flow owns it', () => {
    reportQueryError(edgeError(401), 'mutation', ['bookings']);
    expect(captureMock).not.toHaveBeenCalled();
  });

  it('does not report an aborted request', () => {
    const abort = new Error('The operation was aborted');
    abort.name = 'AbortError';
    reportQueryError(abort, 'query', ['bookings']);
    expect(captureMock).not.toHaveBeenCalled();
  });

  it('does not report while offline', () => {
    vi.stubGlobal('navigator', { onLine: false });
    reportQueryError(new TypeError('Failed to fetch'), 'query', ['bookings']);
    expect(captureMock).not.toHaveBeenCalled();
  });

  it('does not report a network failure even when the browser reports online', () => {
    // navigator.onLine is unreliable (captive portal, no route, ad-blocker): a fetch-level
    // failure never reached the server, so it is a connectivity outcome, not a fault.
    vi.stubGlobal('navigator', { onLine: true });
    reportQueryError(new TypeError('Failed to fetch'), 'query', ['bookings']);
    expect(captureMock).not.toHaveBeenCalled();
  });

  it('does not report a 0 status transport failure', () => {
    vi.stubGlobal('navigator', { onLine: true });
    reportQueryError(edgeError(0), 'mutation', ['save-booking']);
    expect(captureMock).not.toHaveBeenCalled();
  });

  it('does not report a missing session - the auth flow owns it', () => {
    for (const message of [
      'Not signed in',
      'No active session. Please sign in',
      'Your session expired. Please sign in again.',
    ]) {
      reportQueryError(new Error(message), 'query', ['app-settings']);
    }
    expect(captureMock).not.toHaveBeenCalled();
  });

  it('does not report expected product outcomes thrown without an HTTP status', () => {
    for (const message of [
      'Property not found',
      'Access restricted',
      'Unsupported file type for Approved GAF: use application/pdf',
    ]) {
      reportQueryError(new Error(message), 'query', ['guest-payment-info']);
    }
    expect(captureMock).not.toHaveBeenCalled();
  });

  it('still reports a 5xx whose message matches an expected outcome', () => {
    const error = new Error('Property not found') as Error & { status: number };
    error.status = 500;
    reportQueryError(error, 'query', ['public-property']);
    expect(captureMock).toHaveBeenCalledTimes(1);
  });

  it('honours the meta opt-out for endpoints allowed to fail', () => {
    reportQueryError(edgeError(503), 'query', ['health-poll'], { sentry: false });
    expect(captureMock).not.toHaveBeenCalled();
  });

  it('keeps distinct mutation messages in separate issues when there is no key', () => {
    reportQueryError(new Error('ids is not iterable'), 'mutation', undefined);
    reportQueryError(new Error('booking_rate must be a number'), 'mutation', undefined);
    reportQueryError(
      new Error('booking 04bc05fc-11e3-4770-bc1a-b5ef128e59b1 is locked'),
      'mutation',
      undefined
    );

    const fingerprints = captureMock.mock.calls.map(([, options]) => options?.fingerprint);
    expect(fingerprints[0]).toEqual(['mutation', 'ids is not iterable', 'thrown']);
    expect(fingerprints[1]).toEqual(['mutation', 'booking_rate must be a number', 'thrown']);
    // Volatile ids are normalised so the same failure keeps grouping.
    expect(fingerprints[2]).toEqual(['mutation', 'booking <id> is locked', 'thrown']);
  });

  it('reports one thrown fault once, even when two hooks see it', () => {
    const error = new Error('invariant broken');
    reportQueryError(error, 'query', ['bookings']);
    reportQueryError(error, 'mutation', ['bookings']);
    expect(captureMock).toHaveBeenCalledTimes(1);
  });
});
