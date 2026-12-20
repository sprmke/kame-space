/**
 * Listing details asked at onboarding and in Property details: beds and other channels.
 * Client mirror: `ui/src/features/dashboard/org/lib/propertyListingDetails.ts`.
 * Keep the two in sync (header differs only); `propertyListingDetailsParity.test.ts` fails on drift.
 *
 * Plan: docs/workflow/in-progress/host-onboarding-listing-details.md
 */

export const LISTING_CHANNEL_IDS = ['airbnb', 'agoda', 'booking', 'facebook'] as const;
export type ListingChannelId = (typeof LISTING_CHANNEL_IDS)[number];

export const LISTING_CHANNEL_LABELS: Record<ListingChannelId, string> = {
  airbnb: 'Airbnb',
  agoda: 'Agoda',
  booking: 'Booking.com',
  facebook: 'Facebook',
};

/** Channels that publish a calendar, so dates sold there can double book a Kame stay. */
export const CALENDAR_LISTING_CHANNEL_IDS: readonly ListingChannelId[] = [
  'airbnb',
  'agoda',
  'booking',
];

export const BED_TYPE_IDS = [
  'single',
  'double',
  'queen',
  'king',
  'sofa_bed',
  'bunk',
  'floor_mattress',
] as const;
export type BedTypeId = (typeof BED_TYPE_IDS)[number];

export type PropertyBed = { type: BedTypeId; count: number };

export const BED_TYPE_LABELS: Record<BedTypeId, { one: string; many: string }> = {
  single: { one: 'single bed', many: 'single beds' },
  double: { one: 'double bed', many: 'double beds' },
  queen: { one: 'queen bed', many: 'queen beds' },
  king: { one: 'king bed', many: 'king beds' },
  sofa_bed: { one: 'sofa bed', many: 'sofa beds' },
  bunk: { one: 'bunk bed', many: 'bunk beds' },
  floor_mattress: { one: 'floor mattress', many: 'floor mattresses' },
};

/** People each bed usually sleeps. A hint only, never a rule. */
export const BED_TYPE_SLEEPS: Record<BedTypeId, number> = {
  single: 1,
  double: 2,
  queen: 2,
  king: 2,
  sofa_bed: 2,
  bunk: 2,
  floor_mattress: 1,
};

export const BED_COUNT_MAX = 10;
export const BEDS_TOTAL_MAX = 30;

function isListingChannelId(value: unknown): value is ListingChannelId {
  return typeof value === 'string' && (LISTING_CHANNEL_IDS as readonly string[]).includes(value);
}

function isBedTypeId(value: unknown): value is BedTypeId {
  return typeof value === 'string' && (BED_TYPE_IDS as readonly string[]).includes(value);
}

/** `null` = never asked; `[]` = listed nowhere else. Unknown ids are dropped, order is canonical. */
export function normalizeListedOn(raw: unknown): ListingChannelId[] | null {
  if (!Array.isArray(raw)) return null;
  const picked = new Set(raw.filter(isListingChannelId));
  return LISTING_CHANNEL_IDS.filter((id) => picked.has(id));
}

export function validateListedOn(raw: unknown): string | null {
  if (raw === null) return null;
  if (!Array.isArray(raw)) return 'Other channels must be a list';
  if (raw.length > LISTING_CHANNEL_IDS.length) return 'Too many channels';
  for (const entry of raw) {
    if (!isListingChannelId(entry)) return 'Unknown channel';
  }
  if (new Set(raw).size !== raw.length) return 'Each channel can be picked once';
  return null;
}

export function listedOnHasCalendarChannel(listedOn: readonly ListingChannelId[] | null): boolean {
  return Boolean(listedOn?.some((id) => CALENDAR_LISTING_CHANNEL_IDS.includes(id)));
}

/** Calendar channels the host picked, as labels in canonical order. */
export function listedOnCalendarChannelLabels(
  listedOn: readonly ListingChannelId[] | null
): string[] {
  const picked = new Set(listedOn ?? []);
  return CALENDAR_LISTING_CHANNEL_IDS.filter((id) => picked.has(id)).map(
    (id) => LISTING_CHANNEL_LABELS[id]
  );
}

/**
 * `null` = not set. Merges duplicate types, drops zero or invalid counts, caps each count,
 * and returns beds in canonical type order. An array that ends up empty is also `null`.
 */
export function normalizeBeds(raw: unknown): PropertyBed[] | null {
  if (!Array.isArray(raw)) return null;
  const counts = new Map<BedTypeId, number>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    if (!isBedTypeId(record.type)) continue;
    const count = typeof record.count === 'number' ? Math.floor(record.count) : NaN;
    if (!Number.isFinite(count) || count < 1) continue;
    counts.set(record.type, Math.min(BED_COUNT_MAX, (counts.get(record.type) ?? 0) + count));
  }
  const beds = BED_TYPE_IDS.filter((type) => counts.has(type)).map((type) => ({
    type,
    count: counts.get(type)!,
  }));
  return beds.length > 0 ? beds : null;
}

export function validateBeds(raw: unknown): string | null {
  if (raw === null) return null;
  if (!Array.isArray(raw)) return 'Beds must be a list';
  if (raw.length > BED_TYPE_IDS.length) return 'Too many bed types';
  const seen = new Set<string>();
  let total = 0;
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return 'Invalid bed';
    const record = entry as Record<string, unknown>;
    if (!isBedTypeId(record.type)) return 'Unknown bed type';
    if (seen.has(record.type)) return 'Each bed type can be listed once';
    seen.add(record.type);
    const count = record.count;
    if (typeof count !== 'number' || !Number.isInteger(count)) return 'Bed count must be a number';
    if (count < 1 || count > BED_COUNT_MAX) {
      return `Each bed type needs 1 to ${BED_COUNT_MAX}`;
    }
    total += count;
  }
  if (total > BEDS_TOTAL_MAX) return `Up to ${BEDS_TOTAL_MAX} beds in total`;
  return null;
}

/** Starting point for the beds editor when the host has not set beds yet. Never stored. */
export function suggestedBedsForUnit(input: {
  unitTypeId?: string | null;
  bedrooms?: number | null;
}): PropertyBed[] {
  const id = (input.unitTypeId ?? '').trim().toLowerCase();
  const bedrooms = Math.max(1, Math.floor(Number(input.bedrooms) || 1));
  if (id === 'studio') return [{ type: 'double', count: 1 }];
  if (id === '1br' || (id === '' && bedrooms === 1)) {
    return [
      { type: 'queen', count: 1 },
      { type: 'sofa_bed', count: 1 },
    ];
  }
  if (id === '2br' || bedrooms === 2) {
    return [
      { type: 'single', count: 2 },
      { type: 'queen', count: 1 },
    ];
  }
  return [{ type: 'queen', count: Math.min(BED_COUNT_MAX, bedrooms) }];
}

export function bedsSleepCapacity(beds: readonly PropertyBed[] | null): number {
  return (beds ?? []).reduce((sum, bed) => sum + BED_TYPE_SLEEPS[bed.type] * bed.count, 0);
}

/** "1 queen bed · 2 single beds", or '' when not set. */
export function bedSummaryLabel(beds: readonly PropertyBed[] | null): string {
  return (beds ?? [])
    .map((bed) => {
      const label = BED_TYPE_LABELS[bed.type];
      return `${bed.count} ${bed.count === 1 ? label.one : label.many}`;
    })
    .join(' · ');
}
