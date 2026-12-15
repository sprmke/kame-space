import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BookingDateChangeCard } from '@/features/dashboard/bookings/components/booking-detail/panels/BookingDateChangeCard';

const queryResult = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        order: () => chain,
        limit: () => queryResult(),
      };
      return chain;
    },
  },
}));

vi.mock('@/features/dashboard/bookings/hooks/useTransitionBooking', () => ({
  useRespondDateChangeRequest: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const booking = {
  id: 'b-1',
  status: 'READY_FOR_CHECKIN',
  check_in_date: '12-25-2026',
  check_out_date: '12-27-2026',
  guest_date_change_count: 0,
  cancellation_policy_snapshot: {
    policy: {
      version: 2,
      presetId: 'moderate',
      tiers: [{ daysBefore: 3, refundPercent: 100 }],
      fallbackRefundPercent: 0,
      remedy: 'reschedule',
      rescheduleWindowDays: 180,
    },
    capturedAt: '2026-11-01T00:00:00.000Z',
    capturedFrom: 'guest_form',
    propertyPolicyVersionId: 'policy-v2',
    rendered: { title: 'Free date change', description: 'Free date change.', shortLabel: 'x' },
    hash: 'test',
  },
};

const openRequest = {
  id: 'r-1',
  booking_id: 'b-1',
  status: 'open',
  from_check_in: '12-25-2026',
  from_check_out: '12-27-2026',
  to_check_in: '2027-02-10',
  to_check_out: '2027-02-12',
  quote: { currentTotalPhp: 12000, newTotalPhp: 12000, carriedPhp: 3000, feePhp: 0 },
  // 4:30 PM UTC on Dec 6 is 12:30 AM on Dec 7 in Manila.
  requested_at: '2026-12-06T16:30:00.000Z',
};

function renderCard(props: { canEdit?: boolean; canEditTotal?: boolean } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <BookingDateChangeCard
        booking={booking}
        canEdit={props.canEdit ?? true}
        canEditTotal={props.canEditTotal ?? true}
      />
    </QueryClientProvider>
  );
  return { client, ...view };
}

describe('BookingDateChangeCard', () => {
  beforeEach(() => {
    queryResult.mockReset();
  });

  afterEach(() => {
    process.env.TZ = 'Asia/Manila';
  });

  it('shows an error with retry when the request query fails, then recovers', async () => {
    queryResult
      .mockResolvedValueOnce({ data: null, error: { message: 'permission denied' } })
      .mockResolvedValueOnce({ data: [openRequest], error: null });

    renderCard();

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load date change requests'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Guest asked to reschedule')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the error and retry over cached results and keeps the open request usable', async () => {
    queryResult
      .mockResolvedValueOnce({ data: [openRequest], error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'boom' } });

    const { client } = renderCard();

    expect(await screen.findByText('Guest asked to reschedule')).toBeTruthy();
    await client.refetchQueries({ queryKey: ['booking-date-change', 'b-1'] });

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load date change requests'
    );
    expect(screen.getByText('Guest asked to reschedule')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Approve change' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('shows the request time in Manila time whatever the browser time zone', async () => {
    process.env.TZ = 'UTC';
    queryResult.mockResolvedValue({ data: [openRequest], error: null });

    renderCard();

    expect(await screen.findByText(/Dec 7, 12:30 AM/)).toBeTruthy();
  });

  it('shows the acknowledgement date in Manila time whatever the browser time zone', async () => {
    process.env.TZ = 'UTC';
    queryResult.mockResolvedValue({
      data: [
        {
          ...openRequest,
          quote: { ...openRequest.quote, guestAcknowledgedAt: '2026-12-06T16:30:00.000Z' },
        },
      ],
      error: null,
    });

    renderCard();

    expect(await screen.findByText(/The guest confirmed these terms on Dec 7, 2026/)).toBeTruthy();
  });

  it('lets a stay editor without pricing approve at the quote only', async () => {
    queryResult.mockResolvedValue({ data: [openRequest], error: null });

    renderCard({ canEdit: true, canEditTotal: false });

    fireEvent.click(await screen.findByRole('button', { name: 'Approve change' }));

    expect(screen.queryByLabelText('New stay total')).toBeNull();
    expect(screen.getByRole('button', { name: 'Approve and move dates' })).toBeTruthy();
  });

  it('keeps the total editable for a member with pricing permission', async () => {
    queryResult.mockResolvedValue({ data: [openRequest], error: null });

    renderCard({ canEdit: true, canEditTotal: true });

    fireEvent.click(await screen.findByRole('button', { name: 'Approve change' }));

    await waitFor(() => expect(screen.getByLabelText('New stay total')).toBeTruthy());
  });
});
