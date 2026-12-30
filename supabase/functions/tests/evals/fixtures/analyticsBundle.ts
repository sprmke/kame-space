import type {
  AnalyticsBundle,
  BalanceCollectionState,
  ForwardOccupancyState,
} from '../../../_shared/analyticsService.ts';

const kpi = (value: number, changePctVsPrior: number | null = null) => ({
  value,
  changePctVsPrior,
  changePctVsLastYear: null,
});

/** A made-up 30-day analytics bundle for one property, varied by the state under test. */
export function analyticsBundleFixture(options: {
  state: ForwardOccupancyState;
  occupancy: number;
  occupancyChange?: number;
  balance?: BalanceCollectionState;
}): AnalyticsBundle {
  const adr = 3200;
  const atRisk = options.balance === 'at_risk';
  return {
    period: { from: '2026-11-01', to: '2026-11-30' },
    priorPeriod: { from: '2026-10-02', to: '2026-10-31' },
    lastYearPeriod: { from: '2025-11-01', to: '2025-11-30' },
    kpis: {
      occupancyRate: kpi(options.occupancy, options.occupancyChange ?? 3),
      adr: kpi(adr),
      revpar: kpi(Math.round((adr * options.occupancy) / 100)),
      grossRevenue: kpi(Math.round(adr * 30 * (options.occupancy / 100))),
      netProfit: kpi(Math.round(adr * 18 * (options.occupancy / 100))),
      reservations: kpi(Math.round(options.occupancy / 8)),
      nightsBooked: kpi(Math.round((30 * options.occupancy) / 100)),
      avgLeadTimeDays: kpi(12),
      cancellationRate: kpi(4),
      avgRating: kpi(4.8),
      repeatGuestRate: kpi(18),
      avgResponseMinutes: kpi(22),
      responseWithin24hRate: kpi(97),
    },
    trend: [],
    distributions: {
      lengthOfStay: [],
      leadTime: [],
      channelMix: [],
      guestAge: [],
      guestOrigins: [],
      partySize: [],
    },
    forward: {
      windowDays: 30,
      nightsBooked: Math.round((30 * options.occupancy) / 100),
      nightsAvailable: 30,
      occupancyOnBooks: options.occupancy,
      revenueOnBooks: Math.round(adr * 30 * (options.occupancy / 100)),
      gapNights: Array.from({ length: Math.round(30 * (1 - options.occupancy / 100)) }, (_, i) => ({
        date: `2026-12-${String(i + 1).padStart(2, '0')}`,
      })),
    },
    bookingPace: [],
    pickup: { last7Days: 2, last30Days: 6 },
    stateAssessment: {
      forwardOccupancyState30d: options.state,
      forwardOccupancyState60d: options.state,
      balanceCollectionState: options.balance ?? 'clear',
      unpaidBalanceUpcomingTotal: atRisk ? 18500 : 0,
      unpaidBalanceUpcomingCount: atRisk ? 3 : 0,
    },
    sufficiency: { sampleSize: 40, enough: true },
    publicPage: { pageViews: 420, uniqueVisitors: 310, topReferrers: [] },
  };
}
