import { AlertTriangle, Calendar, CircleDollarSign, Tag, TrendingUp, Wand2 } from 'lucide-react';

import { StatCard } from '@/components/shared/StatCard';
import { PRICING_HELP_COPY } from '@/features/dashboard/pricing/lib/pricingHelpCopy';
import {
  formatWeekendPremiumPercent,
  weekendPremiumPercent,
} from '@/features/dashboard/pricing/lib/weekendPremium';
import { useIsBelowLg } from '@/hooks/useMediaQuery';

import { InfoHint } from '@/components/help/InfoHint';
import { cn } from '@/lib/utils';
import { formatMoneyCompact } from '@/utils/format/currency';

type Props = {
  weekdayRate: number;
  weekendRate: number;
  /** Custom nights in the visible month, matching the grid. */
  customDatesCount: number;
  /** Down payment + security deposit: what a direct booking pays up front. */
  dueAtBooking: number;
  /** Applied Smart Pricing nights in the current view — shows a 5th card when > 0. */
  smartDatesCount?: number;
};

export function PricingStatsRow({
  weekdayRate,
  weekendRate,
  customDatesCount,
  dueAtBooking,
  smartDatesCount = 0,
}: Props) {
  const weekendPremium = weekendPremiumPercent(weekdayRate, weekendRate);
  const showSmart = smartDatesCount > 0;
  const isBelowLg = useIsBelowLg();
  // A weekend rate below the weekday rate is a data-entry mistake, not a strategy.
  const weekendIsCheaper = weekendPremium < 0;

  return (
    <div className="space-y-2">
      <section
        aria-label="Pricing summary"
        className={cn(
          'grid grid-cols-2 gap-2 sm:gap-3 lg:gap-4',
          showSmart ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
        )}
      >
        <StatCard
          density={isBelowLg ? 'compact' : 'default'}
          title="Base rate"
          value={formatMoneyCompact(weekdayRate)}
          icon={CircleDollarSign}
        />
        <StatCard
          density={isBelowLg ? 'compact' : 'default'}
          title="Weekend premium"
          value={formatWeekendPremiumPercent(weekendPremium)}
          valueClassName={weekendIsCheaper ? 'text-amber-600 dark:text-amber-400' : undefined}
          icon={TrendingUp}
          titleAdornment={
            <InfoHint
              label="Weekend premium"
              text={PRICING_HELP_COPY.weekendPremium.hint}
              variant="metric"
            />
          }
        />
        <StatCard
          density={isBelowLg ? 'compact' : 'default'}
          title="Custom dates"
          value={String(customDatesCount)}
          icon={Calendar}
          titleAdornment={
            <InfoHint
              label="Custom dates"
              text={PRICING_HELP_COPY.customDates.hint}
              variant="metric"
            />
          }
        />
        <StatCard
          density={isBelowLg ? 'compact' : 'default'}
          title="Due at booking"
          value={formatMoneyCompact(dueAtBooking)}
          icon={Tag}
          titleAdornment={
            <InfoHint
              label="Due at booking"
              text={PRICING_HELP_COPY.dueAtBooking.hint}
              variant="metric"
            />
          }
        />
        {showSmart ? (
          <StatCard
            density={isBelowLg ? 'compact' : 'default'}
            title="Smart Pricing"
            value={String(smartDatesCount)}
            icon={Wand2}
            titleAdornment={
              <InfoHint
                label="Smart Pricing"
                text={PRICING_HELP_COPY.smartPricingNights.hint}
                variant="metric"
              />
            }
          />
        ) : null}
      </section>

      {weekendIsCheaper ? (
        <p
          role="status"
          className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
          Weekend rate is lower than the weekday rate.
        </p>
      ) : null}
    </div>
  );
}
