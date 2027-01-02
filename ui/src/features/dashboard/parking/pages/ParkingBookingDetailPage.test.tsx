import type { ReactNode } from 'react';

import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { MotionGlobalConfig } from 'framer-motion';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ParkingBookingDetailPage } from './ParkingBookingDetailPage';

const api = vi.hoisted(() => ({ booking: vi.fn(), offer: vi.fn() }));

vi.mock('@/features/dashboard/org/lib/edgeClient', () => ({
  callEdgeFunction: (path: string) =>
    path.startsWith('get-booking?') ? api.booking() : api.offer(),
}));
vi.mock('@/features/dashboard/org/components/RequireParkingContext', () => {
  const context = {
    parking: { id: 'parking-1', name: 'Slot 1' },
    org: { name: 'Test Org' },
    orgSlug: 'test-org',
    parkingSlug: 'slot-1',
  };
  return { useParkingContext: () => context, useOptionalParkingContext: () => context };
});
vi.mock('@/features/dashboard/team/hooks/useParkingPermissions', () => ({
  useParkingPermissions: () => ({ data: { permissions: ['bookings:edit'] } }),
}));
vi.mock('@/components/mobile/MobileBrandHero', () => ({
  AdminMobilePage: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

const NAMED_TITLE = 'Test Org - Slot 1 - Booking: Test Guest';
const PLAIN_TITLE = 'Test Org - Slot 1 - Booking';

function openOffer(expiresInMs: number) {
  return {
    id: 'booking-1',
    status: 'PENDING_HOST_ACCEPTANCE',
    check_in_date: '01-10-2027',
    check_out_date: '01-12-2027',
    primary_guest_name: 'Test Guest',
    guest_email: 'guest@example.test',
    parking_broadcast_expires_at: new Date(Date.now() + expiresInMs).toISOString(),
  };
}

async function advance(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
}

async function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/bookings/booking-1']}>
        <Routes>
          <Route path="/bookings/:bookingId" element={<ParkingBookingDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
  await advance(100);
}

beforeEach(() => {
  MotionGlobalConfig.skipAnimations = true;
  vi.useFakeTimers();
  document.title = '';
  api.offer.mockReset().mockResolvedValue({ exists: true, response: 'pending' });
  api.booking.mockReset();
});

afterEach(() => {
  MotionGlobalConfig.skipAnimations = false;
  vi.useRealTimers();
});

describe('ParkingBookingDetailPage', () => {
  it('shows a claim that lands after the deadline passed on this page', async () => {
    const offer = openOffer(2_000);
    api.booking.mockResolvedValue(offer);
    await renderPage();
    expect(document.title).toBe(NAMED_TITLE);

    await advance(3_000);
    expect(screen.getByText('Offer expired.')).toBeTruthy();
    expect(screen.queryByText('guest@example.test')).toBeNull();

    api.booking.mockResolvedValue({ ...offer, status: 'PENDING_PAYMENT', parking_id: 'parking-1' });
    await advance(15_000);
    expect(screen.queryByText('Offer expired.')).toBeNull();
    expect(screen.getByText('guest@example.test')).toBeTruthy();
    expect(document.title).toBe(NAMED_TITLE);
  });

  it('stops rereading once the server says the offer is closed', async () => {
    const offer = openOffer(2_000);
    api.booking.mockResolvedValue(offer);
    await renderPage();
    api.booking.mockResolvedValue({ id: offer.id, status: offer.status, offer_closed: true });
    await advance(20_000);
    const reads = api.booking.mock.calls.length;
    await advance(60_000);
    expect(api.booking).toHaveBeenCalledTimes(reads);
  });

  it.each([
    ['the offer check fails', () => api.offer.mockRejectedValue(new Error('Forbidden'))],
    ['the offer is gone', () => api.offer.mockResolvedValue({ exists: false, response: null })],
  ])('keeps the guest name out of the tab when %s', async (_name, arrange) => {
    api.booking.mockResolvedValue(openOffer(600_000));
    arrange();
    await renderPage();
    expect(screen.getByText('Could not load booking.')).toBeTruthy();
    expect(document.title).toBe(PLAIN_TITLE);
  });

  it('drops the guest name from the tab when a background reread is refused', async () => {
    api.booking.mockResolvedValueOnce(openOffer(600_000)).mockRejectedValue(new Error('Forbidden'));
    await renderPage();
    expect(document.title).toBe(NAMED_TITLE);
    await advance(16_000);
    expect(screen.getByText('Could not load booking.')).toBeTruthy();
    expect(document.title).toBe(PLAIN_TITLE);
  });
});
