import { useCallback, useEffect, useMemo, useState } from 'react';

import { useNavigate, useSearchParams } from 'react-router-dom';

import { endOfMonth, format, startOfMonth } from 'date-fns';
import { AlertCircle, Plus, RefreshCw, Wrench } from 'lucide-react';

import { BookingDateRangeFilter } from '@/features/dashboard/bookings/components/BookingDateRangeFilter';
import {
  useDateNavigation,
  useSyncDateRangeWithQuery,
} from '@/features/dashboard/bookings/hooks/useDateNavigation';
import {
  MaintenanceExportMenu,
  maintenanceAddReminderAction,
} from '@/features/dashboard/maintenance/components/MaintenanceExportMenu';
import { MaintenanceRemindersTab } from '@/features/dashboard/maintenance/components/MaintenanceRemindersTab';
import { MaintenanceRemindersToolbar } from '@/features/dashboard/maintenance/components/MaintenanceRemindersToolbar';
import { MaintenanceSummaryCards } from '@/features/dashboard/maintenance/components/MaintenanceSummaryCards';
import { useMaintenanceItems } from '@/features/dashboard/maintenance/hooks/useMaintenanceItems';
import { useMaintenanceSummary } from '@/features/dashboard/maintenance/hooks/useMaintenanceSummary';
import {
  parseMaintenanceQueryFromParams,
  rangeForPreset,
  writeMaintenanceQueryToParams,
  type MaintenanceRangePreset,
} from '@/features/dashboard/maintenance/lib/maintenancePeriod';
import { collectMaintenanceCategories } from '@/features/dashboard/maintenance/lib/maintenanceReminders';
import type { MaintenanceQuery } from '@/features/dashboard/maintenance/lib/types';
import { useOrgContext } from '@/features/dashboard/org/components/RequireOrgContext';
import { propertyNotificationsPath } from '@/features/dashboard/org/lib/tenantPaths';
import { usePropertyPermissions } from '@/features/dashboard/team/hooks/usePropertyPermissions';
import { hasPropertyPermission } from '@/features/dashboard/team/lib/propertyPermissions';

import { FloatingToolbar } from '@/components/mobile/FloatingPanel';
import { AdminMobilePage } from '@/components/mobile/MobileBrandHero';
import { MaintenanceOverviewSkeleton } from '@/components/skeletons/AdminSkeletons';
import { useAdminMobileCardViewGuard } from '@/hooks/useAdminMobileCardViewGuard';
import { useIsBelowLg, useIsBelowMd } from '@/hooks/useMediaQuery';
import { fromIsoDate } from '@/lib/date/navigation';

export function MaintenancePage() {
  const navigate = useNavigate();
  const { orgSlug, propertySlug } = useOrgContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const isMobileLayout = useIsBelowLg();
  const isBelowMd = useIsBelowMd();
  const [createOpen, setCreateOpen] = useState(false);
  const { data: propertyAccess } = usePropertyPermissions();
  const canAddReminder = hasPropertyPermission(
    propertyAccess?.permissions,
    'maintenance.reminders:add'
  );
  const canEditReminder = hasPropertyPermission(
    propertyAccess?.permissions,
    'maintenance.reminders:edit'
  );
  const canDeleteReminder = hasPropertyPermission(
    propertyAccess?.permissions,
    'maintenance.reminders:delete'
  );

  const query = useMemo(() => {
    const parsed = parseMaintenanceQueryFromParams(searchParams);
    const allTime = searchParams.get('preset') === 'all';
    if (!allTime && !parsed.from && !parsed.to && !searchParams.has('from')) {
      const thisMonth = rangeForPreset('this_month');
      return { ...parsed, ...thisMonth };
    }
    return parsed;
  }, [searchParams]);

  const setQuery = useCallback(
    (next: MaintenanceQuery, preset?: MaintenanceRangePreset) => {
      /* No dates is an explicit All dates choice. Without this, the date-range sync effect
       * writes nulls back before the URL has `preset=all`, and the mount default snaps the
       * view back to this month. */
      const allDates = !next.from && !next.to;
      setSearchParams(writeMaintenanceQueryToParams(next, allDates ? 'all' : preset), {
        replace: true,
      });
    },
    [setSearchParams]
  );

  const initialFromDate = fromIsoDate(query.from);
  const initialToDate = fromIsoDate(query.to);
  const explicitAllDates = searchParams.get('preset') === 'all';
  const dateNav = useDateNavigation({
    initialPreset: 'month',
    /* `null` is explicit All dates, `undefined` means no filter was passed (fresh visit). */
    initialRange:
      initialFromDate && initialToDate
        ? { from: initialFromDate, to: initialToDate }
        : explicitAllDates
          ? null
          : undefined,
  });

  /* The address changed to All dates while this page was open (Back, a link). Empty the picker
   * before the sync effect runs, or it writes the previous dates back. */
  const [wasAllDates, setWasAllDates] = useState(explicitAllDates);
  if (wasAllDates !== explicitAllDates) {
    setWasAllDates(explicitAllDates);
    if (explicitAllDates) dateNav.clearDateRange();
  }

  useEffect(() => {
    if (searchParams.get('preset') === 'all') return;
    if (searchParams.get('from') || searchParams.get('to')) return;
    const def = rangeForPreset('this_month');
    setSearchParams(
      writeMaintenanceQueryToParams(
        {
          ...parseMaintenanceQueryFromParams(searchParams),
          ...def,
          page: 1,
        },
        'this_month'
      ),
      { replace: true }
    );
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (searchParams.get('tab') !== 'settings') return;
    navigate(propertyNotificationsPath(orgSlug, propertySlug, 'maintenance'), {
      replace: true,
    });
  }, [navigate, orgSlug, propertySlug, searchParams]);

  useSyncDateRangeWithQuery(dateNav, query.from, query.to, (next) => {
    setQuery({ ...query, page: 1, from: next.from, to: next.to });
  });

  const handleClearDate = useCallback(() => {
    /* Clear the picker's local range too: otherwise `useSyncDateRangeWithQuery` sees the
     * URL drop to null while its state still holds the month and writes it straight back. */
    dateNav.clearDateRange();
    setQuery({ ...query, page: 1, from: null, to: null }, 'all');
  }, [dateNav, query, setQuery]);

  useAdminMobileCardViewGuard(isMobileLayout, query, setQuery);

  const handleCalendarMonthChange = useCallback(
    (month: Date) => {
      setQuery({
        ...query,
        from: format(startOfMonth(month), 'yyyy-MM-dd'),
        to: format(endOfMonth(month), 'yyyy-MM-dd'),
        page: 1,
      });
    },
    [query, setQuery]
  );

  const summaryQuery = useMaintenanceSummary(query);
  const itemsQuery = useMaintenanceItems(query, { includeDueInRange: true });
  const summary = summaryQuery.data;
  const showCalendarView = query.view === 'calendar';
  const categories = useMemo(
    () => collectMaintenanceCategories(itemsQuery.data ?? []),
    [itemsQuery.data]
  );

  const desktopActions = (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
      <BookingDateRangeFilter
        {...dateNav}
        isActive={!!(query.from || query.to)}
        onClear={handleClearDate}
        fullWidth={isBelowMd}
      />
      <MaintenanceExportMenu query={query} summary={summaryQuery.data} items={itemsQuery.data} />
      {canAddReminder ? (
        <button
          type="button"
          className="native-cta sm:w-auto sm:px-3.5"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="size-4" aria-hidden />
          <span className="hidden sm:inline">Add reminder</span>
          <span className="sm:hidden">Add</span>
        </button>
      ) : null}
    </div>
  );

  const overlapControls = (
    <FloatingToolbar>
      <BookingDateRangeFilter
        {...dateNav}
        isActive={!!(query.from || query.to)}
        onClear={handleClearDate}
        fullWidth
      />
    </FloatingToolbar>
  );

  const heroActions = (
    <MaintenanceExportMenu
      variant="hero"
      query={query}
      summary={summaryQuery.data}
      items={itemsQuery.data}
      leadingActions={
        canAddReminder ? [maintenanceAddReminderAction(() => setCreateOpen(true))] : []
      }
    />
  );

  return (
    <AdminMobilePage
      title="Maintenance"
      titleId="maintenance-heading"
      heroTrailing={heroActions}
      overlap={overlapControls}
      desktopActions={desktopActions}
      desktopActionsClassName="w-full sm:w-auto"
    >
      {summaryQuery.isLoading && !summary ? (
        <MaintenanceOverviewSkeleton />
      ) : summaryQuery.isError && !summary ? (
        <div className="surface-card flex flex-col items-center justify-center gap-3 px-4 py-8 text-center sm:py-14">
          <div className="icon-well-sm bg-destructive/10 inline-flex items-center justify-center">
            <AlertCircle className="text-destructive size-[18px]" aria-hidden />
          </div>
          <p className="text-section-title text-foreground font-bold">Could not load totals</p>
          <button
            type="button"
            className="border-border bg-card text-foreground hover:bg-muted inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold"
            onClick={() => void summaryQuery.refetch()}
          >
            <RefreshCw className="size-4" aria-hidden />
            Try again
          </button>
        </div>
      ) : summary ? (
        <MaintenanceSummaryCards
          total={summary.total}
          telegramEnabled={summary.telegramEnabled}
          completed={summary.completed}
          pending={summary.pending}
          overdue={summary.overdue ?? 0}
        />
      ) : (
        <div className="surface-card flex flex-col items-center justify-center gap-3 px-4 py-8 text-center sm:py-20">
          <div className="icon-well-sm bg-muted/80 inline-flex items-center justify-center">
            <Wrench className="text-muted-foreground size-[18px]" aria-hidden />
          </div>
          <p className="text-section-title text-foreground font-bold">No data for this period</p>
        </div>
      )}

      <FloatingToolbar>
        <MaintenanceRemindersToolbar
          query={query}
          categories={categories}
          onChange={setQuery}
          hideTableView={isMobileLayout}
          showPerPage={!showCalendarView}
        />
      </FloatingToolbar>

      <MaintenanceRemindersTab
        query={query}
        onQueryChange={setQuery}
        createOpen={createOpen && canAddReminder}
        onCreateOpenChange={setCreateOpen}
        calendarInitialMonth={dateNav.dateRange.from ?? undefined}
        onCalendarMonthChange={handleCalendarMonthChange}
        canAdd={canAddReminder}
        canEdit={canEditReminder}
        canDelete={canDeleteReminder}
        onShowAllDates={handleClearDate}
      />
    </AdminMobilePage>
  );
}
