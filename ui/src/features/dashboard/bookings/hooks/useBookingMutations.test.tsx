import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const callUpdateBookingDetails = vi.fn();

vi.mock('@/features/dashboard/org/lib/adminApiScope', () => ({
  usePropertyIdParam: () => 'property-1',
}));
vi.mock('@/features/dashboard/org/components/RequireParkingContext', () => ({
  useOptionalParkingContext: () => null,
}));
vi.mock('./useBookingAiReview', () => ({
  invalidateBookingAiReviewQueries: vi.fn(async () => undefined),
}));
vi.mock('./useBookings', () => ({
  invalidateBookingsListForProperty: vi.fn(async () => undefined),
}));
vi.mock('../lib/updateBookingDetailsApi', () => ({
  callUpdateBookingDetails: (...args: unknown[]) => callUpdateBookingDetails(...args),
}));

import { bookingDetailQueryKey } from '@/features/dashboard/bookings/hooks/useBooking';
import { useRescheduleBooking } from '@/features/dashboard/bookings/hooks/useRescheduleBooking';
import { useUpdateBooking } from '@/features/dashboard/bookings/hooks/useUpdateBooking';

function wrapperFor(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

const BOOKING_ID = '1c9fe90a-e479-4cea-b185-021c41d4e1e2';
// The mutation response is the raw row; `get-booking` strips fields the caller may not see.
const RAW = { id: BOOKING_ID, primary_guest_name: 'Updated Guest', door_code: '1234' };
const VISIBLE = { id: BOOKING_ID, primary_guest_name: 'Updated Guest' };
const DETAIL_KEY = bookingDetailQueryKey(BOOKING_ID, {
  propertyId: 'property-1',
  parkingId: null,
});

async function saveWithOpenDetail(save: () => Promise<unknown>, client: QueryClient) {
  const fetchDetail = vi
    .fn()
    .mockResolvedValueOnce({ id: BOOKING_ID, primary_guest_name: 'Old Guest' })
    .mockResolvedValue(VISIBLE);
  const detail = renderHook(() => useQuery({ queryKey: DETAIL_KEY, queryFn: fetchDetail }), {
    wrapper: wrapperFor(client),
  });
  await waitFor(() => expect(detail.result.current.isSuccess).toBe(true));

  await act(async () => {
    await save();
  });

  await waitFor(() => expect(client.getQueryData(DETAIL_KEY)).toEqual(VISIBLE));
  expect(client.getQueryData(['booking', BOOKING_ID])).toBeUndefined();
}

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe('booking detail after a save', () => {
  beforeEach(() => {
    callUpdateBookingDetails.mockReset();
    callUpdateBookingDetails.mockResolvedValue({ booking: RAW });
  });

  it('useUpdateBooking refetches the detail instead of caching the raw response', async () => {
    const client = newClient();
    const { result } = renderHook(() => useUpdateBooking(), { wrapper: wrapperFor(client) });

    await saveWithOpenDetail(
      () =>
        result.current.mutateAsync({
          bookingId: BOOKING_ID,
          currentStatus: 'PENDING_DOCUMENTS',
          payload: { primary_guest_name: 'Updated Guest' },
        }),
      client
    );
  });

  it('useRescheduleBooking refetches the detail instead of caching the raw response', async () => {
    const client = newClient();
    const { result } = renderHook(() => useRescheduleBooking(), {
      wrapper: wrapperFor(client),
    });

    await saveWithOpenDetail(
      () =>
        result.current.mutateAsync({
          bookingId: BOOKING_ID,
          checkInDate: '2027-01-10',
          checkOutDate: '2027-01-12',
        }),
      client
    );
  });
});
