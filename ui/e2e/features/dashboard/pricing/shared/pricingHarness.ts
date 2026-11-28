/**
 * Mocked Pricing & Availability harness.
 *
 * The shared RBAC harness returns an empty calendar. That proves the shell renders, but not
 * the module: booked stay pills, blocked / OTA-synced nights, date overrides, holiday rules,
 * Smart Pricing rates, the date modal, the base-rate save dialog and Channel Sync all need
 * real-shaped data to be exercised.
 *
 * The fixtures are anchored to a month (never a hardcoded date) so the spec stays stable
 * whatever day it runs on. Everything is mutable: a PATCH updates the mock so a save is
 * visible on the next GET, exactly like the edge function.
 */

import { installPropertyTeamRbacMocks } from '../../../team/shared/propertyTeamRbacHarness';

import type { Page, Route } from '@playwright/test';

export const PRICING_ORG_SLUG = 'sample-stays-ph';
export const PRICING_PROPERTY_SLUG = 'solea-mactan';
export const PRICING_PATH = `/org/${PRICING_ORG_SLUG}/property/${PRICING_PROPERTY_SLUG}/pricing`;

export type PricingPersona = 'full_access' | 'operations' | 'read_only';

export type PricingHarnessOptions = {
  persona?: PricingPersona;
  /** Turn Smart Pricing on with applied recommendations on the grid. */
  smartPricing?: boolean;
  /** Mark `calendarSync` unavailable from `get-feature-availability`. */
  channelSyncOff?: boolean;
  /** Make the pricing GET fail, to capture the page-level error state. */
  pricingError?: boolean;
  /** Weekend base rate below the weekday rate (a likely typo the UI should flag). */
  weekendBelowWeekday?: boolean;
  /** Remove permission leaves from the persona template (e.g. `pricing.rates:edit`). */
  omitPermissions?: string[];
};

type Stay = {
  id: string;
  guest: string;
  start: string;
  end: string;
  rate: number | null;
  status: string;
  externalSource?: string;
  bookingSource?: string;
  reservationUrl?: string;
};

const WEEKDAY = 3500;
const WEEKEND = 4000;

/**
 * Optional hold between recorded steps. Only active when `PLAYWRIGHT_DEMO_PAUSE_MS` is set,
 * so a normal run pays nothing. Kept in the harness on purpose: the lane guard scans
 * `.spec.ts` files for `waitForTimeout`.
 */
export async function demoPause(page: Page, multiplier = 1): Promise<void> {
  const raw = process.env.PLAYWRIGHT_DEMO_PAUSE_MS;
  const ms = raw ? Number.parseInt(raw, 10) : 0;
  if (!ms || !Number.isFinite(ms)) return;
  await page.waitForTimeout(Math.round(ms * multiplier));
}

// ── date helpers (local time, no dependency on the runner TZ) ──────────────────

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(d: Date, n: number): Date {
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  next.setDate(next.getDate() + n);
  return next;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}

/**
 * The month the fixtures live in. Kept in the current month early on, moved to next month
 * later so every fixture day is in the future when the spec selects a range.
 */
export function pricingAnchorMonth(today = new Date()): Date {
  const base = startOfMonth(today);
  return today.getDate() <= 5 ? base : addMonths(base, 1);
}

/** Month label as the calendar header renders it (`MMMM yyyy` desktop, `MMM yyyy` phone). */
export function anchorMonthLabel(fx: { anchorMonth: Date }, short = false): string {
  return fx.anchorMonth.toLocaleDateString('en-US', {
    month: short ? 'short' : 'long',
    year: 'numeric',
  });
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

function daysBetween(startIso: string, endIso: string): string[] {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const out: string[] = [];
  const cursor = new Date(sy!, sm! - 1, sd!);
  const end = new Date(ey!, em! - 1, ed!);
  while (cursor < end) {
    out.push(ymd(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

// ── fixtures ───────────────────────────────────────────────────────────────────

export type PricingFixtures = {
  anchorMonth: Date;
  anchorMonthKey: string;
  stayGuest: string;
  importedGuest: string;
  /** Two consecutive open nights, safe to select for a rate / block. */
  selectStart: string;
  selectEnd: string;
  /** Two consecutive open nights whose base rates differ (weekday + weekend). */
  mixedRangeStart: string;
  mixedRangeEnd: string;
  /** A single blocked night. */
  blockedNight: string;
  /** An OTA-synced night, read-only. */
  importedNight: string;
  overrideNight: string;
  holidayNight: string;
};

/** Fri, Sat and Sun use the weekend base rate. */
export function isWeekendNight(d: Date): boolean {
  const day = d.getDay();
  return day === 0 || day === 5 || day === 6;
}

export function pricingFixtures(today = new Date()): PricingFixtures {
  const anchor = pricingAnchorMonth(today);
  const day = (n: number) => ymd(addDays(anchor, n - 1));

  // Occupied / blocked nights in the seed, so the mixed pair never lands on one.
  const unavailable = new Set([3, 4, 5, 12, 13, 15, 16, 18, 20, 22, 24, 25].map(day));

  // First consecutive open pair whose base rates differ: one weekend night, one weekday.
  let mixedStart = day(9);
  let mixedEnd = day(10);
  for (let n = 7; n <= 27; n += 1) {
    const a = addDays(anchor, n - 1);
    const b = addDays(anchor, n);
    if (unavailable.has(ymd(a)) || unavailable.has(ymd(b))) continue;
    if (isWeekendNight(a) !== isWeekendNight(b)) {
      mixedStart = ymd(a);
      mixedEnd = ymd(b);
      break;
    }
  }

  return {
    anchorMonth: anchor,
    anchorMonthKey: monthKey(anchor),
    stayGuest: 'Maria Santos',
    importedGuest: 'Airbnb guest',
    selectStart: day(9),
    selectEnd: day(10),
    mixedRangeStart: mixedStart,
    mixedRangeEnd: mixedEnd,
    blockedNight: day(18),
    importedNight: day(20),
    overrideNight: day(22),
    holidayNight: day(24),
  };
}

function seedStays(anchor: Date): Stay[] {
  const day = (n: number) => ymd(addDays(anchor, n - 1));
  return [
    {
      id: 'stay-maria',
      guest: 'Maria Santos',
      start: day(3),
      end: day(6),
      rate: 10800,
      status: 'READY_FOR_CHECKIN',
    },
    {
      id: 'stay-james',
      guest: 'James Dela Cruz',
      start: day(12),
      end: day(14),
      rate: 7200,
      status: 'PENDING_REVIEW',
    },
    {
      id: 'stay-airbnb',
      guest: '',
      start: day(15),
      end: day(17),
      rate: null,
      status: 'PENDING_REVIEW',
      externalSource: 'airbnb',
      bookingSource: 'Airbnb',
      reservationUrl: 'https://www.airbnb.com/hosting/reservations/details/HM123456',
    },
  ];
}

// ── mock state ─────────────────────────────────────────────────────────────────

type FeedState = {
  id: string;
  provider: 'airbnb' | 'agoda' | 'booking_com';
  isActive: boolean;
  lastSuccessAt: string | null;
  lastAttemptedAt: string | null;
  lastError: string | null;
  consecutiveFailures: number;
  createBookings: boolean;
};

type MockState = {
  weekday: number;
  weekend: number;
  downPayment: number;
  securityDeposit: number;
  petFee: number;
  parkingRateGuest: number;
  guestAdditionalFee: number;
  stops: Stay[];
  dateOverrides: Record<string, number>;
  manualBlocks: Set<string>;
  importedBlocks: Set<string>;
  holidayRules: Array<{
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    percentage: number;
  }>;
  smartEnabled: boolean;
  smartRecommendations: Record<string, number>;
  exportEnabled: boolean;
  feeds: FeedState[];
  /** Flipped by a spec to prove the error panel's retry actually refetches. */
  pricingError: boolean;
};

function initialState(fx: PricingFixtures, opts: PricingHarnessOptions): MockState {
  const anchor = fx.anchorMonth;
  const day = (n: number) => ymd(addDays(anchor, n - 1));
  const now = new Date();
  const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();

  return {
    weekday: WEEKDAY,
    weekend: opts.weekendBelowWeekday ? WEEKDAY - 800 : WEEKEND,
    downPayment: 1000,
    securityDeposit: 3000,
    petFee: 300,
    parkingRateGuest: 400,
    guestAdditionalFee: 0,
    stops: seedStays(anchor),
    dateOverrides: { [fx.overrideNight]: WEEKDAY + 900 },
    manualBlocks: new Set([fx.blockedNight]),
    importedBlocks: new Set([fx.importedNight]),
    holidayRules: [
      {
        id: 'holiday-local',
        name: 'Town Fiesta',
        startDate: day(24),
        endDate: day(25),
        percentage: 40,
      },
    ],
    smartEnabled: Boolean(opts.smartPricing),
    smartRecommendations: opts.smartPricing
      ? { [day(26)]: WEEKDAY + 250, [day(27)]: WEEKDAY + 250 }
      : {},
    exportEnabled: true,
    pricingError: Boolean(opts.pricingError),
    feeds: [
      {
        id: 'feed-airbnb',
        provider: 'airbnb',
        isActive: true,
        lastSuccessAt: minutesAgo(12),
        lastAttemptedAt: minutesAgo(12),
        lastError: null,
        consecutiveFailures: 0,
        createBookings: true,
      },
    ],
  };
}

function calendarBooking(stay: Stay) {
  return {
    id: stay.id,
    status: stay.status,
    check_in_date: stay.start,
    check_out_date: stay.end,
    primary_guest_name: stay.guest,
    guest_facebook_name: '',
    guest_email: '',
    guest_phone_number: null,
    booking_rate: stay.rate,
    number_of_nights: daysBetween(stay.start, stay.end).length,
    need_parking: false,
    has_pets: false,
    valid_id_url: null,
    external_source: stay.externalSource ?? null,
    booking_source: stay.bookingSource ?? null,
    reservation_url: stay.reservationUrl ?? null,
  };
}

function pricingDto(state: MockState, requestedMonth?: string) {
  const month = requestedMonth ?? '';
  const inMonth = (key: string) => !month || key.startsWith(month);

  const bookedKeys = new Set<string>();
  for (const stay of state.stops) {
    for (const night of daysBetween(stay.start, stay.end)) bookedKeys.add(night);
  }

  const stoppedKeys = new Set([...state.manualBlocks, ...state.importedBlocks]);

  const calendarBookings = state.stops
    .filter(
      (stay) =>
        !month ||
        stay.start.startsWith(month) ||
        stay.end.startsWith(month) ||
        (stay.start < `${month}-32` && stay.end > `${month}-01`)
    )
    .map(calendarBooking);

  const recommendations = Object.fromEntries(
    Object.entries(state.smartRecommendations).filter(([k]) => inMonth(k))
  );

  return {
    weekdayNightlyRate: state.weekday,
    weekendNightlyRate: state.weekend,
    downPayment: state.downPayment,
    securityDeposit: state.securityDeposit,
    petFee: state.petFee,
    parkingRateGuest: state.parkingRateGuest,
    guestAdditionalFee: state.guestAdditionalFee,
    dateOverrides: { ...state.dateOverrides },
    bookedDateKeys: [...bookedKeys].filter(inMonth).sort(),
    blockedDateKeys: [...stoppedKeys].filter(inMonth).sort(),
    importedBlockedDateKeys: [...state.importedBlocks].filter(inMonth).sort(),
    holidayRules: state.holidayRules,
    calendarBookings,
    smartRecommendations: recommendations,
    smartPricingEnabled: state.smartEnabled,
  };
}

function syncSettingsBody(state: MockState) {
  const now = new Date();
  const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();
  return {
    feeds: state.feeds.map((f) => ({
      id: f.id,
      provider: f.provider,
      label: null,
      isActive: f.isActive,
      createBookings: f.createBookings,
      maskedUrl: 'https://www.airbnb.com/calendar/ical/••••••••.ics',
      hasUrl: true,
      health: f.lastError ? 'error' : 'ok',
      lastAttemptedAt: f.lastAttemptedAt,
      lastSuccessAt: f.lastSuccessAt,
      lastError: f.lastError,
      consecutiveFailures: f.consecutiveFailures,
      createdAt: minutesAgo(60 * 24 * 40),
      lastRun: null,
    })),
    export: {
      enabled: state.exportEnabled,
      rotatedAt: minutesAgo(60 * 24 * 30),
      lastServedAt: minutesAgo(120),
      urls: {
        all: 'https://api.kamespace.com/ical-export/calendar.ics?property=solea-mactan&token=demo-all',
        airbnb:
          'https://api.kamespace.com/ical-export/calendar.ics?property=solea-mactan&token=demo-airbnb&as=airbnb',
        agoda:
          'https://api.kamespace.com/ical-export/calendar.ics?property=solea-mactan&token=demo-agoda&as=agoda',
        booking_com:
          'https://api.kamespace.com/ical-export/calendar.ics?property=solea-mactan&token=demo-booking&as=booking_com',
      },
      reads: {
        airbnb: { lastReadAt: minutesAgo(120), readCount: 9 },
      },
    },
    connectableProviders: ['airbnb', 'agoda', 'booking_com'],
    recentEvents: [
      {
        id: 1,
        feed_id: 'feed-airbnb',
        action: 'block_created',
        external_uid: 'airbnb-uid-1',
        start_date: ymd(addDays(stateDateAnchor(), 14)),
        end_date: ymd(addDays(stateDateAnchor(), 17)),
        summary: 'Reserved',
        detail: null,
        created_at: minutesAgo(12),
      },
      {
        id: 2,
        feed_id: 'feed-airbnb',
        action: 'booking_created',
        external_uid: 'airbnb-uid-1',
        start_date: ymd(addDays(stateDateAnchor(), 14)),
        end_date: ymd(addDays(stateDateAnchor(), 17)),
        summary: 'Reserved',
        detail: null,
        created_at: minutesAgo(12),
      },
    ],
  };
}

/** Activity rows are dated off the same anchor month as the grid. */
function stateDateAnchor(): Date {
  return pricingAnchorMonth();
}

function smartSettingsBody(state: MockState) {
  return {
    settings: {
      enabled: state.smartEnabled,
      mode: 'review_only',
      baseSource: 'property_rates',
      baseWeekday: state.weekday,
      baseWeekend: state.weekend,
      minPrice: Math.round(state.weekday * 0.9),
      maxPrice: Math.round(state.weekday * 1.25),
      aggressiveness: 'balanced',
      dowAdjust: {},
      seasonRules: [],
      leadTime: { lastMinute: [], farOut: [] },
      orphanGapDiscountPct: 0,
      occupancyTiltEnabled: true,
      losDiscounts: { weeklyPct: 0, monthlyPct: 0 },
      rounding: 'r100',
      windowDays: 365,
      aiRationaleEnabled: false,
      lastRunAt: null,
    },
    appliedCount: state.smartEnabled ? Object.keys(state.smartRecommendations).length : 0,
    resolvedBase: { weekday: state.weekday, weekend: state.weekend },
    history: {
      confidence: 'low',
      forwardOccupancy: { d30: 12, d60: 18, d90: 24 },
      medianRealisedNightly: null,
    },
  };
}

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

/** Read the requested `month=YYYY-MM` from a pricing URL. */
function requestedMonth(url: string): string | undefined {
  const match = /[?&]month=(\d{4}-\d{2})/.exec(url);
  return match?.[1];
}

export async function installPricingMocks(
  page: Page,
  opts: PricingHarnessOptions = {}
): Promise<{ fixtures: PricingFixtures; state: MockState }> {
  const persona = opts.persona ?? 'full_access';
  // The shared consent storage state is origin-scoped (127.0.0.1:4173), so a run on another
  // port gets the cookie banner over the Save button. Seed it per-origin here so the module
  // spec survives a custom `PLAYWRIGHT_PORT` (parallel agents share this machine).
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('kh-cookie-consent', 'declined');
    } catch {
      // Storage can be blocked; the banner is then handled by the spec timeout.
    }
  });
  await installPropertyTeamRbacMocks(page, persona, {
    featureAvailabilityOff: opts.channelSyncOff ? ['pricing.channel_sync'] : undefined,
    omitPermissions: opts.omitPermissions,
  });

  const fixtures = pricingFixtures();
  const state = initialState(fixtures, opts);

  // Registered after the shared harness, so these handlers win (Playwright runs routes
  // in reverse registration order).
  await page.route('**/functions/v1/property-pricing**', async (route) => {
    if (state.pricingError) {
      return json(route, { success: false, error: 'Pricing service unavailable' }, 503);
    }
    if (route.request().method() === 'PATCH') {
      const patch = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
      const num = (key: string) => {
        const value = patch[key];
        if (typeof value === 'number') state[key as 'weekday'] = value;
      };
      num('weekdayNightlyRate');
      num('weekendNightlyRate');
      num('downPayment');
      num('securityDeposit');
      num('petFee');
      num('parkingRateGuest');
      num('guestAdditionalFee');

      if (patch.dateOverrides && typeof patch.dateOverrides === 'object') {
        state.dateOverrides = { ...(patch.dateOverrides as Record<string, number>) };
      }
      if (patch.blockRange && typeof patch.blockRange === 'object') {
        const range = patch.blockRange as { startDate: string; endDate: string };
        for (const night of daysBetween(range.startDate, range.endDate)) {
          state.manualBlocks.add(night);
        }
      }
      if (Array.isArray(patch.unblockDateKeys)) {
        for (const key of patch.unblockDateKeys as string[]) state.manualBlocks.delete(key);
      }
      return json(route, { success: true, data: pricingDto(state) });
    }
    const month = requestedMonth(route.request().url());
    return json(route, { success: true, data: pricingDto(state, month) });
  });

  await page.route('**/functions/v1/calendar-sync-settings**', async (route) => {
    if (route.request().method() !== 'GET') {
      return json(route, { success: true, data: syncSettingsBody(state) });
    }
    return json(route, { success: true, data: syncSettingsBody(state) });
  });

  await page.route('**/functions/v1/smart-pricing-settings**', async (route) => {
    if (route.request().method() === 'PATCH') {
      const patch = (route.request().postDataJSON() ?? {}) as { enabled?: boolean };
      if (typeof patch.enabled === 'boolean') state.smartEnabled = patch.enabled;
      return json(route, { success: true, data: { settings: smartSettingsBody(state).settings } });
    }
    return json(route, { success: true, data: smartSettingsBody(state) });
  });

  return { fixtures, state };
}
