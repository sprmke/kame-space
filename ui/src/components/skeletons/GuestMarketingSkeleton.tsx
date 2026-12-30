import { readListingFiltersOpen } from '@/lib/storage/listingFiltersOpen';

import { bottomTabBarOffsetClassName } from '@/components/mobile/BottomTabBar';
import { ContextualActionBar } from '@/components/mobile/ContextualActionBar';
import { ListingGridSkeleton } from '@/components/skeletons/ListingGridSkeleton';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** Properties / parkings / developments browse: hero + optional filters sidebar + toolbar + grid. */
export function PublicListingBrowseSkeleton() {
  const filtersOpen = readListingFiltersOpen();
  return (
    <div
      role="status"
      className="bg-background min-h-screen pb-16"
      aria-busy="true"
      aria-label="Loading listings"
    >
      <Skeleton className="h-48 w-full rounded-none sm:h-56" />
      <div className="flex min-w-0">
        {filtersOpen ? (
          <aside className="border-border hidden w-72 shrink-0 border-r p-4 lg:block">
            <div className="space-y-5">
              {['Price', 'Type', 'Bedrooms', 'Amenities', 'Sort'].map((label) => (
                <div key={label} className="space-y-2">
                  <p className="text-muted-foreground text-xs font-medium">{label}</p>
                  <Skeleton className="h-10 w-full rounded-lg" />
                  <Skeleton className="h-10 w-full rounded-lg" />
                </div>
              ))}
            </div>
          </aside>
        ) : null}
        <main className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
            <div className="flex gap-2">
              <Skeleton className="h-10 w-24 rounded-full" />
              <Skeleton className="h-10 w-24 rounded-full" />
            </div>
            <Skeleton className="h-10 w-[8.5rem] rounded-full" />
          </div>
          <div className="px-4 pb-6 sm:px-6">
            <ListingGridSkeleton
              count={6}
              columnsClassName="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3"
            />
          </div>
        </main>
      </div>
    </div>
  );
}

function FactRowSkeleton() {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <Skeleton className="mt-0.5 size-8 shrink-0 rounded-full" />
      <div className="min-w-0 space-y-1">
        <Skeleton className="h-3.5 w-16 rounded-full" />
        <Skeleton className="h-4 w-20 rounded-full" />
      </div>
    </div>
  );
}

function FactPanelSkeleton({ rows }: { rows: number }) {
  return (
    <div className="border-border bg-card @xs:grid-cols-2 @md:gap-x-6 @md:gap-y-5 @md:p-5 @2xl:grid-cols-3 grid grid-cols-1 gap-4 rounded-2xl border p-4">
      {Array.from({ length: rows }).map((_, index) => (
        <FactRowSkeleton key={index} />
      ))}
    </div>
  );
}

function AmenityRowSkeleton() {
  return (
    <div className="flex items-center gap-4">
      <Skeleton className="size-10 shrink-0 rounded-lg" />
      <Skeleton className="h-4 w-28 max-w-full rounded-full" />
    </div>
  );
}

type PropertyDetailPageSkeletonProps = {
  /** Phone reserve dock. Off in the page editor, where a fixed bar would leave the preview frame. */
  reserveBar?: boolean;
  /** Booking column: `auto` follows the listing container (`@5xl`). */
  bookingColumn?: 'auto' | 'show' | 'hide';
  /** Page editor frame: no public nav offset. */
  framed?: boolean;
};

/**
 * Public property detail. Mirrors gallery, title + type pill, stats card,
 * host card, and the check-in card with the cancellation note on the right.
 */
export function PropertyDetailPageSkeleton({
  reserveBar = true,
  bookingColumn = 'auto',
  framed = false,
}: PropertyDetailPageSkeletonProps = {}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading property"
      className={cn(
        '@container bg-background min-h-screen w-full min-w-0',
        framed ? 'pt-4' : 'public-page-top',
        !framed && bottomTabBarOffsetClassName(),
        framed && (bookingColumn === 'hide' ? 'pb-24' : 'pb-4')
      )}
    >
      <div className="@xl:px-6 @5xl:px-8 container mx-auto px-4">
        <Skeleton className="@xl:h-[400px] @3xl:h-[500px] h-[200px] w-full rounded-2xl" />
      </div>

      <div className="@xl:px-6 @5xl:px-8 @xl:py-8 container mx-auto px-4 py-5">
        <div
          className={cn(
            '@xl:gap-8 grid grid-cols-1 gap-6',
            bookingColumn !== 'hide' && '@5xl:grid-cols-3 @5xl:gap-12'
          )}
        >
          <div className={cn('min-w-0', bookingColumn !== 'hide' && '@5xl:col-span-2')}>
            <Skeleton className="mb-2 h-3 w-56 max-w-full rounded-full" />
            <div className="@xl:space-y-10 min-w-0 space-y-7">
              <div className="@xl:space-y-6 space-y-4">
                <div className="min-w-0">
                  <div className="mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                    <Skeleton className="h-7 w-48 max-w-[70%] rounded-md sm:h-8 sm:w-72" />
                    <Skeleton className="@xl:h-7 @xl:w-[4.5rem] h-5 w-16 shrink-0 rounded-full" />
                  </div>
                  <Skeleton className="h-5 w-full max-w-md rounded-full" />
                </div>

                <FactPanelSkeleton rows={7} />

                <div className="border-border bg-card @md:gap-4 @md:p-4 flex min-w-0 items-center gap-3 rounded-2xl border p-3">
                  <Skeleton className="size-11 shrink-0 rounded-full sm:size-12" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-40 max-w-[70%] rounded-full" />
                    <Skeleton className="h-3.5 w-28 max-w-[50%] rounded-full" />
                  </div>
                  <Skeleton className="h-9 w-[6.5rem] shrink-0 rounded-lg md:h-10" />
                </div>

                <div className="space-y-4">
                  <h2 className="text-foreground @xl:text-xl text-lg font-semibold">
                    About this place
                  </h2>
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full rounded-full" />
                    <Skeleton className="h-4 w-full rounded-full" />
                    <Skeleton className="h-4 w-4/5 rounded-full" />
                    <Skeleton className="h-4 w-2/3 rounded-full" />
                  </div>
                </div>
              </div>

              <div>
                <hr className="border-border @xl:mb-10 mb-7" />
                <div className="space-y-6">
                  <h2 className="text-foreground @xl:text-xl text-lg font-semibold">
                    What this place offers
                  </h2>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {Array.from({ length: 6 }).map((_, index) => (
                      <AmenityRowSkeleton key={index} />
                    ))}
                  </div>
                  <Skeleton className="h-10 w-full rounded-xl sm:w-44" />
                </div>
              </div>

              <div>
                <hr className="border-border @xl:mb-10 mb-7" />
                <div className="space-y-4">
                  <h2 className="text-foreground @xl:text-xl text-lg font-semibold">
                    Where you&apos;ll be
                  </h2>
                  <Skeleton className="h-[300px] w-full rounded-2xl sm:h-[400px]" />
                </div>
              </div>
            </div>
          </div>

          <div
            className={cn(
              'min-w-0',
              bookingColumn === 'show' && 'block',
              bookingColumn === 'hide' && 'hidden',
              bookingColumn === 'auto' && '@5xl:block hidden'
            )}
          >
            <div className="border-border bg-card overflow-hidden rounded-2xl border shadow-xl">
              <div className="border-border border-b p-6">
                <Skeleton className="h-8 w-36 rounded-md" />
              </div>
              <div className="space-y-4 p-6">
                <Skeleton className="h-[4.25rem] w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-14 w-full rounded-xl" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {reserveBar ? (
        <ContextualActionBar className="lg:hidden">
          <div className="flex w-full items-center justify-between gap-4">
            <div className="min-w-0 space-y-1.5">
              <Skeleton className="h-5 w-28 rounded-full" />
              <Skeleton className="h-3.5 w-20 rounded-full" />
            </div>
            <Skeleton className="h-11 w-28 shrink-0 rounded-full" />
          </div>
        </ContextualActionBar>
      ) : null}
    </div>
  );
}

/** Public parking detail: gallery, title/meta, description, booking card. */
export function ParkingDetailPageSkeleton() {
  return (
    <div
      role="status"
      className="@container bg-background public-page-top min-h-screen w-full min-w-0 pb-20"
      aria-busy="true"
      aria-label="Loading parking"
    >
      <div className="@xl:px-6 @5xl:px-8 container mx-auto px-4">
        <Skeleton className="@xl:h-[400px] @3xl:h-[500px] h-[280px] w-full rounded-2xl" />
      </div>

      <div className="@xl:px-6 @5xl:px-8 @xl:py-8 container mx-auto px-4 py-5">
        <Skeleton className="mb-2 h-3 w-56 max-w-full rounded-full" />
        <div className="@5xl:grid-cols-3 @5xl:gap-12 grid grid-cols-1 gap-8">
          <div className="@5xl:col-span-2 @xl:space-y-10 min-w-0 space-y-7">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <Skeleton className="h-8 w-2/3 max-w-sm rounded-lg" />
                <Skeleton className="h-5 w-24 shrink-0 rounded-full sm:h-7" />
              </div>
              <Skeleton className="h-4 w-1/3 rounded-full" />
              <FactPanelSkeleton rows={5} />
            </div>

            <hr className="border-border" />

            <div className="space-y-3">
              <Skeleton className="h-4 w-full rounded-full" />
              <Skeleton className="h-4 w-full rounded-full" />
              <Skeleton className="h-4 w-2/3 rounded-full" />
            </div>
          </div>

          <div className="@5xl:block hidden">
            <div className="border-border space-y-5 rounded-2xl border p-6 shadow-sm">
              <Skeleton className="h-7 w-32 rounded-lg" />
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-11 w-full rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Development detail: search, hero photo, overlapping identity card, then content. */
export function DevelopmentDetailPageSkeleton() {
  return (
    <div
      role="status"
      className="bg-background min-h-screen pb-10"
      aria-busy="true"
      aria-label="Loading development"
    >
      <section className="public-page-top">
        <div className="container mx-auto px-4 pb-6 pt-4 sm:px-6 lg:px-8">
          <Skeleton className="mx-auto h-14 w-full max-w-3xl rounded-full lg:h-[92px]" />
        </div>
        <div className="container relative mx-auto px-4 sm:px-6 lg:px-8">
          <Skeleton className="h-[180px] w-full rounded-2xl sm:h-[220px] lg:h-[260px]" />
          <div className="border-border bg-card relative top-[-2rem] z-10 mx-8 overflow-hidden rounded-2xl border px-5 py-5 shadow-xl sm:px-8 sm:py-6">
            <div className="space-y-2">
              <Skeleton className="h-3 w-52 max-w-full" />
              <Skeleton className="h-4 w-36 max-w-full" />
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <Skeleton className="h-7 w-2/3 max-w-sm" />
                <Skeleton className="h-5 w-24 shrink-0 rounded-full sm:h-7" />
              </div>
              <Skeleton className="h-4 w-48 max-w-full" />
            </div>
          </div>
        </div>
      </section>
      <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    </div>
  );
}

/** Marketing landing / for-hosts: centered hero, then alternating feature sections. */
/**
 * Marketing home (`MarketingHomePage`). Mirrors the real layout: rounded photo panel with a
 * bottom-left copy block over it, then the catalog heading and tab strip. The chrome (nav,
 * footer) stays mounted outside this fallback.
 */
export function PublicLandingPageSkeleton() {
  return (
    <div
      role="status"
      className="bg-background min-h-screen pb-20"
      aria-busy="true"
      aria-label="Loading page"
    >
      {/* Hero panel: same height, radius and gutters as `.public-page-top` + the real panel. */}
      <section className="public-page-top public-shell">
        <div className="bg-muted relative flex min-h-[540px] flex-col justify-end rounded-3xl sm:min-h-[580px] lg:h-[min(76svh,700px)] lg:rounded-[2rem]">
          <div className="relative z-10 p-5 pt-24 sm:p-8 lg:p-12">
            <Skeleton className="h-8 w-full max-w-[16ch] sm:h-10 lg:h-12" />
            <Skeleton className="mt-3 h-8 w-4/5 max-w-[13ch] sm:h-10 lg:h-12" />
            <Skeleton className="mt-4 h-4 w-full max-w-[34ch]" />
            <Skeleton className="mt-2 h-4 w-3/5 max-w-[30ch]" />
            <Skeleton className="mt-6 h-14 w-full max-w-3xl rounded-full lg:mt-8 lg:h-[92px]" />
          </div>
        </div>
      </section>

      {/* Catalog: heading, real tab strip, then the card grid. */}
      <section className="public-section-y public-shell">
        <Skeleton className="h-7 w-72 max-w-full sm:h-8" />
        <Skeleton className="mt-2 h-4 w-64 max-w-full" />
        <Skeleton className="mt-6 h-10 w-72 max-w-full rounded-full" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="space-y-3">
              <Skeleton className="aspect-[4/3] w-full rounded-2xl" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function GuestAccountGateSkeleton() {
  return (
    <div
      role="status"
      className="mx-auto w-full max-w-lg space-y-4 p-4"
      aria-busy="true"
      aria-label="Loading account"
    >
      <Skeleton className="mx-auto size-20 rounded-full" />
      <Skeleton className="mx-auto h-4 w-40" />
      <div className="space-y-3 pt-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-1.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PropertyChatPageSkeleton() {
  return (
    <div
      role="status"
      className="flex min-h-[50dvh] flex-col gap-3"
      aria-busy="true"
      aria-label="Loading messages"
    >
      <div className="flex items-center gap-3 border-b pb-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-48 max-w-full" />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 py-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton
            key={i}
            className={cn(
              'h-14 max-w-[85%] rounded-2xl',
              i % 2 === 0 ? 'mr-auto w-[70%]' : 'ml-auto w-[60%]'
            )}
          />
        ))}
      </div>
      <Skeleton className="h-11 w-full rounded-xl" />
    </div>
  );
}
