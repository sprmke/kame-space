import type { DevelopmentUnitType } from '@/features/dashboard/bookings/lib/unitTypes';

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "Up to 5 guests · 1 bedroom · 1 bathroom" for a unit type. */
export function unitTypeCapacityLine(
  unitType: Pick<DevelopmentUnitType, 'bedrooms' | 'bathrooms' | 'maxAdults' | 'maxChildren'>
): string {
  const guests = unitType.maxAdults + unitType.maxChildren;
  return [
    `Up to ${plural(guests, 'guest', 'guests')}`,
    plural(unitType.bedrooms, 'bedroom', 'bedrooms'),
    plural(unitType.bathrooms, 'bathroom', 'bathrooms'),
  ].join(' · ');
}
