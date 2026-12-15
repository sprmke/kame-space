import type { CSSProperties } from 'react';

import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BedDouble,
  Bell,
  Building2,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Clock3,
  DollarSign,
  FileText,
  HelpCircle,
  Layers,
  LayoutGrid,
  ListChecks,
  Mail,
  Megaphone,
  MessageSquare,
  PencilLine,
  Percent,
  PieChart,
  Quote,
  Receipt,
  Reply,
  Shield,
  ShieldCheck,
  Star,
  UserCheck,
  TrendingUp,
  Users,
  Wallet,
  Wrench,
  CalendarRange,
} from 'lucide-react';

import {
  AdminDataTable,
  AdminTableActionsTh,
  AdminTableHeadRow,
  AdminTableTh,
  adminTableCell,
} from '@/features/dashboard/bookings/components/AdminDataTable';
import { AdminMetricCardSkeleton } from '@/features/dashboard/bookings/components/AdminMetricCard';

import { AppLoader } from '@/components/branding/AppLoader';
import { FloatingToolbar } from '@/components/mobile/FloatingPanel';
import {
  PlansTabsListSkeleton,
  SlidingTabsListSkeleton,
} from '@/components/skeletons/SlidingTabsListSkeleton';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

import type { LucideIcon } from 'lucide-react';

export function AdminPageHeaderSkeleton({
  compact = false,
  card,
  actions = 0,
  badge = false,
  title,
  subtitle,
}: {
  compact?: boolean;
  /** Wrap in surface card. Defaults to true for `compact`. */
  card?: boolean;
  /** Number of trailing action placeholders to reserve (0 = none). */
  actions?: number;
  /** Reserve the pill beside the title (plan/status badges). */
  badge?: boolean;
  /** Fixed page title — render it immediately. */
  title?: string;
  /** Fixed page subtitle — render it immediately. */
  subtitle?: string;
}) {
  const useCard = card ?? compact;

  const content = (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between',
        compact && 'sm:items-center'
      )}
    >
      <div className="min-w-0 space-y-2">
        <div className="flex items-center gap-2">
          {title ? (
            <h1 className="text-admin-page-title">{title}</h1>
          ) : (
            <Skeleton className="h-6 w-32 sm:h-7 sm:w-36" />
          )}
          {badge ? <Skeleton className="h-5 w-14 shrink-0 rounded-full" /> : null}
        </div>
        {subtitle ? (
          <p className="text-admin-page-subtitle max-sm:line-clamp-2">{subtitle}</p>
        ) : (
          <Skeleton className="h-4 w-full max-w-md" />
        )}
      </div>
      {actions > 0 ? (
        <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          {Array.from({ length: actions }).map((_, index) => (
            <Skeleton key={index} className="h-11 w-full rounded-lg sm:h-9 sm:w-28" />
          ))}
        </div>
      ) : null}
    </div>
  );

  if (!useCard) {
    return content;
  }

  return <section className="mb-3 w-full">{content}</section>;
}

/** Matches AdminSectionNavLayout's shape: desktop sidebar nav (Card + section list) beside
 * Card-per-section main content; sidebar hidden below `lg` like the real layout. */
export function AppSettingsNavLayoutSkeleton({
  navCount = 9,
  navLabels,
  cardCount = 3,
}: {
  /** Number of sidebar section rows (match the page's `sections` / `sectionGroups`). */
  navCount?: number;
  /** Fixed section labels — render them immediately instead of bars. */
  navLabels?: string[];
  cardCount?: number;
} = {}) {
  return (
    <div
      role="status"
      className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row lg:gap-8 xl:gap-10"
      aria-busy="true"
      aria-label="Loading settings"
    >
      <div className="hidden w-56 shrink-0 lg:block">
        <div className="border-border/50 bg-card space-y-1 rounded-xl border p-2">
          {Array.from({ length: navLabels ? navLabels.length : navCount }).map((_, i) => (
            <div key={i} className="flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2.5">
              <Skeleton className="size-4 shrink-0 rounded" />
              {navLabels?.[i] ? (
                <span className="text-foreground truncate text-sm font-medium">{navLabels[i]}</span>
              ) : (
                <Skeleton className="h-3 max-w-[7rem] flex-1" />
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mx-auto w-full min-w-0 max-w-4xl flex-1 space-y-6">
        {Array.from({ length: cardCount }).map((_, i) => (
          <div
            key={i}
            className="border-border/50 bg-card rounded-xl border p-6"
            style={{ opacity: 1 - i * 0.08 }}
          >
            <div className="mb-6 space-y-1.5">
              <div className="flex items-center gap-2">
                <Skeleton className="size-5 shrink-0 rounded" />
                <Skeleton className="h-5 w-40" />
              </div>
              <Skeleton className="h-3.5 w-full max-w-sm" />
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-11 w-full rounded-xl" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-11 w-full rounded-xl" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Full-page variant of {@link AppSettingsNavLayoutSkeleton} — adds a fake page header for
 * callers that return the skeleton before rendering their own AdminMobilePage/title (e.g.
 * PropertySettingsCard, ParkingSettingsCard, DevelopmentSettingsCard). Callers whose real title
 * is already on screen while only the section content loads (e.g. OrgSettingsPage) should use
 * {@link AppSettingsNavLayoutSkeleton} directly instead, to avoid a duplicate header. */
export function AppSettingsCardSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 sm:gap-4">
      <AdminPageHeaderSkeleton compact />
      <AppSettingsNavLayoutSkeleton />
    </div>
  );
}

function DetailCardSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="bg-card shadow-card overflow-hidden rounded-xl border">
      <div className="border-border/70 bg-muted/25 flex items-center gap-2.5 border-b px-4 py-3.5 sm:px-5">
        <Skeleton className="icon-well-sm !size-8 shrink-0 !rounded-lg sm:!size-9" />
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="divide-border/60 divide-y px-4 pb-4 pt-2 sm:px-5 sm:pb-5 sm:pt-2.5">
        {Array.from({ length: lines }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-3 py-2.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function BookingDetailPageSkeleton() {
  return (
    <div role="status" className="space-y-4" aria-busy="true" aria-label="Loading booking">
      <Skeleton className="h-3 w-28" />

      {/* Phone summary card (BookingDetailMobileSummary) */}
      <section className="surface-card border-border/80 space-y-3 rounded-2xl border p-3 sm:p-4 md:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-5 w-40 max-w-full" />
          <Skeleton className="h-5 w-20 rounded-md" />
          <Skeleton className="h-4 w-14 rounded-md" />
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-3 w-24" />
        </div>
        <Skeleton className="h-11 w-full rounded-lg" />
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-11 flex-1 rounded-lg" />
          <Skeleton className="h-11 flex-1 rounded-lg" />
        </div>
      </section>

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:gap-5 lg:gap-6">
        <div className="order-3 min-w-0 flex-1 md:order-none">
          <div className="border-border/80 bg-card min-w-0 overflow-hidden rounded-2xl border">
            <div className="border-border/70 bg-muted/25 border-b px-4 py-3.5 sm:px-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-5">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Skeleton className="h-6 w-40 max-w-full" />
                    <Skeleton className="h-5 w-16 rounded-md" />
                    <Skeleton className="h-5 w-14 rounded-md" />
                  </div>
                  <Skeleton className="h-3 w-52 max-w-full" />
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Skeleton className="h-11 w-32 rounded-lg lg:h-9" />
                  <Skeleton className="size-11 shrink-0 rounded-lg lg:size-9" />
                </div>
              </div>
            </div>
            <div className="min-w-0 space-y-4 px-3 py-4 sm:px-5 sm:py-5">
              <div className="flex flex-wrap gap-1.5">
                {['Stay', 'Guests', 'Parking', 'Pets', 'Pricing', 'Files', 'Activity'].map(
                  (label) => (
                    <span
                      key={label}
                      className="text-muted-foreground inline-flex h-8 shrink-0 items-center rounded-lg px-2.5 text-[13px] font-medium"
                    >
                      {label}
                    </span>
                  )
                )}
              </div>
              <DetailCardSkeleton lines={4} />
              <DetailCardSkeleton lines={2} />
              <DetailCardSkeleton lines={5} />
              <DetailCardSkeleton lines={4} />
            </div>
          </div>
        </div>

        <aside className="order-2 w-full md:order-none md:w-[min(100%,20rem)] md:shrink-0 lg:sticky lg:top-5 lg:w-[min(100%,24rem)] lg:self-start xl:w-[27rem]">
          <div className="border-border bg-card flex flex-col overflow-hidden rounded-xl border shadow-sm">
            <div className="border-separator shrink-0 border-b px-4 py-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Skeleton className="h-2.5 w-16" />
                <Skeleton className="h-5 w-20 rounded-md" />
              </div>
            </div>
            <div className="border-separator flex gap-1 border-b p-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-8 flex-1 rounded-md" />
              ))}
            </div>
            <div className="space-y-3 p-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="flex items-center gap-2">
                  <Skeleton className="size-6 shrink-0 rounded-full" />
                  <Skeleton className="h-3 flex-1" style={{ maxWidth: `${100 - index * 8}%` }} />
                </div>
              ))}
            </div>
            <div className="border-separator border-t p-4">
              <Skeleton className="h-11 w-full rounded-lg" />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function ParkingDetailFieldSkeleton() {
  return (
    <div className="border-border/60 bg-muted/20 flex gap-3 rounded-xl border p-3.5">
      <Skeleton className="mt-0.5 size-4 shrink-0 rounded" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <Skeleton className="h-2.5 w-12" />
        <Skeleton className="h-3.5 w-24 max-w-full" />
      </div>
    </div>
  );
}

export function ParkingBookingDetailPageSkeleton() {
  return (
    <div role="status" className="space-y-4" aria-busy="true" aria-label="Loading parking booking">
      <div className="flex flex-wrap gap-2 lg:hidden">
        <Skeleton className="h-11 w-28 rounded-lg" />
        <Skeleton className="h-11 w-24 rounded-lg" />
      </div>
      <div className="surface-card space-y-5 p-4 sm:p-4 md:p-5">
        <Skeleton className="h-5 w-20 rounded-md" />
        <div className="border-border/80 bg-muted/30 flex gap-3 rounded-xl border p-4 sm:p-5">
          <Skeleton className="size-10 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-40 max-w-full" />
            <Skeleton className="h-3 w-32 max-w-full" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <ParkingDetailFieldSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * List toolbar inside `FloatingToolbar` (Bookings, org Properties / Parkings / Analytics).
 * Phone: search + refine button, then view segments. Desktop: filters · search · per-page · view.
 */
export function AdminListToolbarSkeleton({ sort = false }: { sort?: boolean } = {}) {
  return (
    <FloatingToolbar>
      <div className="space-y-2.5 lg:hidden" aria-hidden>
        <div className="flex items-center gap-2">
          <Skeleton className="h-11 min-w-0 flex-1 rounded-2xl sm:h-10 sm:rounded-xl" />
          <Skeleton className="size-11 shrink-0 rounded-xl" />
        </div>
        <Skeleton className="h-8 w-full rounded-lg" />
      </div>
      <div className="hidden w-full min-w-0 items-center gap-2 lg:flex" aria-hidden>
        <Skeleton className="h-11 w-[9.5rem] shrink-0 rounded-lg" />
        <Skeleton className="h-11 w-24 shrink-0 rounded-lg" />
        <Skeleton className="h-11 min-w-0 flex-1 rounded-lg" />
        {sort ? <Skeleton className="h-11 w-28 shrink-0 rounded-lg" /> : null}
        <Skeleton className="h-11 w-16 shrink-0 rounded-xl" />
        <Skeleton className="h-11 w-24 shrink-0 rounded-lg" />
      </div>
    </FloatingToolbar>
  );
}

/** Bookings list table — same `AdminDataTable` columns as `BookingTable`. */
export function BookingsTableSkeleton({ showProperty = false }: { showProperty?: boolean } = {}) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading bookings">
      <AdminDataTable minWidth={560}>
        <AdminTableHeadRow>
          <AdminTableTh className="pl-4 pr-3 sm:pl-5">Status</AdminTableTh>
          {showProperty ? (
            <AdminTableTh className="hidden px-3 sm:table-cell sm:px-4">Listing</AdminTableTh>
          ) : null}
          <AdminTableTh className="px-3 sm:px-4">Guest</AdminTableTh>
          <AdminTableTh className="px-3 sm:px-4">Stay</AdminTableTh>
          <AdminTableTh className="hidden px-3 sm:px-4 md:table-cell">Pax</AdminTableTh>
          <AdminTableTh className="hidden px-3 sm:table-cell sm:px-4">Flags</AdminTableTh>
          <AdminTableTh className="hidden px-3 sm:px-4 lg:table-cell">Amount</AdminTableTh>
          <AdminTableActionsTh />
        </AdminTableHeadRow>
        <tbody>
          {Array.from({ length: 7 }).map((_, i) => (
            <tr
              key={i}
              className={i > 0 ? 'border-separator border-t' : undefined}
              style={{ opacity: 1 - i * 0.08 }}
            >
              <td className={adminTableCell.status}>
                <Skeleton className="h-5 w-20 rounded-md" />
              </td>
              {showProperty ? (
                <td className={cn('hidden sm:table-cell', adminTableCell.body)}>
                  <Skeleton className="h-3.5 w-24 max-w-full" />
                </td>
              ) : null}
              <td className={adminTableCell.body}>
                <div className="flex min-w-0 items-center gap-3">
                  <Skeleton className="size-9 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-32 max-w-full" />
                    <Skeleton className="h-2.5 w-40 max-w-full" />
                  </div>
                </div>
              </td>
              <td className={adminTableCell.body}>
                <div className="space-y-1.5">
                  <Skeleton className="h-3 w-28 max-w-full" />
                  <Skeleton className="h-2.5 w-16" />
                </div>
              </td>
              <td className={cn('hidden md:table-cell', adminTableCell.money)}>
                <Skeleton className="h-3 w-8" />
              </td>
              <td className={cn('hidden sm:table-cell', adminTableCell.body)}>
                <div className="flex gap-1.5">
                  <Skeleton className="size-7 rounded-md" />
                </div>
              </td>
              <td className={cn('hidden lg:table-cell', adminTableCell.money)}>
                <Skeleton className="h-3 w-14" />
              </td>
              <td className={adminTableCell.action}>
                <Skeleton className="ml-auto size-9 rounded-lg" />
              </td>
            </tr>
          ))}
        </tbody>
      </AdminDataTable>
    </div>
  );
}

export function BookingsCardGridSkeleton() {
  return (
    <div
      role="status"
      className="native-stagger grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-3.5 lg:grid-cols-3 lg:gap-4 xl:grid-cols-4"
      aria-busy="true"
      aria-label="Loading bookings"
    >
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="surface-card overflow-hidden" style={{ opacity: 1 - i * 0.06 }}>
          {/* Phone list skeleton */}
          <div className="flex items-start gap-3.5 p-4 sm:hidden">
            <Skeleton className="size-12 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-5 w-20 rounded-md" />
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
          {/* sm+ card skeleton */}
          <div className="hidden sm:block">
            <div className="space-y-4 p-4 pb-3">
              <Skeleton className="h-5 w-20 rounded-md" />
              <div className="flex items-center gap-3">
                <Skeleton className="size-12 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-3/4" />
                </div>
              </div>
            </div>
            <div className="space-y-2 px-4 pb-3">
              <Skeleton className="h-2.5 w-10" />
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <div className="border-separator bg-muted/20 dark:bg-muted/30 flex items-center justify-between gap-2 border-t px-4 py-3">
              <Skeleton className="size-7 rounded-md" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

const FINANCE_KPI_CARDS = [
  {
    title: 'Net Profit',
    icon: Wallet,
    showTrend: true,
    hasHint: true,
    iconClassName: 'text-blue-600 dark:text-blue-400',
    iconBgClassName: 'bg-blue-100 dark:bg-blue-900/30',
  },
  {
    title: 'Total Income',
    icon: ArrowUpRight,
    showTrend: true,
    hasHint: true,
    iconClassName: 'text-emerald-600 dark:text-emerald-400',
    iconBgClassName: 'bg-emerald-100 dark:bg-emerald-900/30',
  },
  {
    title: 'Total Expenses',
    icon: ArrowDownRight,
    showTrend: true,
    hasHint: true,
    iconClassName: 'text-red-600 dark:text-red-400',
    iconBgClassName: 'bg-red-100 dark:bg-red-900/30',
  },
  {
    title: 'Pending Payments',
    icon: Clock,
    showTrend: false,
    hasHint: true,
    iconClassName: 'text-amber-600 dark:text-amber-400',
    iconBgClassName: 'bg-amber-100 dark:bg-amber-900/30',
  },
] as const;

function FinanceKpiGridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 lg:gap-4">
      {FINANCE_KPI_CARDS.map((card, i) => (
        <AdminMetricCardSkeleton
          key={card.title}
          title={card.title}
          icon={card.icon}
          iconClassName={card.iconClassName}
          iconBgClassName={card.iconBgClassName}
          showTrend={card.showTrend}
          changeLabel="vs last period"
          titleAdornment={
            card.hasHint ? <span aria-hidden className="h-4 w-6 shrink-0" /> : undefined
          }
          style={{ opacity: 1 - i * 0.05 } as CSSProperties}
        />
      ))}
    </div>
  );
}

export function FinanceOverviewSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading finance overview">
      <FinanceKpiGridSkeleton />
    </div>
  );
}

const MAINTENANCE_KPI_CARDS = [
  { title: 'Total', icon: ListChecks, hasHint: false },
  { title: 'Completed', icon: CheckCircle2, hasHint: false },
  { title: 'Pending', icon: Clock3, hasHint: true },
  { title: 'Telegram enabled', icon: Bell, hasHint: true },
] as const;

export function MaintenanceOverviewSkeleton() {
  return (
    <div
      role="status"
      className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 lg:gap-4"
      aria-busy="true"
      aria-label="Loading maintenance overview"
    >
      {MAINTENANCE_KPI_CARDS.map((card, i) => (
        <AdminMetricCardSkeleton
          key={card.title}
          title={card.title}
          icon={card.icon}
          titleAdornment={
            card.hasHint ? <span aria-hidden className="h-4 w-6 shrink-0" /> : undefined
          }
          style={{ opacity: 1 - i * 0.05 } as CSSProperties}
        />
      ))}
    </div>
  );
}

/** Org Plans default view: summary card, Plans | Billing | Compare | FAQs tabs, then
 * the Plans tab's tier rail (Choose your plan). */
export function PlansPageSkeleton() {
  return (
    <div
      role="status"
      className="flex min-w-0 flex-col gap-4 sm:gap-5"
      aria-busy="true"
      aria-label="Loading plans"
    >
      <div className="surface-card flex min-w-0 items-center justify-between gap-3 p-3 sm:gap-4 sm:p-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Skeleton className="size-9 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-5 w-14 rounded-md" />
            </div>
            <Skeleton className="h-5 w-24 sm:h-6" />
            <Skeleton className="h-3 w-44 max-w-full" />
          </div>
        </div>
        <Skeleton className="h-11 w-20 shrink-0 rounded-md sm:w-44" />
      </div>

      <div className="min-w-0">
        <PlansTabsListSkeleton
          items={[
            { label: 'Plans', icon: LayoutGrid },
            { label: 'Billing', icon: Receipt },
            { label: 'Compare', icon: FileText },
            { label: 'FAQs', icon: HelpCircle },
          ]}
        />

        <div className="surface-card mt-3 p-4 md:p-5">
          <h2 className="text-foreground mb-3 text-base font-semibold tracking-tight sm:mb-4 sm:text-lg">
            Choose your plan
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="border-border/60 flex flex-col gap-3 rounded-xl border p-4"
                style={{ opacity: 1 - i * 0.08 }}
              >
                <div className="flex items-center gap-2.5">
                  <Skeleton className="size-9 shrink-0 rounded-xl" />
                  <Skeleton className="h-4 w-24" />
                </div>
                <Skeleton className="h-7 w-28" />
                <div className="space-y-2">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-40 max-w-full" />
                  <Skeleton className="h-3 w-32 max-w-full" />
                </div>
                <Skeleton className="mt-auto h-10 w-full rounded-md" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function FinanceStaysCardGridSkeleton() {
  return (
    <div
      role="status"
      className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4"
      aria-busy="true"
      aria-label="Loading stays"
    >
      {Array.from({ length: 8 }).map((_, i) => (
        <div
          key={i}
          className="border-border/50 bg-card flex min-h-[11.5rem] flex-col overflow-hidden rounded-xl border"
          style={{ opacity: 1 - i * 0.06 }}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-2 px-3.5 pt-3.5 sm:px-4 sm:pt-4">
            <div className="flex items-start justify-between gap-2">
              <Skeleton className="size-8 shrink-0 rounded-lg" />
              <Skeleton className="h-4 w-16 rounded-md" />
            </div>
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="mt-auto h-3 w-2/3" />
          </div>
          <div className="border-separator bg-muted/20 dark:bg-muted/30 mt-3 flex items-center justify-between gap-2 border-t px-3.5 py-2.5 sm:px-4">
            <Skeleton className="h-4 w-16" />
            <div className="flex gap-1">
              <Skeleton className="size-7 rounded-md" />
              <Skeleton className="size-7 rounded-md" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Finance ledger table — same `AdminDataTable` columns as `FinanceLedgerTable`
 * (Date+icon | Description | Category(md) | Status | Amount | Actions).
 */
export function FinanceStaysTableSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading transactions">
      <AdminDataTable minWidth={640}>
        <AdminTableHeadRow>
          <AdminTableTh className="pl-4 pr-3 sm:pl-5">Date</AdminTableTh>
          <AdminTableTh className="px-3 sm:px-4">Description</AdminTableTh>
          <AdminTableTh className="hidden px-3 sm:px-4 md:table-cell">Category</AdminTableTh>
          <AdminTableTh className="px-3 sm:px-4">Status</AdminTableTh>
          <AdminTableTh className="px-3 sm:px-4">Amount</AdminTableTh>
          <AdminTableActionsTh />
        </AdminTableHeadRow>
        <tbody>
          {Array.from({ length: 6 }).map((_, i) => (
            <tr
              key={i}
              className={i > 0 ? 'border-separator border-t' : undefined}
              style={{ opacity: 1 - i * 0.08 }}
            >
              <td className={adminTableCell.status}>
                <div className="flex items-center gap-3">
                  <Skeleton className="size-9 shrink-0 rounded-lg" />
                  <Skeleton className="h-3.5 w-24 max-w-full" />
                </div>
              </td>
              <td className={adminTableCell.body}>
                <div className="max-w-[240px] space-y-1.5">
                  <Skeleton className="h-3.5 w-40 max-w-full" />
                  <Skeleton className="h-2.5 w-28 max-w-full" />
                </div>
              </td>
              <td className={cn('hidden md:table-cell', adminTableCell.body)}>
                <Skeleton className="h-3 w-16" />
              </td>
              <td className={adminTableCell.body}>
                <Skeleton className="h-5 w-20 rounded-full" />
              </td>
              <td className={adminTableCell.money}>
                <Skeleton className="h-3.5 w-20" />
              </td>
              <td className={adminTableCell.action}>
                <Skeleton className="ml-auto size-8 rounded-lg" />
              </td>
            </tr>
          ))}
        </tbody>
      </AdminDataTable>
    </div>
  );
}

/**
 * Maintenance reminders table — same columns as `MaintenanceRemindersTab`
 * (Date | Label | Category(md) | Status(md, optional) | Notes(sm) | Actions).
 */
export function FinanceOperatingTabSkeleton({
  showStatus = false,
}: {
  showStatus?: boolean;
} = {}) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading reminders">
      <AdminDataTable minWidth={showStatus ? 560 : 480}>
        <AdminTableHeadRow>
          <AdminTableTh className="pl-4 pr-3 sm:pl-5">Date</AdminTableTh>
          <AdminTableTh className="px-3 sm:px-4">Label</AdminTableTh>
          <AdminTableTh className="hidden md:table-cell">Category</AdminTableTh>
          {showStatus ? <AdminTableTh className="hidden md:table-cell">Status</AdminTableTh> : null}
          <AdminTableTh className="hidden sm:table-cell">Notes</AdminTableTh>
          <AdminTableActionsTh />
        </AdminTableHeadRow>
        <tbody>
          {Array.from({ length: 6 }).map((_, i) => (
            <tr
              key={i}
              className={i > 0 ? 'border-separator border-t' : undefined}
              style={{ opacity: 1 - i * 0.08 }}
            >
              <td className={adminTableCell.status}>
                <Skeleton className="h-3.5 w-20" />
              </td>
              <td className={adminTableCell.body}>
                <Skeleton className="h-3.5 w-40 max-w-full" />
              </td>
              <td className={cn('hidden md:table-cell', adminTableCell.body)}>
                <Skeleton className="h-3 w-16" />
              </td>
              {showStatus ? (
                <td className={cn('hidden md:table-cell', adminTableCell.body)}>
                  <Skeleton className="h-5 w-16 rounded-full" />
                </td>
              ) : null}
              <td className={cn('hidden sm:table-cell', adminTableCell.body)}>
                <Skeleton className="h-3 w-28 max-w-full" />
              </td>
              <td className={adminTableCell.action}>
                <Skeleton className="ml-auto size-8 rounded-lg" />
              </td>
            </tr>
          ))}
        </tbody>
      </AdminDataTable>
    </div>
  );
}

export function BookingsCalendarSkeleton({
  gridOnly = false,
  compact = false,
}: {
  gridOnly?: boolean;
  compact?: boolean;
} = {}) {
  const cellClass = compact
    ? 'h-[3rem] w-full self-start'
    : 'aspect-square min-h-[4.5rem] w-full self-start';
  const gridPad = compact ? 'p-1.5 sm:p-2' : 'p-2 sm:p-3';

  const grid = (
    <div
      className={
        gridOnly
          ? 'overflow-hidden'
          : 'border-border/50 bg-card overflow-hidden rounded-xl border shadow-sm lg:col-span-2 dark:shadow-none'
      }
    >
      {!gridOnly || !compact ? (
        <div className="border-separator bg-muted/30 flex items-center justify-between border-b px-3 py-3 sm:px-4">
          <Skeleton className="h-4 w-28" />
          <div className="flex gap-1">
            <Skeleton className="size-9 rounded-lg" />
            <Skeleton className="h-9 w-14 rounded-lg" />
            <Skeleton className="size-9 rounded-lg" />
          </div>
        </div>
      ) : null}
      <div className={gridPad}>
        <div className="border-border/50 overflow-hidden rounded-lg border">
          <div className="bg-border/40 grid grid-cols-7 gap-px border-b">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={`dow-${i}`} className="mx-auto my-2 h-3 w-6 rounded-full" />
            ))}
          </div>
          <div className="flex flex-col">
            {Array.from({ length: 5 }).map((_, week) => (
              <div
                key={`week-${week}`}
                className="bg-border/40 border-border/40 grid grid-cols-7 gap-px border-t first:border-t-0"
              >
                {Array.from({ length: 7 }).map((_, day) => (
                  <Skeleton key={`day-${week}-${day}`} className={cn(cellClass, 'rounded-none')} />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  if (gridOnly) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading calendar">
        {grid}
      </div>
    );
  }

  return (
    <div
      role="status"
      className="grid gap-3 sm:gap-4 lg:grid-cols-3"
      aria-busy="true"
      aria-label="Loading calendar"
    >
      {grid}
      <div className="border-border/50 bg-card overflow-hidden rounded-xl border shadow-sm dark:shadow-none">
        <div className="border-separator bg-muted/30 border-b px-4 py-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-1.5 h-3 w-32" />
        </div>
        <div className="flex flex-col items-center justify-center gap-2 px-4 py-10">
          <Skeleton className="size-9 rounded-full" />
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3 w-48 max-w-full" />
        </div>
      </div>
    </div>
  );
}

type DashboardCardHeaderAction = 'toggle' | 'view' | 'badge' | 'segment';

function DashboardChartCardHeaderSkeleton({
  action,
  title,
  icon: Icon,
  description,
  titleWidthClass = 'w-28',
  descriptionWidthClass = 'w-40',
}: {
  action?: DashboardCardHeaderAction;
  /** Fixed card title — render it immediately. */
  title?: string;
  /** Fixed card icon — render the real icon well. */
  icon?: LucideIcon;
  /** Fixed supporting line (dynamic range text stays a skeleton bar). */
  description?: string;
  titleWidthClass?: string;
  descriptionWidthClass?: string;
}) {
  return (
    <div className="mb-2.5 flex flex-col gap-2 sm:mb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        {Icon ? (
          <div className="icon-well-sm bg-muted/80 inline-flex !size-8 shrink-0 items-center justify-center !rounded-lg lg:!size-10 lg:!rounded-xl">
            <Icon className="text-muted-foreground size-4 lg:size-5" aria-hidden />
          </div>
        ) : (
          <Skeleton className="icon-well-sm !size-8 shrink-0 !rounded-lg lg:!size-10 lg:!rounded-xl" />
        )}
        <div className="min-w-0 space-y-1">
          {title ? (
            <p className="text-card-title">{title}</p>
          ) : (
            <Skeleton className={cn('h-4 lg:h-5', titleWidthClass)} />
          )}
          {description ? (
            <p className="text-muted-foreground mt-1 hidden text-xs leading-snug lg:block">
              {description}
            </p>
          ) : (
            <Skeleton className={cn('hidden h-3 max-w-full lg:block', descriptionWidthClass)} />
          )}
        </div>
      </div>
      {action === 'toggle' ? (
        <Skeleton className="h-9 w-[7.25rem] shrink-0 rounded-lg" />
      ) : action === 'view' ? (
        <Skeleton className="h-9 w-14 shrink-0 rounded-lg" />
      ) : action === 'badge' ? (
        <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
      ) : action === 'segment' ? (
        <Skeleton className="h-9 w-36 shrink-0 rounded-lg" />
      ) : null}
    </div>
  );
}

function DashboardTrendStatCardSkeleton({ title, icon }: { title: string; icon: LucideIcon }) {
  return (
    <AdminMetricCardSkeleton
      title={title}
      icon={icon}
      showTrend
      changeLabel="vs last period"
      titleAdornment={<span aria-hidden className="h-4 w-6 shrink-0" />}
    />
  );
}

function DashboardListRowSkeleton({ tall = false }: { tall?: boolean }) {
  return <Skeleton className={cn('w-full rounded-xl', tall ? 'h-14' : 'h-12')} />;
}

export function DashboardSkeleton({
  showFinance = true,
  showMaintenance = true,
  showInbox = true,
  showPricing = true,
  showMarketing = true,
  showReviews = true,
}: {
  showFinance?: boolean;
  showMaintenance?: boolean;
  showInbox?: boolean;
  showPricing?: boolean;
  showMarketing?: boolean;
  showReviews?: boolean;
} = {}) {
  return (
    <div
      role="status"
      className="native-stagger flex min-w-0 flex-col gap-2.5 sm:gap-3 lg:gap-4"
      aria-busy="true"
      aria-label="Loading dashboard"
    >
      <section aria-hidden>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 lg:gap-4">
          {[
            { title: 'Total Revenue', icon: DollarSign },
            { title: 'Nights booked', icon: FileText },
            { title: 'Occupancy Rate', icon: Percent },
            { title: 'Average Nightly Rate', icon: BedDouble },
          ].map((card) => (
            <DashboardTrendStatCardSkeleton key={card.title} title={card.title} icon={card.icon} />
          ))}
        </div>
      </section>

      <div className="grid min-w-0 items-stretch gap-2.5 sm:gap-3 lg:grid-cols-2 lg:gap-4">
        <section className="surface-card flex h-full min-w-0 flex-col overflow-hidden p-3 sm:p-4">
          <DashboardChartCardHeaderSkeleton
            action="badge"
            title="Needs attention"
            icon={Bell}
            descriptionWidthClass="w-44"
          />
          <div className="border-border/50 mb-3 flex flex-wrap gap-2">
            <Skeleton className="h-7 w-20 rounded-full" />
          </div>
          <div className="border-border/50 overflow-hidden rounded-xl border">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={`attn-${i}`}
                className={cn('px-3 py-2.5', i > 0 && 'border-border/50 border-t')}
              >
                <Skeleton className="h-4 w-full" style={{ opacity: 1 - i * 0.1 }} />
              </div>
            ))}
          </div>
        </section>

        <section className="surface-card flex h-full min-w-0 flex-col overflow-hidden p-3 sm:p-4">
          <DashboardChartCardHeaderSkeleton
            action="toggle"
            title="Calendar"
            icon={CalendarDays}
            descriptionWidthClass="w-52"
          />
          <div className="grid grid-cols-7 gap-0.5 px-0.5 pb-1 pt-1">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={`dow-${i}`} className="mx-auto h-3 w-6 rounded-full" />
            ))}
            {Array.from({ length: 35 }).map((_, i) => (
              <Skeleton key={`day-${i}`} className="h-[3rem] w-full self-start rounded-md" />
            ))}
          </div>
        </section>
      </div>

      {showFinance ? (
        <div className="grid min-w-0 items-stretch gap-2.5 sm:gap-3 lg:grid-cols-2 lg:gap-4">
          <section className="surface-card flex h-full min-w-0 flex-col p-3 sm:p-4">
            <DashboardChartCardHeaderSkeleton
              action="view"
              title="Cash flow"
              icon={BarChart3}
              descriptionWidthClass="w-48"
            />
            <Skeleton className="h-[180px] w-full min-w-0 rounded-xl sm:h-[220px]" />
          </section>

          <section className="surface-card flex h-full min-w-0 flex-col p-3 sm:p-4">
            <DashboardChartCardHeaderSkeleton
              action="segment"
              title="Breakdown"
              icon={PieChart}
              descriptionWidthClass="w-28"
            />
            <div className="flex min-h-[180px] flex-1 items-center justify-center sm:min-h-[220px]">
              <Skeleton className="size-32 shrink-0 rounded-full sm:size-40" />
            </div>
          </section>
        </div>
      ) : null}

      <div className="grid min-w-0 items-stretch gap-2.5 sm:gap-3 lg:grid-cols-2 lg:gap-4">
        {showInbox ? (
          <section className="surface-card flex h-full min-w-0 flex-col overflow-hidden p-3 max-lg:order-1 sm:p-4">
            <DashboardChartCardHeaderSkeleton
              action="view"
              title="Messages"
              icon={MessageSquare}
              descriptionWidthClass="w-28"
            />
            <div className="mb-3 flex flex-wrap gap-2">
              <Skeleton className="h-7 w-20 rounded-full" />
            </div>
            <div className="flex min-h-0 flex-1 flex-col space-y-2">
              {Array.from({ length: 2 }).map((_, i) => (
                <DashboardListRowSkeleton key={`msg-${i}`} tall />
              ))}
            </div>
          </section>
        ) : null}

        {showPricing ? (
          <section className="surface-card flex h-full min-w-0 flex-col overflow-hidden p-3 max-lg:order-2 sm:p-4">
            <DashboardChartCardHeaderSkeleton
              action="view"
              title="Rates"
              icon={CalendarRange}
              descriptionWidthClass="w-28"
            />
            <div className="space-y-1.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={`rate-${i}`} className="h-11 w-full rounded-xl" />
              ))}
            </div>
          </section>
        ) : null}

        {showMarketing ? (
          <section className="surface-card flex h-full min-w-0 flex-col overflow-hidden p-3 max-lg:order-3 sm:p-4">
            <DashboardChartCardHeaderSkeleton
              action="view"
              title="Marketing"
              icon={Megaphone}
              descriptionWidthClass="w-28"
            />
            <div className="flex min-h-0 flex-1 flex-col space-y-2">
              {Array.from({ length: 2 }).map((_, i) => (
                <DashboardListRowSkeleton key={`mkt-${i}`} />
              ))}
            </div>
          </section>
        ) : null}

        {showReviews ? (
          <section className="surface-card flex h-full min-w-0 flex-col overflow-hidden p-3 max-lg:order-4 sm:p-4">
            <DashboardChartCardHeaderSkeleton
              action="view"
              title="Reviews"
              icon={Star}
              descriptionWidthClass="w-28"
            />
            <div className="mb-3 flex flex-wrap gap-2">
              <Skeleton className="h-7 w-20 rounded-full" />
            </div>
            <div className="flex min-h-0 flex-1 flex-col space-y-2">
              {Array.from({ length: 2 }).map((_, i) => (
                <DashboardListRowSkeleton key={`rev-${i}`} tall />
              ))}
            </div>
          </section>
        ) : null}

        {showFinance ? (
          <section className="surface-card flex h-full min-w-0 flex-col overflow-hidden p-3 max-lg:order-5 sm:p-4">
            <DashboardChartCardHeaderSkeleton
              action="view"
              title="Transactions"
              icon={Receipt}
              descriptionWidthClass="w-40"
            />
            <div className="mb-3 flex flex-wrap gap-2">
              <Skeleton className="h-7 w-16 rounded-full" />
              <Skeleton className="h-7 w-24 rounded-full" />
            </div>
            <div className="flex min-h-0 flex-1 flex-col space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <DashboardListRowSkeleton key={`txn-${i}`} tall />
              ))}
            </div>
          </section>
        ) : null}

        {showMaintenance ? (
          <section className="surface-card flex h-full min-w-0 flex-col overflow-hidden p-3 max-lg:order-6 sm:p-4">
            <DashboardChartCardHeaderSkeleton
              action="view"
              title="Maintenance"
              icon={Wrench}
              descriptionWidthClass="w-36"
            />
            <div className="mb-3 flex flex-wrap gap-2">
              <Skeleton className="h-7 w-20 rounded-full" />
              <Skeleton className="h-7 w-16 rounded-full" />
            </div>
            <div className="flex min-h-0 flex-1 flex-col space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <DashboardListRowSkeleton key={`maint-${i}`} tall />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

/** Shown while access is still resolving, before the target page's shape is known. */
export function RouteGuardSkeleton({ fullScreen = false }: { fullScreen?: boolean } = {}) {
  return <AppLoader fullScreen={fullScreen} />;
}

/**
 * Page editor while config and preview load. Phone: header, full-width canvas,
 * bottom dock. Desktop: header, 480px controls column, preview canvas.
 */
export function PageEditorSkeleton() {
  return (
    <div
      className="border-border bg-card flex min-h-0 flex-1 flex-col overflow-hidden border max-lg:rounded-none max-lg:border-x-0 lg:h-[calc(100vh-120px)] lg:min-h-[520px] lg:flex-none lg:rounded-xl"
      role="status"
      aria-live="polite"
      aria-label="Loading editor"
    >
      <div className="border-border flex items-center justify-between gap-3 border-b px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Skeleton className="size-9 shrink-0 rounded-lg" />
          <Skeleton className="h-4 w-28" />
        </div>
        <div className="flex shrink-0 gap-2">
          <Skeleton className="hidden h-9 w-20 rounded-lg sm:block" />
          <Skeleton className="size-9 rounded-lg" />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="border-border hidden w-[480px] shrink-0 flex-col gap-4 border-r p-4 lg:flex">
          <Skeleton className="h-4 w-24" />
          <SettingsFormSkeleton columns={1} fields={4} toggle label="Loading editor controls" />
        </aside>
        <div className="bg-muted/20 flex min-h-[min(70dvh,36rem)] min-w-0 flex-1 flex-col p-3 sm:p-4">
          <div className="mb-3 hidden items-center justify-between gap-2 lg:flex">
            <Skeleton className="h-8 w-32 rounded-md" />
            <div className="flex gap-2">
              <Skeleton className="size-8 rounded-md" />
              <Skeleton className="size-8 rounded-md" />
            </div>
          </div>
          <Skeleton className="min-h-[16rem] w-full flex-1 rounded-xl" />
        </div>
      </div>
      <div className="border-border flex items-center gap-2 border-t px-3 py-2 lg:hidden">
        <Skeleton className="h-11 min-w-0 flex-1 rounded-xl" />
        <Skeleton className="size-11 shrink-0 rounded-xl" />
        <Skeleton className="size-11 shrink-0 rounded-xl" />
      </div>
    </div>
  );
}

/** Labeled inputs. One column on phone; 2 or 3 from `sm`. Optional leading switch row. */
export function SettingsFormSkeleton({
  columns = 2,
  fields = 4,
  toggle = false,
  label = 'Loading settings',
}: {
  columns?: 1 | 2 | 3;
  fields?: number;
  toggle?: boolean;
  label?: string;
} = {}) {
  const gridClass =
    columns === 1
      ? 'grid-cols-1'
      : columns === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2';

  return (
    <div className="space-y-3" aria-busy="true" aria-label={label}>
      {toggle ? (
        <div className="flex min-h-[44px] items-center justify-between gap-3">
          <Skeleton className="h-4 w-40 max-w-[60%]" />
          <Skeleton className="h-6 w-11 shrink-0 rounded-full" />
        </div>
      ) : null}
      <div className={cn('grid gap-3', gridClass)}>
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-1.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Settings rows: label on the left, switch on the right. */
export function SettingsRowsSkeleton({
  rows = 3,
  label = 'Loading settings',
}: {
  rows?: number;
  label?: string;
} = {}) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex min-h-[44px] items-center justify-between gap-3 py-1">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-1/2 max-w-[12rem]" />
            <Skeleton className="h-2.5 w-2/3 max-w-[16rem]" />
          </div>
          <Skeleton className="h-6 w-11 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Name, large figure, then a 3-column field row from `sm`. */
export function WalletResultSkeleton() {
  return (
    <div role="status" className="space-y-4" aria-busy="true" aria-label="Loading wallet">
      <div className="space-y-2">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-8 w-28 sm:h-9" />
      </div>
      <SettingsFormSkeleton columns={3} fields={3} label="Loading wallet fields" />
    </div>
  );
}

/** Review dialog body: document tiles, then stacked fields. Tiles sit side by side from `sm`. */
export function ReviewDialogSkeleton() {
  return (
    <div role="status" className="space-y-5 py-2" aria-busy="true" aria-label="Loading review">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Skeleton key={i} className="aspect-video w-full rounded-xl" />
        ))}
      </div>
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-11 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

/** Booking workflow sheet: status chips, then stacked detail cards. */
export function WorkflowSheetSkeleton() {
  return (
    <div role="status" className="space-y-4" aria-busy="true" aria-label="Loading booking">
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-24 rounded-lg" />
        ))}
      </div>
      {Array.from({ length: 2 }).map((_, i) => (
        <div key={i} className="border-border/50 bg-card rounded-xl border p-4">
          <Skeleton className="mb-3 h-4 w-32" />
          <div className="space-y-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-5/6" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
      <Skeleton className="h-11 w-full rounded-lg sm:w-40" />
    </div>
  );
}

/** Generic block of content rows — settings sections, modal bodies, misc panel content whose shape isn't worth a bespoke skeleton. */
export function SectionContentSkeleton({
  rows = 3,
  className,
}: {
  rows?: number;
  className?: string;
} = {}) {
  return (
    <div role="status" className={cn('space-y-3', className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-4 w-full" style={{ opacity: 1 - i * 0.1 }} />
      ))}
    </div>
  );
}

/** Avatar/icon + two-line list rows — notification panels, picker dialogs, list-shaped modal content. */
export function ListRowsSkeleton({
  rows = 5,
  label = 'Loading',
  className,
}: {
  rows?: number;
  label?: string;
  className?: string;
} = {}) {
  return (
    <div className={cn('space-y-2', className)} aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 py-1.5" style={{ opacity: 1 - i * 0.08 }}>
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3 w-2/3 max-w-full" />
            <Skeleton className="h-2.5 w-1/2 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Matches OrgPropertyCard/OrgParkingCard's grid shape (image top, status badge, title/subtitle,
 * 3-col stats footer) — default grid view of OrgPropertiesPage, OrgParkingsPage,
 * SuperAdminHostShell (Properties mode). */
export function ListingCardGridSkeleton({
  count = 8,
  label = 'Loading listings',
  hideStats = false,
}: {
  count?: number;
  label?: string;
  hideStats?: boolean;
} = {}) {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4"
      aria-busy="true"
      aria-label={label}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="border-border/50 bg-card overflow-hidden rounded-xl border"
          style={{ opacity: 1 - i * 0.05 }}
        >
          <Skeleton className="aspect-[5/4] w-full rounded-none" />
          <div className="space-y-2.5 p-3 sm:space-y-3 sm:p-4">
            <div className="space-y-1">
              <Skeleton className="h-4 w-2/3 max-w-full" />
              <Skeleton className="h-3.5 w-1/2 max-w-full" />
              <Skeleton className="h-3 w-3/4 max-w-full" />
            </div>
            {hideStats ? null : (
              <div className="border-border/50 grid grid-cols-3 gap-1 border-t pt-2.5 text-center sm:gap-2 sm:pt-3">
                {Array.from({ length: 3 }).map((__, col) => (
                  <div key={col} className="space-y-1">
                    <Skeleton className="mx-auto h-2 w-10" />
                    <Skeleton className="mx-auto h-3 w-8" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Matches SuperAdminHostOrgCard's shape (icon well + title/subtitle + two stat chips) in its
 * `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` card grid. */
export function HostOrgCardGridSkeleton({
  count = 6,
  label = 'Loading organizations',
}: {
  count?: number;
  label?: string;
} = {}) {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      aria-busy="true"
      aria-label={label}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="border-border/50 bg-card flex items-start gap-3 rounded-xl border p-4 sm:p-5"
          style={{ opacity: 1 - i * 0.06 }}
        >
          <Skeleton className="size-10 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="space-y-1">
              <Skeleton className="h-3.5 w-2/3 max-w-full" />
              <Skeleton className="h-2.5 w-1/2 max-w-full" />
            </div>
            <div className="flex gap-4">
              <Skeleton className="h-3 w-8" />
              <Skeleton className="h-3 w-8" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Recurring-series modal table — Date [+Amount] | Notes(sm) | Actions, sticky header. */
/** Recurring series modal table — mirrors finance/maintenance series `AdminDataTable`. */
export function RecurringSeriesTableSkeleton({ showAmount = true }: { showAmount?: boolean } = {}) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading series" className="min-h-0 flex-1">
      <AdminDataTable minWidth={480} stickyHeader className="min-h-0 flex-1">
        <AdminTableHeadRow sticky>
          <AdminTableTh className="pl-2 pr-3 sm:pl-3">Date</AdminTableTh>
          {showAmount ? <AdminTableTh className="px-2 sm:px-3">Amount</AdminTableTh> : null}
          <AdminTableTh className="hidden px-2 sm:table-cell sm:px-3">Notes</AdminTableTh>
          <AdminTableActionsTh className="pl-2 pr-2 sm:pr-3" />
        </AdminTableHeadRow>
        <tbody>
          {Array.from({ length: 5 }).map((_, i) => (
            <tr
              key={i}
              className={i > 0 ? 'border-separator border-t' : undefined}
              style={{ opacity: 1 - i * 0.08 }}
            >
              <td className={adminTableCell.status}>
                <Skeleton className="h-3.5 w-20" />
              </td>
              {showAmount ? (
                <td className={adminTableCell.money}>
                  <Skeleton className="h-3.5 w-14" />
                </td>
              ) : null}
              <td className={cn('hidden sm:table-cell', adminTableCell.body)}>
                <Skeleton className="h-3 w-28 max-w-full" />
              </td>
              <td className={adminTableCell.action}>
                <Skeleton className="ml-auto size-8 rounded-lg" />
              </td>
            </tr>
          ))}
        </tbody>
      </AdminDataTable>
    </div>
  );
}

/** Small aspect-ratio placeholder for document/image thumbnails. */
export function DocThumbnailSkeleton({ className }: { className?: string } = {}) {
  return <Skeleton className={cn('aspect-video w-full rounded-lg', className)} />;
}

/** Larger centered placeholder for modal/panel media previews (PDF, image, asset viewer). */
export function MediaPreviewSkeleton({ className }: { className?: string } = {}) {
  return (
    <div
      role="status"
      className={cn('flex items-center justify-center py-6', className)}
      aria-busy="true"
      aria-label="Loading preview"
    >
      <Skeleton className="aspect-[3/4] w-full max-w-md rounded-xl" />
    </div>
  );
}

/** Team page (org/parking/property) — stat card strip + tab row + member list card. */
const DEFAULT_TEAM_METRICS: Array<{ title: string; icon: LucideIcon; hasHint?: boolean }> = [
  { title: 'Total Members', icon: Users },
  { title: 'Team access', icon: ShieldCheck, hasHint: true },
  { title: 'Pending Invites', icon: Mail },
  { title: 'From Organization', icon: Building2, hasHint: true },
];

const ORG_TEAM_METRICS: Array<{ title: string; icon: LucideIcon; hasHint?: boolean }> = [
  { title: 'Total Members', icon: Users },
  { title: 'Full Access', icon: ShieldCheck, hasHint: true },
  { title: 'Operations', icon: ShieldCheck, hasHint: true },
  { title: 'Read Only', icon: ShieldCheck, hasHint: true },
  { title: 'Pending Invites', icon: Mail },
];

export function TeamPageSkeleton({
  variant = 'team',
}: {
  variant?: 'team' | 'org';
} = {}) {
  const metrics = variant === 'org' ? ORG_TEAM_METRICS : DEFAULT_TEAM_METRICS;
  return (
    <div
      role="status"
      className="space-y-3 sm:space-y-4"
      aria-busy="true"
      aria-label="Loading team"
    >
      <div
        className={cn(
          'grid grid-cols-2 gap-2.5 sm:gap-3 lg:gap-4',
          metrics.length > 4 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
        )}
      >
        {metrics.map((metric, i) => (
          <AdminMetricCardSkeleton
            key={metric.title}
            title={metric.title}
            icon={metric.icon}
            titleAdornment={
              metric.hasHint ? <span aria-hidden className="h-4 w-6 shrink-0" /> : undefined
            }
            style={{ opacity: 1 - i * 0.05 } as CSSProperties}
          />
        ))}
      </div>
      <SlidingTabsListSkeleton
        items={[
          { label: 'Members', icon: Users, labelClassName: 'hidden sm:inline' },
          { label: 'Invitations', icon: Mail, labelClassName: 'hidden sm:inline' },
          { label: 'Permissions', icon: Shield, labelClassName: 'hidden sm:inline' },
        ]}
      />
      <div className="border-border/50 bg-card rounded-xl border">
        <div className="space-y-0 p-4 pb-2 sm:p-6 sm:pb-2">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <Skeleton className="h-4 w-32 shrink-0" />
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-2">
              <Skeleton className="h-8 w-full rounded-lg sm:w-[260px]" />
              <Skeleton className="h-8 w-full rounded-lg sm:w-[136px]" />
            </div>
          </div>
        </div>
        <div className="space-y-1.5 px-4 pb-4 pt-0 sm:space-y-2 sm:px-6 sm:pb-6">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="border-border/60 flex items-center gap-2.5 rounded-lg border px-2.5 py-2 sm:gap-3 sm:p-3"
              style={{ opacity: 1 - i * 0.08 }}
            >
              <Skeleton className="size-8 shrink-0 rounded-full sm:size-9" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-3 w-1/3 max-w-full" />
                <Skeleton className="h-2.5 w-1/2 max-w-full" />
                <div className="flex flex-wrap gap-1">
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-5 w-14 rounded-full" />
                </div>
              </div>
              <Skeleton className="h-8 w-8 shrink-0 rounded-md sm:w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Guest Inbox: one bordered surface with platform tabs, thread list, conversation, composer. */
export function InboxPageSkeleton() {
  return (
    <div
      role="status"
      className="flex min-h-0 flex-1 flex-col overflow-hidden lg:min-h-[480px]"
      aria-busy="true"
      aria-label="Loading inbox"
    >
      <div className="border-border/80 bg-card relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border shadow-sm">
        <div className="border-separator flex items-center gap-2 border-b px-3 py-2">
          <Skeleton className="h-11 w-20 rounded-md" />
          <Skeleton className="h-11 w-24 rounded-md" />
          <Skeleton className="h-11 w-28 rounded-md" />
          <Skeleton className="ml-auto h-8 w-28 rounded-full" />
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="border-border/80 flex h-full min-h-0 w-full shrink-0 flex-col border-r lg:w-[20rem] xl:w-[25rem]">
            <div className="space-y-2 border-b p-3">
              <Skeleton className="h-10 w-full rounded-lg" />
              <Skeleton className="h-8 w-full rounded-lg" />
            </div>
            <div className="min-h-0 flex-1 space-y-1 overflow-hidden p-2">
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="flex items-center gap-3 rounded-lg px-2 py-2.5"
                  style={{ opacity: 1 - index * 0.07 }}
                >
                  <Skeleton className="size-9 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-3 w-2/3 max-w-full" />
                    <Skeleton className="h-2.5 w-1/2 max-w-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="hidden min-h-0 min-w-0 flex-1 flex-col lg:flex">
            <div className="border-separator flex items-center gap-3 border-b px-4 py-3">
              <Skeleton className="size-9 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-40 max-w-full" />
                <Skeleton className="h-2.5 w-24" />
              </div>
            </div>
            <div className="flex-1 space-y-3 overflow-hidden p-4">
              {Array.from({ length: 5 }).map((_, index) => (
                <div
                  key={index}
                  className={cn('flex', index % 2 === 0 ? 'justify-start' : 'justify-end')}
                >
                  <Skeleton
                    className="h-12 rounded-2xl"
                    style={{ width: `${45 + (index % 3) * 12}%`, opacity: 1 - index * 0.06 }}
                  />
                </div>
              ))}
            </div>
            <div className="border-separator flex items-center gap-2 border-t p-3">
              <Skeleton className="h-11 min-w-0 flex-1 rounded-xl" />
              <Skeleton className="size-11 shrink-0 rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Reviews page: summary StatCards, tab row, then the review list (table on desktop, cards on phone). */
const REVIEWS_METRICS: Array<{ title: string; icon: LucideIcon }> = [
  { title: 'Average rating', icon: Star },
  { title: 'Reviews', icon: Quote },
  { title: 'Responded', icon: Reply },
  { title: 'To write', icon: PencilLine },
];

/** Mirrors `ReviewListTab` without importing feature types into the skeleton module. */
export type ReviewsSkeletonTab = 'received' | 'written' | 'to_write';

const REVIEWS_TABLE_MIN_WIDTH: Record<
  ReviewsSkeletonTab,
  { withListing: number; withoutListing: number }
> = {
  received: { withListing: 800, withoutListing: 680 },
  written: { withListing: 760, withoutListing: 640 },
  to_write: { withListing: 680, withoutListing: 560 },
};

const REVIEWS_TABLE_ROW_COUNT: Record<ReviewsSkeletonTab, number> = {
  received: 6,
  written: 6,
  to_write: 5,
};

function ReviewsTableHeaderCells({
  tab,
  showProperty,
}: {
  tab: ReviewsSkeletonTab;
  showProperty: boolean;
}) {
  return (
    <>
      <AdminTableTh className="pl-4 pr-3 sm:pl-5">Guest</AdminTableTh>
      {showProperty ? (
        <AdminTableTh className="hidden px-3 sm:table-cell sm:px-4">Listing</AdminTableTh>
      ) : null}
      {tab === 'to_write' ? (
        <>
          <AdminTableTh className="hidden px-3 sm:px-4 md:table-cell">Stay</AdminTableTh>
          <AdminTableTh className="px-3 sm:px-4">Window</AdminTableTh>
        </>
      ) : (
        <>
          <AdminTableTh className="px-3 sm:px-4">Rating</AdminTableTh>
          <AdminTableTh className="hidden px-3 sm:px-4 md:table-cell">Review</AdminTableTh>
          <AdminTableTh className="hidden px-3 sm:px-4 lg:table-cell">
            {tab === 'written' ? 'Host again' : 'Response'}
          </AdminTableTh>
          <AdminTableTh className="hidden px-3 sm:px-4 xl:table-cell">
            {tab === 'written' ? 'Submitted' : 'Stay'}
          </AdminTableTh>
        </>
      )}
      <AdminTableActionsTh />
    </>
  );
}

function ReviewsTableSkeletonRow({
  tab,
  showProperty,
  index,
}: {
  tab: ReviewsSkeletonTab;
  showProperty: boolean;
  index: number;
}) {
  const rowClassName = index > 0 ? 'border-separator border-t' : undefined;

  return (
    <tr className={rowClassName}>
      <td className={adminTableCell.status}>
        <div className="flex min-w-[140px] items-center gap-2.5 sm:min-w-[160px] sm:gap-3">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-28 max-w-full" />
            <Skeleton className="h-2.5 w-20 max-w-full md:hidden" />
          </div>
        </div>
      </td>
      {showProperty ? (
        <td className={cn('hidden sm:table-cell', adminTableCell.body)}>
          <Skeleton className="h-3.5 w-28 max-w-full" />
        </td>
      ) : null}
      {tab === 'to_write' ? (
        <>
          <td className={cn('hidden md:table-cell', adminTableCell.body)}>
            <Skeleton className="h-3 w-24" />
          </td>
          <td className={adminTableCell.body}>
            <Skeleton className="h-5 w-16 rounded-full" />
          </td>
        </>
      ) : (
        <>
          <td className={adminTableCell.body}>
            <Skeleton className="h-3.5 w-20 rounded" />
          </td>
          <td className={cn('hidden md:table-cell', adminTableCell.body)}>
            <div className="max-w-[340px] space-y-1.5">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </td>
          <td className={cn('hidden lg:table-cell', adminTableCell.body)}>
            <Skeleton className="h-5 w-20 rounded-full" />
          </td>
          <td className={cn('hidden xl:table-cell', adminTableCell.body)}>
            <Skeleton className="h-3 w-24" />
          </td>
        </>
      )}
      <td className={adminTableCell.action}>
        <Skeleton className="ml-auto size-8 rounded-lg" />
      </td>
    </tr>
  );
}

/**
 * Reviews feed table — real column labels for the active tab, skeleton rows only.
 * Column order and breakpoints mirror `ReviewsTable`.
 */
export function ReviewsTableSkeleton({
  tab = 'received',
  showProperty = false,
  rows,
}: {
  tab?: ReviewsSkeletonTab;
  showProperty?: boolean;
  rows?: number;
} = {}) {
  const minWidth = showProperty
    ? REVIEWS_TABLE_MIN_WIDTH[tab].withListing
    : REVIEWS_TABLE_MIN_WIDTH[tab].withoutListing;
  const rowCount = rows ?? REVIEWS_TABLE_ROW_COUNT[tab];

  return (
    <div role="status" aria-busy="true" aria-label="Loading reviews">
      <AdminDataTable minWidth={minWidth}>
        <AdminTableHeadRow>
          <ReviewsTableHeaderCells tab={tab} showProperty={showProperty} />
        </AdminTableHeadRow>
        <tbody>
          {Array.from({ length: rowCount }).map((_, index) => (
            <ReviewsTableSkeletonRow
              key={index}
              tab={tab}
              showProperty={showProperty}
              index={index}
            />
          ))}
        </tbody>
      </AdminDataTable>
    </div>
  );
}

/** Reviews card view — avatar/title header, stars + meta lines, excerpt, footer badge. */
export function ReviewsCardGridSkeleton({ count = 6 }: { count?: number } = {}) {
  return (
    <div
      role="status"
      className="native-stagger grid grid-cols-1 items-stretch gap-2 sm:grid-cols-2 sm:gap-3.5 lg:grid-cols-3 xl:grid-cols-4"
      aria-busy="true"
      aria-label="Loading reviews"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="surface-card flex min-h-[8.5rem] flex-col gap-2 p-3.5"
          style={{ opacity: 1 - index * 0.08 }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <Skeleton className="h-3.5 w-28 max-w-full" />
            </div>
            <Skeleton className="size-7 shrink-0 rounded-full" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-20 rounded" />
            <Skeleton className="h-3 w-32 max-w-full" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-2.5 w-full" />
            <Skeleton className="h-2.5 w-4/5" />
          </div>
          <div className="mt-auto pt-1">
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Quiet placeholder for a tab already known to be empty (e.g. To write = 0) so the
 * first paint does not imply six table rows. Matches `ReviewsEmptyState` height.
 */
export function ReviewsEmptySkeleton({ icon: Icon = Quote }: { icon?: LucideIcon } = {}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading reviews"
      className="surface-card flex flex-col items-center justify-center gap-3 px-4 py-10 text-center sm:py-16"
    >
      <div className="icon-well-sm inline-flex items-center justify-center" aria-hidden>
        <Icon className="text-muted-foreground size-5" />
      </div>
      <div className="w-full max-w-xs space-y-2">
        <Skeleton className="mx-auto h-4 w-40 max-w-full" />
        <Skeleton className="mx-auto h-3 w-56 max-w-full" />
      </div>
    </div>
  );
}

export function ReviewsPageSkeleton({
  tabs = ['From guests', 'To write', 'About guests'],
  tab = 'received',
  view = 'table',
  showProperty = false,
}: {
  tabs?: string[];
  tab?: ReviewsSkeletonTab;
  view?: 'table' | 'card';
  showProperty?: boolean;
} = {}) {
  const tabItems = tabs.map((label) => {
    if (label === 'From guests') return { label, icon: Quote };
    if (label === 'To write') return { label, icon: PencilLine };
    if (label === 'About guests') return { label, icon: UserCheck };
    return { label };
  });

  const tableSkeleton = <ReviewsTableSkeleton tab={tab} showProperty={showProperty} />;
  const cardSkeleton = <ReviewsCardGridSkeleton />;

  return (
    <div
      role="status"
      className="space-y-3 sm:space-y-4"
      aria-busy="true"
      aria-label="Loading reviews"
    >
      <div
        className="grid grid-cols-2 items-start gap-2 sm:gap-3 lg:grid-cols-4 lg:gap-4"
        aria-hidden
      >
        {REVIEWS_METRICS.map((metric, index) => (
          <AdminMetricCardSkeleton
            key={metric.title}
            title={metric.title}
            icon={metric.icon}
            style={{ opacity: 1 - index * 0.05 }}
          />
        ))}
      </div>
      <SlidingTabsListSkeleton items={tabItems} />
      <AdminListToolbarSkeleton sort />
      {view === 'card' ? (
        cardSkeleton
      ) : (
        <>
          <div className="hidden lg:block" aria-hidden>
            {tableSkeleton}
          </div>
          <div className="lg:hidden" aria-hidden>
            {cardSkeleton}
          </div>
        </>
      )}
    </div>
  );
}

/** Org dashboard — KPI strip + 2×2 board + listings list. */
export function OrgDashboardSkeleton() {
  return (
    <div
      role="status"
      className="native-stagger flex min-w-0 flex-col gap-2.5 sm:gap-3 lg:gap-4"
      aria-busy="true"
      aria-label="Loading organization dashboard"
    >
      <section aria-hidden>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 lg:gap-4">
          {[
            { title: 'Total Revenue', icon: DollarSign },
            { title: 'Total Bookings', icon: Calendar },
            { title: 'Occupancy Rate', icon: Percent },
            { title: 'Total Properties', icon: Building2 },
          ].map((card) => (
            <DashboardTrendStatCardSkeleton key={card.title} title={card.title} icon={card.icon} />
          ))}
        </div>
      </section>

      <div className="grid min-w-0 items-stretch gap-2.5 sm:gap-3 lg:grid-cols-2 lg:gap-4">
        <section className="surface-card flex h-full min-w-0 flex-col p-3 sm:p-4">
          <DashboardChartCardHeaderSkeleton
            action="segment"
            title="Revenue Overview"
            icon={TrendingUp}
            description="Revenue & bookings over time"
          />
          <Skeleton className="h-[180px] w-full min-w-0 rounded-xl sm:h-[220px]" />
        </section>

        <section className="surface-card flex h-full min-w-0 flex-col p-3 sm:p-4">
          <DashboardChartCardHeaderSkeleton
            title="Booking Status"
            icon={PieChart}
            descriptionWidthClass="w-40"
          />
          <div className="flex min-h-[220px] flex-1 items-center justify-center sm:min-h-[260px]">
            <Skeleton className="size-40 shrink-0 rounded-full sm:size-48" />
          </div>
        </section>

        <section className="surface-card flex h-full min-w-0 flex-col overflow-hidden p-3 sm:p-4">
          <DashboardChartCardHeaderSkeleton
            action="view"
            title="Recent Bookings"
            icon={CalendarDays}
            descriptionWidthClass="w-40"
          />
          <div className="border-border/50 overflow-hidden rounded-xl border">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={`org-recent-${i}`}
                className={cn('px-3 py-2.5', i > 0 && 'border-border/50 border-t')}
              >
                <Skeleton className="h-3.5 w-full" style={{ opacity: 1 - i * 0.1 }} />
              </div>
            ))}
          </div>
        </section>

        <section className="surface-card flex h-full min-w-0 flex-col overflow-hidden p-3 sm:p-4">
          <DashboardChartCardHeaderSkeleton
            action="view"
            title="Pending Actions"
            icon={Bell}
            description="Bookings & documents"
          />
          <div className="border-border/50 overflow-hidden rounded-xl border">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={`org-pending-${i}`}
                className={cn('px-3 py-2.5', i > 0 && 'border-border/50 border-t')}
              >
                <Skeleton className="h-4 w-full" style={{ opacity: 1 - i * 0.1 }} />
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="surface-card min-w-0 overflow-hidden p-3 sm:p-4">
        <DashboardChartCardHeaderSkeleton
          action="segment"
          title="Properties Performance"
          icon={Layers}
          descriptionWidthClass="w-48"
        />
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <DashboardListRowSkeleton key={`org-listing-${i}`} tall />
          ))}
        </div>
      </section>
    </div>
  );
}

/* Marketing Studio skeletons live in `MarketingSkeletons.tsx` (library, template
 * browser, AI Studio, themes, and the three editor layouts). Re-exported here so
 * existing imports keep working. */
export {
  MarketingAiStudioConversationSkeleton,
  MarketingAiStudioHomeSkeleton,
  MarketingEditorSkeleton,
  MarketingLibraryBodySkeleton,
  MarketingLibraryGridSkeleton,
  MarketingPlannerSkeleton,
  MarketingPublishHistorySkeleton,
  MarketingStudioSkeleton,
  MarketingTemplateBrowserSkeleton,
  MarketingThemeCardSkeleton,
  MarketingThemesHomeSkeleton,
} from '@/components/skeletons/MarketingSkeletons';
