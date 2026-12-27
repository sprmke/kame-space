import { Suspense } from 'react';

import { Outlet, useLocation } from 'react-router-dom';

import { GuestAccountSidebar } from '@/features/guest/account/components/GuestAccountSidebar';

import { GuestAccountRouteSuspenseFallback } from '@/components/skeletons/MarketingRouteFallback';
import { cn } from '@/lib/utils';

const MARKETING_HEADER_OFFSET = 'pt-[var(--public-nav-h)] lg:pt-[calc(var(--public-nav-h)+1rem)]';

/**
 * Guest account shell. Phone uses D10 bottom tabs + Account hub rows (no secondary
 * strip). Desktop keeps the sidebar, stretched to match the main column height.
 */
export function GuestAccountLayout() {
  const location = useLocation();

  return (
    <div className={cn('bg-muted/20 min-h-dvh', MARKETING_HEADER_OFFSET)}>
      {/* Same horizontal rhythm as MarketingNav (`.public-shell`). Do not add px-* here. */}
      <div className="public-shell pb-10 pt-4 sm:pb-12 md:pt-6 lg:pb-14 lg:pt-0">
        <div className="flex w-full flex-col gap-6 lg:flex-row lg:items-stretch lg:gap-8 xl:gap-10">
          <aside
            className="border-sidebar-border bg-sidebar hidden w-[260px] shrink-0 flex-col overflow-hidden rounded-2xl border shadow-sm lg:flex"
            aria-label="Account navigation"
          >
            <GuestAccountSidebar pathname={location.pathname} />
          </aside>

          <main className="flex min-w-0 flex-1 flex-col">
            <Suspense fallback={<GuestAccountRouteSuspenseFallback />}>
              <div className="flex w-full flex-1 flex-col [&>*]:flex-1">
                <Outlet />
              </div>
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  );
}
