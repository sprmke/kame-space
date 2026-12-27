import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { isValidParkingSlotNumber, sanitizeParkingSlotNumber } from './parkingResidences.ts';

Deno.test('slot labels keep letters and hyphens instead of stripping them', () => {
  assertEquals(sanitizeParkingSlotNumber('12A'), '12A');
  assertEquals(sanitizeParkingSlotNumber('b-04'), 'b-04');
  assertEquals(sanitizeParkingSlotNumber('P12'), 'P12');
  assertEquals(sanitizeParkingSlotNumber(' 12 A ').trim(), '12A');
  assertEquals(sanitizeParkingSlotNumber('123456789012'), '12345678');
});

Deno.test('slot labels need a digit and stay within the label shape', () => {
  assertEquals(isValidParkingSlotNumber('12A'), true);
  assertEquals(isValidParkingSlotNumber('b-04'), true);
  assertEquals(isValidParkingSlotNumber('26'), true);
  assertEquals(isValidParkingSlotNumber('A'), false);
  assertEquals(isValidParkingSlotNumber('-'), false);
  assertEquals(isValidParkingSlotNumber(''), false);
  assertEquals(isValidParkingSlotNumber('12 34'), false);
  assertEquals(isValidParkingSlotNumber('123456789'), false);
});
