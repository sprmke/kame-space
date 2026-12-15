import type { ReactNode } from 'react';

import { AdminPageHeader } from '@/features/dashboard/bookings/components/AdminPageHeader';

import { MobilePageStack } from '@/components/mobile/FloatingPanel';
import { HeroTenantScope } from '@/components/mobile/HeroTenantScope';
import { useAdminNativeChrome } from '@/components/mobile/native/AdminNativeChromeContext';
import { AppBar } from '@/components/mobile/native/AppBar';
import { useIsBelowLg } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';

type AdminMobilePageProps = {
  title: string;
  subtitle?: string;
  titleId?: string;
  /** Optional plan/status pill next to the title (e.g. `<TierBadge>`). */
  badge?: ReactNode;
  /** Optional helper control rendered immediately after the title. */
  titleHint?: ReactNode;
  heroTrailing?: ReactNode;
  overlap?: ReactNode;
  /** Compact sticky row — defaults to overlap when omitted. Kept for call-site compat. */
  stickyPrimary?: ReactNode;
  /** Secondary sticky controls — kept for call-site compat. */
  stickyMore?: ReactNode;
  stickyMoreActiveCount?: number;
  stickyMoreAriaLabel?: string;
  desktopActions?: ReactNode;
  desktopActionsClassName?: string;
  /** Optional chrome-free action row rendered above the phone content (e.g. super-admin filters). */
  mobileActions?: ReactNode;
  superAdmin?: boolean;
  dense?: boolean;
  /**
   * When true on phone, skip the root AppBar and content sheet so a nested
   * detail surface (e.g. inbox thread) can own the chrome.
   */
  hideMobileChrome?: boolean;
  className?: string;
  children: ReactNode;
};

/**
 * Native mobile page shell (v3). Phone uses the brand `AppBar` + content sheet;
 * desktop keeps `AdminPageHeader`.
 */
export function AdminMobilePage({
  title,
  subtitle,
  titleId,
  badge,
  titleHint,
  heroTrailing,
  overlap,
  stickyPrimary: _stickyPrimary,
  stickyMore: _stickyMore,
  stickyMoreActiveCount: _stickyMoreActiveCount,
  stickyMoreAriaLabel: _stickyMoreAriaLabel,
  desktopActions,
  desktopActionsClassName,
  mobileActions,
  superAdmin = false,
  dense = false,
  hideMobileChrome = false,
  className,
  children,
}: AdminMobilePageProps) {
  const isMobileLayout = useIsBelowLg();
  const { onAskKame, hideKame, askKameLabelled } = useAdminNativeChrome();
  const showMobileChrome = isMobileLayout && !hideMobileChrome;

  if (!isMobileLayout) {
    return (
      <div data-admin-mobile-page className={cn('flex min-h-0 w-full flex-1 flex-col')}>
        <div className={cn('bg-canvas relative z-0 flex min-h-0 min-w-0 flex-1 flex-col')}>
          <MobilePageStack dense={dense} className={cn('min-h-0 flex-1 px-4 md:px-6', className)}>
            <div className="hidden shrink-0 lg:block">
              <AdminPageHeader
                id={titleId}
                variant="compact"
                card={false}
                title={title}
                subtitle={subtitle}
                badge={badge}
                titleHint={titleHint}
                actions={desktopActions}
                actionsClassName={desktopActionsClassName}
              />
            </div>
            {mobileActions ? (
              <div className="flex flex-wrap items-center gap-2 lg:hidden">{mobileActions}</div>
            ) : null}
            {children}
          </MobilePageStack>
        </div>
      </div>
    );
  }

  // Phone / tablet: keep one stable wrapper tree so toggling `hideMobileChrome`
  // (e.g. inbox thread open/close) changes styling and AppBar only, never the
  // component type above `children` (which would reset drafts and local state).
  return (
    <div data-admin-mobile-page className={cn('flex min-h-0 w-full flex-1 flex-col')}>
      {showMobileChrome ? (
        <AppBar
          variant="root"
          title={title}
          titleId={titleId}
          scopeSlot={<HeroTenantScope superAdmin={superAdmin} />}
          trailing={heroTrailing}
          onAskKame={onAskKame}
          hideKame={hideKame || superAdmin}
          askKameLabelled={askKameLabelled}
        />
      ) : null}

      <div
        className={cn(
          'bg-canvas relative z-0 flex min-h-0 min-w-0 flex-1 flex-col',
          showMobileChrome &&
            'bg-card rounded-native-sheet z-[1] -mt-4 min-h-[50vh] px-4 pb-6 pt-4',
          className
        )}
      >
        {showMobileChrome && (badge || titleHint) ? (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {badge}
            {titleHint}
          </div>
        ) : null}
        {showMobileChrome && mobileActions ? (
          <div className="mb-3 flex flex-wrap items-center gap-2">{mobileActions}</div>
        ) : null}
        {showMobileChrome && overlap ? (
          <div className="bg-card/95 sticky top-0 z-10 -mx-4 mb-3 px-4 pb-2 pt-1 backdrop-blur-sm">
            {overlap}
          </div>
        ) : null}
        <MobilePageStack dense={dense} className="min-h-0 flex-1">
          {!showMobileChrome && mobileActions ? (
            <div className="flex flex-wrap items-center gap-2 pt-3">{mobileActions}</div>
          ) : null}
          {children}
        </MobilePageStack>
      </div>
    </div>
  );
}
