import { useMemo, useRef } from 'react';

import { Link, useParams } from 'react-router-dom';

import { AlertCircle, ArrowRight, Megaphone, RefreshCw } from 'lucide-react';

import { useMarketingPlan } from '@/features/dashboard/marketing/hooks/useMarketingPlan';
import { planItemStatusView } from '@/features/dashboard/marketing/lib/planner/planItemStatus';
import { formatItemTime } from '@/features/dashboard/marketing/lib/planner/plannerRange';
import { useFeatureGate } from '@/features/dashboard/plans/hooks/useFeatureGate';

import { AdminSurfaceCardHeader } from '@/components/shared/AdminSurfaceCardHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { compactStatusBadgeClasses, type SemanticBadgeVariant } from '@/lib/statusToneColors';
import { cn } from '@/lib/utils';

const MAX_TODAY_ITEMS = 3;

const TONE_BADGE_VARIANT: Record<string, SemanticBadgeVariant> = {
  neutral: 'neutral',
  positive: 'success',
  warning: 'warning',
  danger: 'danger',
};

type Props = {
  className?: string;
};

/**
 * "Marketing today" square card on the property Dashboard, beside Cash flow. Shows the next
 * items for today, or a build CTA when the host is entitled and the day is empty. Renders
 * nothing when the property has no `marketingPlanner` plan feature, matching the sibling
 * Messages/Rates cards that also self-gate on permission.
 */
export function PlannerTodayCard({ className }: Props) {
  const gate = useFeatureGate('marketingPlanner');
  const { orgSlug, propertySlug } = useParams<{ orgSlug: string; propertySlug: string }>();
  const cardRef = useRef<HTMLElement>(null);
  const query = useMarketingPlan('today');

  const items = useMemo(
    () => (query.data?.items ?? []).slice(0, MAX_TODAY_ITEMS),
    [query.data?.items]
  );

  if (!gate.allowed || gate.isLoading || !orgSlug || !propertySlug) return null;

  const href = `/org/${orgSlug}/property/${propertySlug}/marketing?plan=1&range=today`;

  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      className={cn(
        'surface-card flex min-h-0 min-w-0 flex-col overflow-hidden p-3 sm:p-4',
        'focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2',
        className
      )}
      aria-label="Marketing"
    >
      <AdminSurfaceCardHeader
        icon={Megaphone}
        title="Marketing"
        description="Today's plan"
        iconClassName="bg-muted/80"
        action={
          <Link
            to={href}
            className="text-primary hover:bg-primary/10 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold transition-colors"
          >
            Open plan
            <ArrowRight className="size-4 shrink-0" aria-hidden />
          </Link>
        }
      />

      {query.isLoading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading marketing plan">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-11 w-full rounded-xl"
              style={{ opacity: 1 - i * 0.12 }}
            />
          ))}
        </div>
      ) : query.isError && !query.data ? (
        <div className="border-border/60 flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center">
          <AlertCircle className="text-destructive size-6" aria-hidden />
          <p role="alert" className="text-foreground text-sm font-semibold">
            Could not load the plan
          </p>
          <button
            type="button"
            className="border-border bg-card text-foreground hover:bg-muted inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold"
            onClick={() => {
              /* This button unmounts while loading; keep keyboard focus on the card. */
              cardRef.current?.focus();
              void query.refetch();
            }}
          >
            <RefreshCw className="size-4" aria-hidden />
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="border-border/60 flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center">
          <Megaphone className="text-muted-foreground/70 size-6" aria-hidden />
          <p className="text-foreground text-sm font-semibold">Nothing planned for today</p>
          <p className="text-caption max-w-xs">
            Open Plan to build what to post from your booking calendar.
          </p>
        </div>
      ) : (
        <ul className="border-border/50 divide-border/50 divide-y overflow-hidden rounded-xl border">
          {items.map((item) => {
            const time = formatItemTime(item.scheduledFor);
            const view = planItemStatusView(item.status);
            const variant = TONE_BADGE_VARIANT[view.tone] ?? 'neutral';
            return (
              <li key={item.id}>
                <Link
                  to={href}
                  className="hover:bg-muted/35 flex min-h-11 items-center gap-2 px-3 py-2 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate text-sm font-medium">{item.title}</p>
                    {time ? (
                      <p className="text-muted-foreground mt-0.5 truncate text-[11px] leading-snug">
                        {time}
                      </p>
                    ) : null}
                  </div>
                  <span className={cn('normal-case', compactStatusBadgeClasses(variant))}>
                    {view.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
