import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'guest-jwt' } } }),
    },
  },
}));
vi.mock('@/lib/media/prepareUpload', () => ({
  prepareUpload: vi.fn(async () => ({ file: new File(['x'], 'x.png', { type: 'image/png' }) })),
}));

import { startGuestWebChat } from '@/features/guest/chat/lib/guestChatApi';
import { fetchGuestPaymentInfo } from '@/features/guest/form/hooks/useGuestPaymentInfo';
import { fetchPublicParking } from '@/features/guest/marketing/parkings/hooks/usePublicParkingDetail';
import { fetchGuestReview, fetchSdForm } from '@/features/guest/sd-form/lib/api';
import { fetchGuestStayGuide } from '@/features/guest/stay-guide/lib/api';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function statusOf(rejection: Promise<unknown>): Promise<unknown> {
  try {
    await rejection;
  } catch (error) {
    return (error as { status?: unknown }).status;
  }
  throw new Error('expected the helper to reject');
}

describe('guest public API helpers keep the HTTP status on errors', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetchGuestPaymentInfo: 404 property outcome carries status 404', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse(404, { success: false, error: 'Property not found' })
    );
    expect(await statusOf(fetchGuestPaymentInfo('demo-property'))).toBe(404);
  });

  it('fetchSdForm and fetchGuestReview: 404 outcome carries status 404', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse(404, {
        success: false,
        error: 'This form is not available.',
      })
    );
    expect(await statusOf(fetchSdForm('booking-1'))).toBe(404);
    expect(await statusOf(fetchGuestReview('booking-1'))).toBe(404);
  });

  it('fetchGuestStayGuide: 404 outcome carries status 404', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse(404, { success: false, error: 'This guide is not available.' })
    );
    expect(await statusOf(fetchGuestStayGuide('test-property', 'bad-token'))).toBe(404);
  });

  it('fetchPublicParking: 404 outcome carries status 404', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse(404, { success: false, error: 'Parking not found' })
    );
    expect(await statusOf(fetchPublicParking('missing-parking'))).toBe(404);
  });

  it('startGuestWebChat: 400 validation outcome carries status 400', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse(400, {
        success: false,
        error: 'Valid checkInDate and checkOutDate (YYYY-MM-DD) required',
      })
    );
    expect(
      await statusOf(
        startGuestWebChat({
          propertySlug: 'test-property',
          checkInDate: '',
          checkOutDate: '',
        })
      )
    ).toBe(400);
  });

  it('a broken 200 response carries no status, so it is still reported', async () => {
    vi.mocked(fetch).mockImplementation(async () => jsonResponse(200, { success: false }));
    for (const call of [
      () => fetchGuestPaymentInfo('test-property'),
      () => fetchSdForm('booking-1'),
      () => fetchGuestReview('booking-1'),
      () => fetchGuestStayGuide('test-property', 'token'),
      () => fetchPublicParking('test-parking'),
      () => startGuestWebChat({} as Parameters<typeof startGuestWebChat>[0]),
    ]) {
      expect(await statusOf(call())).toBeUndefined();
    }
  });

  it('payment info keeps accepting a success payload on a non-2xx response', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse(404, { success: true, data: { bankName: 'x' } })
    );
    await expect(fetchGuestPaymentInfo('test-property')).resolves.toEqual({ bankName: 'x' });
  });
});
