import { useRef } from 'react';

import { Link } from 'react-router-dom';

import { AlertCircle, ArrowRight, RefreshCw, Star } from 'lucide-react';

import { propertySectionPath } from '@/features/dashboard/org/lib/tenantPaths';

import { RatingStars } from '@/features/reviews/components/RatingStars';
import { usePropertyReviews } from '@/features/reviews/hooks/usePropertyReviews';
import {
  defaultReviewsQuery,
  formatReviewAverage,
  type ReceivedReviewItem,
} from '@/features/reviews/lib/propertyReviewsApi';

import { AdminSurfaceCardHeader } from '@/components/shared/AdminSurfaceCardHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { ATTENTION_SEVERITY_STYLES } from '@/lib/statusToneColors';
import { cn } from '@/lib/utils';

const MAX_PREVIEW = 3;

type Props = {
  orgSlug: string;
  propertySlug: string;
  className?: string;
  enabled?: boolean;
};

/**
 * Guest sentiment at a glance: average rating, reviews awaiting a response, and the latest
 * received reviews. Pairs with Marketing today in the board.
 */
export function DashboardReviewsPulseCard({
  orgSlug,
  propertySlug,
  className,
  enabled = true,
}: Props) {
  const reviewsHref = propertySectionPath(orgSlug, propertySlug, 'reviews');
  const cardRef = useRef<HTMLElement>(null);
  const query = usePropertyReviews('received', defaultReviewsQuery('received'), { enabled });

  const summary = query.data?.summary;
  const items = (query.data?.items ?? []) as ReceivedReviewItem[];
  const preview = items.slice(0, MAX_PREVIEW);
  const isLoading = enabled && query.isPending;

  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      className={cn(
        'surface-card flex min-h-0 min-w-0 flex-col overflow-hidden p-3 sm:p-4',
        'focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2',
        className
      )}
      aria-label="Reviews"
    >
      <AdminSurfaceCardHeader
        icon={Star}
        title="Reviews"
        description="Guest feedback"
        iconClassName="bg-muted/80"
        action={
          <Link
            to={reviewsHref}
            className="text-primary hover:bg-primary/10 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold transition-colors"
          >
            View
            <ArrowRight className="size-4 shrink-0" aria-hidden />
          </Link>
        }
      />

      {isLoading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading reviews">
          <Skeleton className="h-8 w-28 rounded-full" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      ) : query.isError && !query.data ? (
        <div className="border-border/60 flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center">
          <AlertCircle className="text-destructive size-6" aria-hidden />
          <p role="alert" className="text-foreground text-sm font-semibold">
            Could not load reviews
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
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            {summary && summary.count > 0 ? (
              <span className="border-border/60 bg-muted/40 text-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold">
                <RatingStars value={summary.avgOverall ?? 0} className="gap-0" />
                {formatReviewAverage(summary.avgOverall)}
              </span>
            ) : null}
            {summary && summary.dueCount > 0 ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold normal-case',
                  ATTENTION_SEVERITY_STYLES.warning.chip,
                  'text-amber-900 dark:text-amber-100'
                )}
              >
                {summary.dueCount} to write
              </span>
            ) : null}
          </div>

          {preview.length === 0 ? (
            <div className="border-border/60 flex flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-4 py-6 text-center">
              <Star className="text-muted-foreground/70 size-6" aria-hidden />
              <p className="text-foreground text-sm font-semibold">No reviews yet</p>
            </div>
          ) : (
            <ul className="border-border/50 divide-border/50 divide-y overflow-hidden rounded-xl border">
              {preview.map((review) => (
                <li key={review.id}>
                  <Link
                    to={reviewsHref}
                    className="hover:bg-muted/35 flex min-h-11 items-center gap-2 px-3 py-2 transition-colors"
                  >
                    <RatingStars value={review.starRating} className="shrink-0 gap-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-foreground truncate text-sm font-medium">
                        {review.guestName || 'Guest'}
                      </p>
                      {review.reviewText ? (
                        <p className="text-muted-foreground mt-0.5 truncate text-[11px] leading-snug">
                          {review.reviewText}
                        </p>
                      ) : null}
                    </div>
                    {!review.responseText ? (
                      <span className="bg-muted/70 text-muted-foreground shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold">
                        Reply
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
