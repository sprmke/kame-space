import { describe, expect, it } from 'vitest';

import { doubleBookingReminder } from '@/features/dashboard/org/lib/listedOnCopy';

describe('doubleBookingReminder', () => {
  it('is null without a calendar channel', () => {
    expect(doubleBookingReminder(null)).toBeNull();
    expect(doubleBookingReminder([])).toBeNull();
    expect(doubleBookingReminder(['facebook'])).toBeNull();
  });

  it('names the calendar channels in order', () => {
    expect(doubleBookingReminder(['airbnb'])).toBe(
      "You also list on Airbnb. Block dates you sell there so guests can't double book."
    );
    expect(doubleBookingReminder(['booking', 'facebook', 'agoda', 'airbnb'])).toBe(
      "You also list on Airbnb, Agoda and Booking.com. Block dates you sell there so guests can't double book."
    );
  });
});
