import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { BookingCardGrid } from '@/features/dashboard/bookings/components/BookingCardGrid';
import type { BookingRow } from '@/features/dashboard/bookings/lib/types';

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/features/dashboard/bookings/components/BookingListQuickActions', () => ({
  BookingListQuickActions: () => null,
}));

const row = {
  id: 'b-1',
  booking_kind: 'property',
  status: 'READY_FOR_CHECKIN',
  primary_guest_name: 'Maria Santos',
  guest_email: 'maria@example.com',
  check_in_date: '12-25-2026',
  check_out_date: '12-27-2026',
  number_of_nights: 2,
  number_of_adults: 2,
  number_of_children: 0,
} as unknown as BookingRow;

describe('BookingCardGrid request badges', () => {
  it('shows the date change badge on a booking with an open request', () => {
    render(
      <BookingCardGrid
        rows={[{ ...row, date_change_requested_at: '2026-12-06T00:00:00.000Z' }]}
        isLoading={false}
        error={null}
      />
    );

    expect(screen.getAllByText('Date change requested').length).toBeGreaterThan(0);
  });

  it('shows no request badge on a booking without one', () => {
    render(<BookingCardGrid rows={[row]} isLoading={false} error={null} />);

    expect(screen.queryByText('Date change requested')).toBeNull();
    expect(screen.queryByText('Cancellation requested')).toBeNull();
  });
});
