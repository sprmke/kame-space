import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GuestBalanceSettlementForm } from '@/features/dashboard/bookings/components/GuestBalanceSettlementForm';
import type { BookingRow } from '@/features/dashboard/bookings/lib/types';

const savePaid = vi.fn();

vi.mock('@/features/dashboard/bookings/hooks/useUpdateBooking', () => ({
  useUpdateBooking: () => ({ mutate: savePaid }),
}));
vi.mock('@/features/dashboard/bookings/hooks/useUploadBookingAsset', () => ({
  useUploadBookingAsset: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/features/dashboard/bookings/hooks/useClearBookingAsset', () => ({
  useClearBookingAsset: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/features/dashboard/bookings/components/BookingCompactAssetControl', () => ({
  BookingCompactAssetControl: () => null,
}));

function rfciBooking(over: Partial<BookingRow> = {}): BookingRow {
  return {
    id: 'b-1',
    property_id: 'p-1',
    status: 'READY_FOR_CHECKIN',
    booking_rate: 13000,
    down_payment: 2000,
    security_deposit: 0,
    pet_fee: 0,
    has_pets: false,
    guest_additional_fee: 0,
    guest_balance_paid_amount: null,
    guest_balance_payment_receipt_url: null,
    ...over,
  } as unknown as BookingRow;
}

function renderForm(booking: BookingRow) {
  render(<GuestBalanceSettlementForm booking={booking} onChange={vi.fn()} onPreview={vi.fn()} />);
  return screen.getByLabelText(/Balance amount paid/) as HTMLInputElement;
}

describe('GuestBalanceSettlementForm on Ready for check-in', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    savePaid.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not record a paid amount when the host only opens the booking', () => {
    const input = renderForm(rfciBooking());

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(savePaid).not.toHaveBeenCalled();
    expect(input.value).toBe('0');
  });

  it('saves the full balance once the host enters it', () => {
    const input = renderForm(rfciBooking());

    fireEvent.change(input, { target: { value: '11000' } });
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(savePaid).toHaveBeenCalledTimes(1);
    expect(savePaid).toHaveBeenCalledWith({
      bookingId: 'b-1',
      currentStatus: 'READY_FOR_CHECKIN',
      payload: { guest_balance_paid_amount: 11000 },
    });
  });

  it('shows an already recorded amount and leaves it as is', () => {
    const input = renderForm(rfciBooking({ guest_balance_paid_amount: 4000 }));

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(input.value).toBe('4000');
    expect(savePaid).not.toHaveBeenCalled();
  });
});
