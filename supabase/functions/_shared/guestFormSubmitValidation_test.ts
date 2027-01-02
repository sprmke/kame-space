import {
  validateGuestFormCheckOutNotBeforeCheckIn,
  validateGuestFormFormatFields,
} from './guestFormSubmitValidation.ts';
import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

Deno.test('validateGuestFormFormatFields rejects invalid email and phone', () => {
  const form = new FormData();
  form.set('guestFacebookName', 'Jane Guest');
  form.set('guestEmail', 'not-an-email');
  form.set('guestPhoneNumber', '08123456789');
  form.set('numberOfAdults', '1');

  const result = validateGuestFormFormatFields(form);
  assertEquals(result.ok, false);
  if (!result.ok) {
    assertEquals(result.message, 'Please enter a valid email address');
  }
});

Deno.test('validateGuestFormFormatFields accepts valid payload', () => {
  const form = new FormData();
  form.set('guestFacebookName', 'Jane Guest');
  form.set('guestEmail', 'jane@example.com');
  form.set('guestPhoneNumber', '09171234567');
  form.set('numberOfAdults', '2');

  assertEquals(validateGuestFormFormatFields(form), { ok: true });
});

Deno.test('check-out may equal check-in but never come before it', () => {
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('2026-01-10', '2026-01-10'), { ok: true });
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('2026-01-10', '2026-01-12'), { ok: true });
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('2026-01-12', '2026-01-10').ok, false);
});

Deno.test('a stay across New Year passes in either date format', () => {
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('12-31-2026', '01-02-2027'), { ok: true });
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('2026-12-31', '2027-01-02'), { ok: true });
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('12-31-2026', '2027-01-02'), { ok: true });
});

Deno.test('MM-DD-YYYY dates keep same-year and same-day behaviour', () => {
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('03-10-2026', '03-12-2026'), { ok: true });
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('03-10-2026', '03-10-2026'), { ok: true });
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('03-12-2026', '03-10-2026').ok, false);
});

Deno.test('check-out a year before check-in is rejected in either date format', () => {
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('01-02-2027', '12-31-2026'), {
    ok: false,
    message: 'Check-out date cannot be before check-in date',
  });
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('2027-01-02', '2026-12-31').ok, false);
});

Deno.test('dates that are not real dates are rejected', () => {
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('not-a-date', '01-02-2027').ok, false);
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('02-27-2026', '02-31-2026'), {
    ok: false,
    message: 'Check-in and check-out dates must be valid dates',
  });
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('2027-02-27', '2027-02-29').ok, false);
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('02-27-2028', '02-29-2028'), { ok: true });
  assertEquals(validateGuestFormCheckOutNotBeforeCheckIn('', '01-02-2027'), {
    ok: false,
    message: 'Check-in and check-out dates are required',
  });
});
