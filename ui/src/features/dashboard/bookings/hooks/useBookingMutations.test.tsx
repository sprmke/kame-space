import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
const UPDATED = { id: BOOKING_ID, primary_guest_name: 'Updated Guest' };

describe('booking detail mutation cache keys', () => {
  beforeEach(() => {
    callUpdateBookingDetails.mockReset();
  });

  it('useUpdateBooking writes the scoped detail query, not a data-only base key', async () => {
    callUpdateBookingDetails.mockResolvedValue({ booking: UPDATED });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useUpdateBooking(), { wrapper: wrapperFor(client) });

    await act(async () => {
      await result.current.mutateAsync({
        bookingId: BOOKING_ID,
        currentStatus: 'PENDING_DOCUMENTS',
        payload: { primary_guest_name: 'Updated Guest' },
      });
    });

    const detailKey = bookingDetailQueryKey(BOOKING_ID, {
      propertyId: 'property-1',
      parkingId: null,
    });
    await waitFor(() => {
      expect(client.getQueryData(detailKey)).toEqual(UPDATED);
    });
    expect(client.getQueryData(['booking', BOOKING_ID])).toBeUndefined();
  });

  it('useRescheduleBooking writes the scoped detail query, not a data-only base key', async () => {
    callUpdateBookingDetails.mockResolvedValue({ booking: UPDATED });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useRescheduleBooking(), {
      wrapper: wrapperFor(client),
    });

    await act(async () => {
      await result.current.mutateAsync({
        bookingId: BOOKING_ID,
        checkInDate: '2027-01-10',
        checkOutDate: '2027-01-12',
      });
    });

    const detailKey = bookingDetailQueryKey(BOOKING_ID, {
      propertyId: 'property-1',
      parkingId: null,
    });
    await waitFor(() => {
      expect(client.getQueryData(detailKey)).toEqual(UPDATED);
    });
    expect(client.getQueryData(['booking', BOOKING_ID])).toBeUndefined();
  });
});
