import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { buildNewPropertySeed } from './propertyCreateSeed.ts';
import { validatePropertyDetailsForResidence } from './propertyResidenceDefaults.ts';
import { DEFAULT_AZURE_NORTH_UNIT_TYPES, GENERIC_UNIT_TYPES } from './unitTypes.ts';

const AZURE = 'Azure North Residences';

Deno.test('buildNewPropertySeed: Azure gets residence defaults, location and capacity', () => {
  const seed = buildNewPropertySeed({
    residenceName: AZURE,
    unitTypes: DEFAULT_AZURE_NORTH_UNIT_TYPES,
  });
  assertEquals(seed.settings.checkInTime, '14:00');
  assertEquals(seed.settings.checkOutTime, '12:00');
  assertEquals(seed.settings.city, 'San Fernando');
  assertEquals(typeof seed.address, 'string');
  assertEquals(seed.maxGuests, 4);
  assertEquals(seed.unitTypeId, null);
  assertEquals('listedOn' in seed.settings, false);
});

Deno.test('buildNewPropertySeed: a known unit type sets capacity from the catalog', () => {
  const seed = buildNewPropertySeed({
    residenceName: AZURE,
    unitTypes: DEFAULT_AZURE_NORTH_UNIT_TYPES,
    unitTypeId: '1br',
  });
  assertEquals(seed.unitTypeId, '1br');
  assertEquals(seed.settings.unitTypeId, '1br');
  assertEquals(seed.settings.maxAdults, 6);
  assertEquals(seed.settings.maxChildren, 2);
  assertEquals(seed.settings.maxGuests, 8);
  assertEquals(seed.maxGuests, 8);
});

Deno.test('buildNewPropertySeed: an unknown unit type is ignored', () => {
  const seed = buildNewPropertySeed({
    residenceName: AZURE,
    unitTypes: DEFAULT_AZURE_NORTH_UNIT_TYPES,
    unitTypeId: 'penthouse',
    maxGuests: 3,
  });
  assertEquals(seed.unitTypeId, null);
  assertEquals('unitTypeId' in seed.settings, false);
  assertEquals(seed.maxGuests, 3);
});

Deno.test('buildNewPropertySeed: other residences skip the Azure location', () => {
  const seed = buildNewPropertySeed({
    residenceName: 'Some Tower',
    unitTypes: GENERIC_UNIT_TYPES,
    address: '1 Main St',
  });
  assertEquals('city' in seed.settings, false);
  assertEquals(seed.address, '1 Main St');
});

Deno.test('buildNewPropertySeed: listedOn is normalized and only stored when given', () => {
  const seed = buildNewPropertySeed({
    residenceName: AZURE,
    unitTypes: DEFAULT_AZURE_NORTH_UNIT_TYPES,
    listedOn: ['booking', 'airbnb'],
  });
  assertEquals(seed.settings.listedOn, ['airbnb', 'booking']);
  const nowhere = buildNewPropertySeed({
    residenceName: AZURE,
    unitTypes: DEFAULT_AZURE_NORTH_UNIT_TYPES,
    listedOn: [],
  });
  assertEquals(nowhere.settings.listedOn, []);
});

Deno.test('every Azure unit type passes the residence capacity validation', () => {
  for (const unitType of DEFAULT_AZURE_NORTH_UNIT_TYPES) {
    const seed = buildNewPropertySeed({
      residenceName: AZURE,
      unitTypes: DEFAULT_AZURE_NORTH_UNIT_TYPES,
      unitTypeId: unitType.id,
    });
    assertEquals(
      validatePropertyDetailsForResidence({ residenceName: AZURE, ...seed.settings }),
      null,
      unitType.id
    );
  }
});
