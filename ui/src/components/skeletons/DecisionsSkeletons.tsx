import { SlidingTabsListSkeleton } from '@/components/skeletons/SlidingTabsListSkeleton';
import { Skeleton } from '@/components/ui/skeleton';

/** Decision cards while the list loads; tabs and page chrome stay mounted. */
export function DecisionsListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <ul className="space-y-3" aria-busy="true" aria-label="Loading decisions">
      {Array.from({ length: count }).map((_, i) => (
        <li key={i} className="surface-card space-y-3 p-3 sm:p-4" aria-hidden>
          <div className="flex items-start gap-3">
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex gap-1.5">
                <Skeleton className="h-5 w-14 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-4 w-3/4" />
            </div>
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-12 w-full rounded-lg" />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Skeleton className="h-11 w-full rounded-lg sm:h-10 sm:w-24" />
            <Skeleton className="h-11 w-full rounded-lg sm:h-10 sm:w-48" />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Route-level body: real tab labels, skeleton cards. */
export function DecisionsPageBodySkeleton() {
  return (
    <div className="space-y-3">
      <SlidingTabsListSkeleton
        aria-label="Loading decisions"
        items={[{ label: 'To review' }, { label: 'Done' }, { label: 'Declined' }]}
      />
      <DecisionsListSkeleton />
    </div>
  );
}
