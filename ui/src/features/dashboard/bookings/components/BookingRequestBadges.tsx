import type { BookingRow } from '@/features/dashboard/bookings/lib/types';

import { cn } from '@/lib/utils';

const BADGE_CLASS =
  'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium whitespace-nowrap';

/**
 * Open guest requests on a booking (cancellation, date change), for every bookings
 * list view: table, phone card grid, and kanban. Renders nothing when there are none.
 */
export function BookingRequestBadges({
  row,
  className,
}: {
  row: Pick<BookingRow, 'cancellation_requested_at' | 'date_change_requested_at'>;
  /** Applied to each badge (e.g. top margin in a table cell). */
  className?: string;
}) {
  return (
    <>
      {row.cancellation_requested_at ? (
        <span
          className={cn(
            BADGE_CLASS,
            'bg-amber-500/10 text-amber-700 dark:bg-amber-400/15 dark:text-amber-200',
            className
          )}
        >
          Cancellation requested
        </span>
      ) : null}
      {row.date_change_requested_at ? (
        <span
          className={cn(
            BADGE_CLASS,
            'bg-sky-500/10 text-sky-700 dark:bg-sky-400/15 dark:text-sky-200',
            className
          )}
        >
          Date change requested
        </span>
      ) : null}
    </>
  );
}

export function bookingHasOpenRequest(
  row: Pick<BookingRow, 'cancellation_requested_at' | 'date_change_requested_at'>
): boolean {
  return Boolean(row.cancellation_requested_at || row.date_change_requested_at);
}
