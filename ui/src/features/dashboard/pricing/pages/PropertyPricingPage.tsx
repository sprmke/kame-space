import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  format,
  eachDayOfInterval,
  isSameDay,
  isBefore,
  startOfToday,
  getDaysInMonth,
} from 'date-fns';
import { CalendarRange, Wand2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import {
  CalendarBookingCelebration,
  type CalendarBookingCelebrationTrigger,
} from '@/features/dashboard/bookings/components/calendar/CalendarBookingCelebration';
import { ADMIN_MODULE_PRICING_LABEL } from '@/features/dashboard/bookings/lib/adminModuleLabels';
import { buildOccupancyByDay } from '@/features/dashboard/bookings/components/calendar/calendarDateUtils';
import { FeatureStatusDot } from '@/components/feature-availability/FeatureStatusDot';
import { TierBadgeAnchor } from '@/features/dashboard/plans/components/TierBadge';
import { ChannelSyncDialog } from '@/features/dashboard/pricing/components/ChannelSyncDialog';
import { PricingCalendarBookingModal } from '@/features/dashboard/pricing/components/PricingCalendarBookingModal';
import { PricingCalendarGrid } from '@/features/dashboard/pricing/components/PricingCalendarGrid';
import { PricingDateModal } from '@/features/dashboard/pricing/components/PricingDateModal';
import { PricingRatesFormCard } from '@/features/dashboard/pricing/components/PricingRatesFormCard';
import { PricingSaveDialog } from '@/features/dashboard/pricing/components/PricingSaveDialog';
import { PricingStatsRow } from '@/features/dashboard/pricing/components/PricingStatsRow';
import { useFeatureAvailability } from '@/lib/featureAvailability/useFeatureAvailability';
import { useFeatureGate } from '@/features/dashboard/plans/hooks/useFeatureGate';
import { CHANNEL_SYNC_OPEN_PARAM } from '@/features/dashboard/notifications/lib/notificationsPaths';
import { pricingCalendarFormGridClassName } from '@/features/dashboard/pricing/lib/pricingCalendarLayout';
import { useDashboardCompactChrome } from '@/features/dashboard/lib/dashboardChromeContext';
import { SmartPricingDialog } from '@/features/dashboard/pricing/components/SmartPricingDialog';
import {
  usePropertyPricing,
  useSavePropertyPricing,
} from '@/features/dashboard/pricing/hooks/usePropertyPricing';
import { findHolidayRuleForDate } from '@/features/dashboard/pricing/lib/phHolidayRules';
import { distinctBaseRates } from '@/features/dashboard/pricing/lib/pricingRangeSummary';
import {
  contiguousDateRanges,
  dateKey,
  mergeDateRateOverrides,
} from '@/features/dashboard/pricing/lib/pricingCalendarUtils';
import {
  propertyPricingDefaultsFromDto,
  resolveBookingNightlyForDate,
  resolveBookingRateTotal,
  resolveNightlyRateForDate,
  resolveHolidayRules,
  type PropertyPricingDefaults,
} from '@/features/dashboard/pricing/lib/pricingCompute';
import {
  DEFAULT_WEEKDAY_NIGHTLY_RATE,
  DEFAULT_WEEKEND_NIGHTLY_RATE,
  feesFromPricingDefaults,
  INITIAL_PROPERTY_FEES,
  type PropertyFeeConfig,
  type PropertyFeeId,
} from '@/features/dashboard/pricing/lib/pricingDefaults';
import {
  buildFeesOnlySavePatch,
  buildPricingSavePatch,
  dateOverridesRecordFromMap,
  pricingBaselineFromDefaults,
  pricingFormHasBaseRateChanges,
  pricingFormHasFeeChanges,
  type PricingFormBaseline,
  type PricingSaveOptions,
} from '@/features/dashboard/pricing/lib/pricingSave';
import type {
  PropertyPricingCalendarBooking,
  PropertyPricingDto,
} from '@/features/dashboard/pricing/lib/propertyPricingApi';
import { usePropertyPermissions } from '@/features/dashboard/team/hooks/usePropertyPermissions';
import { hasPropertyPermission } from '@/features/dashboard/team/lib/propertyPermissions';

import { AdminMobilePage } from '@/components/mobile/MobileBrandHero';
import {
  MobileHeroActionMenu,
  type MobileHeroActionMenuItem,
} from '@/components/mobile/MobileHeroActionButton';
import { PricingPageBodySkeleton } from '@/components/skeletons/PricingSkeleton';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';

/** A viewed month at/above this many bookings triggers the busy-month celebration. */
const BUSY_MONTH_CELEBRATION_THRESHOLD = 20;

export function PropertyPricingPage() {
  const compactChrome = useDashboardCompactChrome();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: access } = usePropertyPermissions();
  const permissions = access?.permissions;
  const canEditRates = hasPropertyPermission(permissions, 'pricing.rates:edit');
  const canSmartPricing = hasPropertyPermission(permissions, 'pricing.smartPricing:edit');
  const canBlockDates = hasPropertyPermission(permissions, 'pricing.blocks:add');
  const canUnblockDates = hasPropertyPermission(permissions, 'pricing.blocks:delete');
  const canViewChannels = hasPropertyPermission(permissions, 'pricing.channels:view');
  const canEditChannels = hasPropertyPermission(permissions, 'pricing.channels:edit');
  const canCopyGuestFormLink = hasPropertyPermission(permissions, 'bookings.detail.workflow:edit');
  const canSelectDates = canEditRates || canBlockDates || canUnblockDates;
  // Hooks: must run before the loading / error early returns below.
  const smartPricingGate = useFeatureGate('smartPricing');
  const calendarSyncGate = useFeatureGate('calendarSync');
  const channelSyncAvailability = useFeatureAvailability('pricing.channel_sync');
  const showChannelSyncTierBadge =
    channelSyncAvailability.available && !channelSyncAvailability.isLoading;

  const [channelSyncOpen, setChannelSyncOpen] = useState(false);
  const [smartPricingOpen, setSmartPricingOpen] = useState(false);

  // Deep link from calendar_conflict / calendar_sync_failing notifications.
  useEffect(() => {
    if (!canViewChannels) return;
    if (searchParams.get(CHANNEL_SYNC_OPEN_PARAM) !== '1') return;
    setChannelSyncOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete(CHANNEL_SYNC_OPEN_PARAM);
    setSearchParams(next, { replace: true });
  }, [canViewChannels, searchParams, setSearchParams]);

  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const {
    data: pricingData,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = usePropertyPricing(currentMonth);
  const saveMutation = useSavePropertyPricing();

  const [selectedDates, setSelectedDates] = useState<Date[]>([]);
  const [isSelecting, setIsSelecting] = useState(false);
  const justSelectedRef = useRef(false);
  const selectedDatesRef = useRef(selectedDates);
  selectedDatesRef.current = selectedDates;

  const [weekdayRate, setWeekdayRate] = useState(DEFAULT_WEEKDAY_NIGHTLY_RATE);
  const [weekendRate, setWeekendRate] = useState(DEFAULT_WEEKEND_NIGHTLY_RATE);
  const holidayRuleDtos = pricingData?.holidayRules;
  const [bookedDateKeys, setBookedDateKeys] = useState<Set<string>>(() => new Set());
  const [blockedDateKeys, setBlockedDateKeys] = useState<Set<string>>(() => new Set());
  // Nights blocked by an OTA calendar feed — shown on the grid but not selectable
  // or editable here; they clear only when the feed drops them or is removed.
  const [importedBlockedDateKeys, setImportedBlockedDateKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [customDatePrices, setCustomDatePrices] = useState<Map<string, number>>(() => new Map());
  const [fees, setFees] = useState<PropertyFeeConfig[]>(() =>
    INITIAL_PROPERTY_FEES.map((fee) => ({ ...fee }))
  );

  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  /** `leave` = the unsaved-changes prompt asked for a save; resolve it after the scope choice. */
  const [saveDialogIntent, setSaveDialogIntent] = useState<'manual' | 'leave'>('manual');
  const leaveSaveResolveRef = useRef<((saved: boolean) => void) | null>(null);
  const [newPrice, setNewPrice] = useState('');
  const [hasChanges, setHasChanges] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<PropertyPricingCalendarBooking | null>(
    null
  );
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const hydratedRef = useRef(false);
  const baselineRef = useRef<PricingFormBaseline | null>(null);

  const syncBaselineFromDto = useCallback((data: NonNullable<typeof pricingData>) => {
    baselineRef.current = pricingBaselineFromDefaults(propertyPricingDefaultsFromDto(data));
  }, []);

  useEffect(() => {
    if (!pricingData) return;

    setBookedDateKeys(new Set(pricingData.bookedDateKeys));
    setBlockedDateKeys(new Set(pricingData.blockedDateKeys));
    setImportedBlockedDateKeys(new Set(pricingData.importedBlockedDateKeys));
    // Date overrides save immediately (no draft), so they follow every fetch: a month
    // change and a background refetch must never leave the last month's prices on screen.
    setCustomDatePrices(new Map(Object.entries(pricingData.dateOverrides)));

    if (hasChanges || hydratedRef.current) return;

    const defaults = propertyPricingDefaultsFromDto(pricingData);
    setWeekdayRate(defaults.weekdayNightlyRate);
    setWeekendRate(defaults.weekendNightlyRate);
    setFees(feesFromPricingDefaults(defaults));
    syncBaselineFromDto(pricingData);
    hydratedRef.current = true;
  }, [pricingData, hasChanges, syncBaselineFromDto]);

  const calendarBookings = pricingData?.calendarBookings ?? [];

  // Busy-month celebration: fires once per distinct month reaching the
  // occupied-days threshold, and again on navigating to another month that
  // also qualifies. Occupied days (not distinct booking count) tracks how
  // "full" the month looks on the grid.
  const [celebration, setCelebration] = useState<CalendarBookingCelebrationTrigger | null>(null);
  const celebratedMonthsRef = useRef<Set<string>>(new Set());
  const occupiedDaysThisMonth = pricingData?.bookedDateKeys.length ?? 0;

  useEffect(() => {
    if (isLoading || !pricingData) return;
    if (occupiedDaysThisMonth < BUSY_MONTH_CELEBRATION_THRESHOLD) return;
    const monthKey = format(currentMonth, 'yyyy-MM');
    if (celebratedMonthsRef.current.has(monthKey)) return;
    celebratedMonthsRef.current.add(monthKey);
    setCelebration({
      key: monthKey,
      count: occupiedDaysThisMonth,
      unitLabel: 'days booked',
      fullyBooked: occupiedDaysThisMonth >= getDaysInMonth(currentMonth),
    });
  }, [isLoading, pricingData, occupiedDaysThisMonth, currentMonth]);

  const pricingDefaults = useMemo((): PropertyPricingDefaults => {
    return {
      weekdayNightlyRate: weekdayRate,
      weekendNightlyRate: weekendRate,
      downPayment: 0,
      securityDeposit: 0,
      petFee: 0,
      parkingRateGuest: 0,
      guestAdditionalFee: 0,
    };
  }, [weekdayRate, weekendRate]);

  const dateOverridesRecord = useMemo(
    () => Object.fromEntries(customDatePrices.entries()),
    [customDatePrices]
  );

  const smartRecommendations = pricingData?.smartRecommendations;
  const smartPricingEnabled = pricingData?.smartPricingEnabled ?? false;

  const nightlyRateOptions = useMemo(
    () => ({
      dateOverrides: dateOverridesRecord,
      holidayRules: holidayRuleDtos,
      smartRecommendations,
    }),
    [dateOverridesRecord, holidayRuleDtos, smartRecommendations]
  );

  const bookingsByDay = useMemo(
    () =>
      buildOccupancyByDay(
        calendarBookings,
        (row) => row.check_in_date,
        (row) => row.check_out_date
      ),
    [calendarBookings]
  );

  const getPriceForDate = useCallback(
    (date: Date) => {
      const key = dateKey(date);
      const booking = bookingsByDay.get(key)?.[0];
      const isBooked = bookedDateKeys.has(key);
      const isImported = importedBlockedDateKeys.has(key);
      const isBlocked = blockedDateKeys.has(key) || isImported;

      if (booking) {
        return {
          price: resolveBookingNightlyForDate(booking, date, pricingDefaults, nightlyRateOptions),
          isCustom: false as const,
          isBooked: true,
          isBlocked,
          isImported,
          isSmart: false as const,
        };
      }

      const customPrice = customDatePrices.get(key);
      if (customPrice !== undefined) {
        return {
          price: customPrice,
          isCustom: true as const,
          isBooked,
          isBlocked,
          isImported,
          isSmart: false as const,
        };
      }

      const isSmart =
        smartPricingEnabled && smartRecommendations?.[key] !== undefined && !isBooked && !isBlocked;
      const rule = findHolidayRuleForDate(date, resolveHolidayRules(holidayRuleDtos));
      const price = resolveNightlyRateForDate(date, pricingDefaults, nightlyRateOptions);

      if (rule) {
        return { price, rule, isCustom: false as const, isBooked, isBlocked, isImported, isSmart };
      }

      return { price, isCustom: false as const, isBooked, isBlocked, isImported, isSmart };
    },
    [
      bookingsByDay,
      bookedDateKeys,
      blockedDateKeys,
      importedBlockedDateKeys,
      customDatePrices,
      holidayRuleDtos,
      pricingDefaults,
      nightlyRateOptions,
      smartPricingEnabled,
      smartRecommendations,
    ]
  );

  const getBookingDisplayTotal = useCallback(
    (booking: PropertyPricingCalendarBooking) =>
      resolveBookingRateTotal(booking, pricingDefaults, nightlyRateOptions),
    [pricingDefaults, nightlyRateOptions]
  );

  const openBookingModal = useCallback((booking: PropertyPricingCalendarBooking) => {
    setSelectedBooking(booking);
    setBookingModalOpen(true);
  }, []);

  const selectionMode = useMemo<'available' | 'blocked'>(() => {
    const first = selectedDates[0];
    return first && blockedDateKeys.has(dateKey(first)) ? 'blocked' : 'available';
  }, [selectedDates, blockedDateKeys]);

  const openDateModal = useCallback(
    (dates: Date[]) => {
      if (dates.length === 0) {
        setDateModalOpen(false);
        setNewPrice('');
        return;
      }
      const first = [...dates].sort((a, b) => a.getTime() - b.getTime())[0];
      if (first) {
        setNewPrice(String(getPriceForDate(first).price));
      }
      setDateModalOpen(true);
    },
    [getPriceForDate]
  );

  const handleDateClick = (date: Date) => {
    if (
      isBefore(date, startOfToday()) ||
      !canSelectDates ||
      bookedDateKeys.has(dateKey(date)) ||
      importedBlockedDateKeys.has(dateKey(date))
    ) {
      return;
    }
    if (justSelectedRef.current) {
      justSelectedRef.current = false;
      return;
    }

    const clickedIsBlocked = blockedDateKeys.has(dateKey(date));
    const firstSelected = selectedDates[0];
    const kindMismatch =
      firstSelected != null && blockedDateKeys.has(dateKey(firstSelected)) !== clickedIsBlocked;

    let next: Date[];
    if (kindMismatch) {
      next = [date];
    } else if (selectedDates.some((d) => isSameDay(d, date))) {
      next = selectedDates.filter((d) => !isSameDay(d, date));
    } else {
      next = [...selectedDates, date];
    }
    setSelectedDates(next);
    openDateModal(next);
  };

  const handleDateMouseDown = (date: Date) => {
    if (
      isBefore(date, startOfToday()) ||
      !canSelectDates ||
      bookedDateKeys.has(dateKey(date)) ||
      importedBlockedDateKeys.has(dateKey(date))
    ) {
      return;
    }
    setIsSelecting(true);
    justSelectedRef.current = true;
    const next = [date];
    setSelectedDates(next);
  };

  const handleDateMouseEnter = (date: Date) => {
    if (
      !isSelecting ||
      isBefore(date, startOfToday()) ||
      !canSelectDates ||
      bookedDateKeys.has(dateKey(date)) ||
      importedBlockedDateKeys.has(dateKey(date))
    ) {
      return;
    }
    const firstDate = selectedDates[0];
    if (!firstDate) return;

    const anchorIsBlocked = blockedDateKeys.has(dateKey(firstDate));
    const forward = firstDate <= date;
    const ordered = forward
      ? eachDayOfInterval({ start: firstDate, end: date })
      : eachDayOfInterval({ start: date, end: firstDate }).reverse();

    const range: Date[] = [];
    for (const d of ordered) {
      if (isBefore(d, startOfToday())) continue;
      const key = dateKey(d);
      if (bookedDateKeys.has(key) || importedBlockedDateKeys.has(key)) break;
      if (blockedDateKeys.has(key) !== anchorIsBlocked) break;
      range.push(d);
    }
    setSelectedDates(range);
  };

  const handleSelectionEnd = () => {
    if (!isSelecting) return;
    setIsSelecting(false);
    setTimeout(() => {
      justSelectedRef.current = false;
    }, 100);
    if (selectedDatesRef.current.length > 0) {
      openDateModal(selectedDatesRef.current);
    }
  };

  const clearSelection = () => {
    setSelectedDates([]);
    setNewPrice('');
    setDateModalOpen(false);
  };

  const persistDateOverrides = (next: Map<string, number>, onSuccess?: () => void) => {
    saveMutation.mutate(
      { dateOverrides: dateOverridesRecordFromMap(next) },
      {
        onSuccess: (data) => {
          setCustomDatePrices(new Map(Object.entries(data.dateOverrides)));
          onSuccess?.();
        },
      }
    );
  };

  const baseNightlyForDate = useCallback(
    (date: Date) => {
      const key = dateKey(date);
      const overridesWithout = { ...dateOverridesRecord };
      delete overridesWithout[key];
      return resolveNightlyRateForDate(date, pricingDefaults, {
        dateOverrides: overridesWithout,
        holidayRules: holidayRuleDtos,
      });
    },
    [dateOverridesRecord, pricingDefaults, holidayRuleDtos]
  );

  const applyCustomPrice = () => {
    if (!canEditRates) return;
    if (!newPrice.trim() || selectedDates.length === 0) return;
    const price = parseFloat(newPrice);
    if (!Number.isFinite(price) || price < 0) return;

    const next = mergeDateRateOverrides(customDatePrices, selectedDates, price, baseNightlyForDate);
    persistDateOverrides(next, clearSelection);
  };

  const resetSelectedToDefault = () => {
    if (!canEditRates) return;
    const next = new Map(customDatePrices);
    selectedDates.forEach((date) => {
      next.delete(format(date, 'yyyy-MM-dd'));
    });
    persistDateOverrides(next, clearSelection);
  };

  const blockSelected = async () => {
    if (selectedDates.length === 0 || !canBlockDates) return;

    // Revalidate against current state right before mutating — availability may
    // have refreshed (new booking, or a date rolling into the past) since the
    // modal opened with a stale selection.
    const today = startOfToday();
    const stillBlockable = selectedDates.every((date) => {
      const key = dateKey(date);
      return !isBefore(date, today) && !bookedDateKeys.has(key) && !blockedDateKeys.has(key);
    });
    if (!stillBlockable) {
      toast.error('Dates unavailable');
      clearSelection();
      return;
    }

    const ranges = contiguousDateRanges(selectedDates);
    try {
      let lastData: PropertyPricingDto | undefined;
      for (const range of ranges) {
        lastData = await saveMutation.mutateAsync({ blockRange: range });
      }
      if (lastData) setBlockedDateKeys(new Set(lastData.blockedDateKeys));
      clearSelection();
    } catch {
      // toast handled by mutation onError
    }
  };

  const unblockSelected = () => {
    if (selectedDates.length === 0 || !canUnblockDates) return;
    saveMutation.mutate(
      { unblockDateKeys: selectedDates.map((date) => dateKey(date)) },
      {
        onSuccess: (data) => {
          setBlockedDateKeys(new Set(data.blockedDateKeys));
          clearSelection();
        },
      }
    );
  };

  const updateFeeAmount = (feeId: PropertyFeeId, amount: number) => {
    setFees((prev) => prev.map((f) => (f.id === feeId ? { ...f, amount } : f)));
    setHasChanges(true);
  };

  const savePricing = async (options: PricingSaveOptions): Promise<boolean> => {
    const patch = buildPricingSavePatch(
      {
        weekdayRate,
        weekendRate,
        fees,
        customDatePrices,
        currentMonth,
        holidayRuleDtos,
        bookedDateKeys,
      },
      options
    );

    try {
      const data = await saveMutation.mutateAsync(patch);
      setHasChanges(false);
      setSaveDialogOpen(false);
      setCustomDatePrices(new Map(Object.entries(data.dateOverrides)));
      syncBaselineFromDto(data);
      if (options.baseRateScope === 'all_future') {
        const defaults = propertyPricingDefaultsFromDto(data);
        setWeekdayRate(defaults.weekdayNightlyRate);
        setWeekendRate(defaults.weekendNightlyRate);
      }
      setFees(feesFromPricingDefaults(propertyPricingDefaultsFromDto(data)));
      return true;
    } catch {
      return false;
    }
  };

  const settleLeaveSave = (saved: boolean) => {
    const resolve = leaveSaveResolveRef.current;
    leaveSaveResolveRef.current = null;
    resolve?.(saved);
  };

  const handleSaveConfirm = async (options: PricingSaveOptions) => {
    const saved = await savePricing(options);
    if (saveDialogIntent === 'leave') {
      setSaveDialogIntent('manual');
      settleLeaveSave(saved);
    }
  };

  const handleSaveDialogOpenChange = (open: boolean) => {
    setSaveDialogOpen(open);
    if (open) return;
    // Cancel / Escape from the leave prompt keeps the host on the page.
    if (saveDialogIntent === 'leave') {
      setSaveDialogIntent('manual');
      settleLeaveSave(false);
    }
  };

  /**
   * Unsaved base rates + "Save & leave": ask for the scope instead of silently applying
   * every future night. Resolves once the host confirms or cancels the dialog.
   */
  const requestScopeForLeave = () =>
    new Promise<boolean>((resolve) => {
      leaveSaveResolveRef.current = resolve;
      setSaveDialogIntent('leave');
      setSaveDialogOpen(true);
    });

  const saveFeesOnly = async (): Promise<boolean> => {
    try {
      const data = await saveMutation.mutateAsync(buildFeesOnlySavePatch(fees));
      setHasChanges(false);
      syncBaselineFromDto(data);
      setFees(feesFromPricingDefaults(propertyPricingDefaultsFromDto(data)));
      return true;
    } catch {
      return false;
    }
  };

  const handleFeesOnlySave = () => {
    const baseline = baselineRef.current;
    if (!baseline || !pricingFormHasFeeChanges(baseline, fees)) return;

    void saveFeesOnly();
  };

  const handleSaveClick = () => {
    const baseline = baselineRef.current;
    if (!baseline) return;

    if (pricingFormHasBaseRateChanges(baseline, weekdayRate, weekendRate)) {
      setSaveDialogOpen(true);
      return;
    }

    if (pricingFormHasFeeChanges(baseline, fees)) {
      handleFeesOnlySave();
    }
  };

  /** Down payment + security deposit: additive, and actually paid up front. */
  const dueAtBooking = useMemo(
    () =>
      fees
        .filter((fee) => fee.id === 'down_payment' || fee.id === 'security_deposit')
        .reduce((sum, fee) => sum + (Number.isFinite(fee.amount) ? fee.amount : 0), 0),
    [fees]
  );

  /** Overrides for the visible month only, so the card matches the grid. */
  const customDatesInView = useMemo(() => {
    const monthKey = format(currentMonth, 'yyyy-MM');
    return [...customDatePrices.keys()].filter((key) => key.startsWith(monthKey)).length;
  }, [customDatePrices, currentMonth]);

  /** Distinct base rates across the selected nights, for the mixed-rate note. */
  const selectedBaseRates = useMemo(
    () => distinctBaseRates(selectedDates, baseNightlyForDate),
    [selectedDates, baseNightlyForDate]
  );

  /** Holiday / season rule on the first selected night (touch users have no hover tooltip). */
  const firstSelectedRuleName = useMemo(() => {
    if (selectedDates.length === 0) return null;
    const first = [...selectedDates].sort((a, b) => a.getTime() - b.getTime())[0];
    return first
      ? (findHolidayRuleForDate(first, resolveHolidayRules(holidayRuleDtos))?.name ?? null)
      : null;
  }, [selectedDates, holidayRuleDtos]);

  const suggestedPrice = useMemo(() => {
    if (selectedDates.length === 0) return weekdayRate;
    const first = [...selectedDates].sort((a, b) => a.getTime() - b.getTime())[0];
    return first ? baseNightlyForDate(first) : weekdayRate;
  }, [baseNightlyForDate, selectedDates, weekdayRate]);

  const baselineForGuard = baselineRef.current;
  const baseRatesDirty =
    baselineForGuard != null &&
    pricingFormHasBaseRateChanges(baselineForGuard, weekdayRate, weekendRate);
  const feesDirty = baselineForGuard != null && pricingFormHasFeeChanges(baselineForGuard, fees);
  // Derived from the baseline, so typing a value back to the original clears Save and the
  // leave prompt. `hasChanges` only protects the first hydration.
  const formDirty = baseRatesDirty || feesDirty;

  useUnsavedChangesGuard({
    isDirty: formDirty,
    enabled: canEditRates,
    onSave: () => (baseRatesDirty ? requestScopeForLeave() : saveFeesOnly()),
  });

  if (isLoading && !hydratedRef.current) {
    return (
      <AdminMobilePage
        title={ADMIN_MODULE_PRICING_LABEL}
        titleId="pricing-heading"
        heroTrailing={
          canSmartPricing || canViewChannels ? (
            <Skeleton className="size-9 shrink-0 rounded-full" />
          ) : undefined
        }
        desktopActions={
          canSmartPricing || canViewChannels ? (
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
              {canSmartPricing ? <Skeleton className="h-11 w-full rounded-lg sm:w-36" /> : null}
              {canViewChannels ? <Skeleton className="h-11 w-full rounded-lg sm:w-32" /> : null}
            </div>
          ) : undefined
        }
        desktopActionsClassName="w-full sm:w-auto"
      >
        <PricingPageBodySkeleton statsCount={4} />
      </AdminMobilePage>
    );
  }

  if (isError) {
    return (
      <AdminMobilePage title={ADMIN_MODULE_PRICING_LABEL} titleId="pricing-heading">
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/5 flex flex-col items-start gap-3 rounded-xl border p-4"
        >
          <div className="space-y-1">
            <p className="text-foreground text-sm font-semibold">Could not load pricing</p>
            <p className="text-muted-foreground text-sm">
              {(error as Error)?.message ?? 'Try again in a moment.'}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px]"
            onClick={() => void refetch()}
          >
            Try again
          </Button>
        </div>
      </AdminMobilePage>
    );
  }

  const heroItems: MobileHeroActionMenuItem[] = [
    ...(canSmartPricing
      ? [
          {
            key: 'smart-pricing',
            label: smartPricingGate.canUse ? 'Smart Pricing' : 'Smart Pricing · Pro',
            Icon: Wand2,
            onSelect: () => setSmartPricingOpen(true),
          },
        ]
      : []),
    ...(canViewChannels
      ? [
          {
            key: 'channel-sync',
            label:
              !channelSyncAvailability.available && !channelSyncAvailability.isLoading
                ? 'Channel sync · paused'
                : calendarSyncGate.canUse
                  ? 'Channel sync'
                  : 'Channel sync · Pro',
            Icon: CalendarRange,
            onSelect: () => setChannelSyncOpen(true),
          },
        ]
      : []),
  ];
  const heroTrailing =
    heroItems.length > 0 ? (
      <MobileHeroActionMenu items={heroItems} label="Pricing actions" />
    ) : undefined;

  const desktopActions =
    canViewChannels || canSmartPricing ? (
      <span className="inline-flex items-center gap-2">
        {canSmartPricing ? (
          <TierBadgeAnchor feature="smartPricing">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSmartPricingOpen(true)}
              className="min-h-[44px] gap-1.5"
            >
              <Wand2 className="size-4" aria-hidden />
              Smart Pricing
            </Button>
          </TierBadgeAnchor>
        ) : null}
        {canViewChannels ? (
          showChannelSyncTierBadge ? (
            <TierBadgeAnchor feature="calendarSync">
              <Button
                type="button"
                variant="outline"
                onClick={() => setChannelSyncOpen(true)}
                className="min-h-[44px] gap-1.5"
              >
                <CalendarRange className="size-4" aria-hidden />
                Channel sync
                {!channelSyncAvailability.available ? <FeatureStatusDot className="ml-1" /> : null}
              </Button>
            </TierBadgeAnchor>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => setChannelSyncOpen(true)}
              className="min-h-[44px] gap-1.5"
            >
              <CalendarRange className="size-4" aria-hidden />
              Channel sync
              <FeatureStatusDot className="ml-1" />
            </Button>
          )
        ) : null}
      </span>
    ) : undefined;

  return (
    <>
      <AdminMobilePage
        title={ADMIN_MODULE_PRICING_LABEL}
        titleId="pricing-heading"
        heroTrailing={heroTrailing}
        desktopActions={desktopActions}
      >
        {isLoading && !hydratedRef.current ? (
          <PricingPageBodySkeleton />
        ) : (
          <>
            <PricingStatsRow
              weekdayRate={weekdayRate}
              weekendRate={weekendRate}
              customDatesCount={customDatesInView}
              dueAtBooking={dueAtBooking}
              smartDatesCount={
                smartPricingEnabled ? Object.keys(smartRecommendations ?? {}).length : 0
              }
            />

            <div className={pricingCalendarFormGridClassName(compactChrome)}>
              <PricingCalendarGrid
                currentMonth={currentMonth}
                selectedDates={selectedDates}
                bookings={calendarBookings}
                onMonthChange={setCurrentMonth}
                onDateClick={handleDateClick}
                onDateMouseDown={handleDateMouseDown}
                onDateMouseEnter={handleDateMouseEnter}
                onSelectionEnd={handleSelectionEnd}
                onBookingClick={openBookingModal}
                getPriceForDate={getPriceForDate}
                getBookingStayTotal={getBookingDisplayTotal}
                isRefreshing={isFetching && !isLoading}
              />

              <div className="lg:sticky lg:top-5">
                <PricingRatesFormCard
                  weekdayRate={weekdayRate}
                  weekendRate={weekendRate}
                  fees={fees}
                  readOnly={!canEditRates}
                  hasChanges={formDirty}
                  saving={saveMutation.isPending}
                  onWeekdayChange={(value) => {
                    setWeekdayRate(value);
                    setHasChanges(true);
                  }}
                  onWeekendChange={(value) => {
                    setWeekendRate(value);
                    setHasChanges(true);
                  }}
                  onAmountChange={updateFeeAmount}
                  onSaveClick={handleSaveClick}
                />
              </div>
            </div>

            {/* Clearance for the floating Quick Access button on phone. */}
            <div aria-hidden className="h-14 lg:hidden" />
          </>
        )}
      </AdminMobilePage>

      {canViewChannels ? (
        <ChannelSyncDialog
          open={channelSyncOpen}
          onOpenChange={setChannelSyncOpen}
          readOnly={!canEditChannels}
        />
      ) : null}

      {canSmartPricing ? (
        <SmartPricingDialog open={smartPricingOpen} onOpenChange={setSmartPricingOpen} />
      ) : null}

      <PricingDateModal
        open={dateModalOpen && selectedDates.length > 0 && canSelectDates}
        onOpenChange={(open) => {
          setDateModalOpen(open);
          if (!open) clearSelection();
        }}
        mode={selectionMode}
        selectedDates={selectedDates}
        suggestedPrice={suggestedPrice}
        newPrice={newPrice}
        onNewPriceChange={setNewPrice}
        onResetToDefault={resetSelectedToDefault}
        onApply={applyCustomPrice}
        onBlock={canBlockDates ? blockSelected : undefined}
        onUnblock={canUnblockDates ? unblockSelected : undefined}
        saving={saveMutation.isPending}
        canEditRates={canEditRates}
        baseRates={selectedBaseRates}
        firstNightRuleName={firstSelectedRuleName}
      />

      <PricingSaveDialog
        open={saveDialogOpen}
        onOpenChange={handleSaveDialogOpenChange}
        saving={saveMutation.isPending}
        onConfirm={handleSaveConfirm}
      />

      <PricingCalendarBookingModal
        booking={selectedBooking}
        open={bookingModalOpen}
        onOpenChange={setBookingModalOpen}
        displayAmount={selectedBooking ? getBookingDisplayTotal(selectedBooking) : null}
        canCopyGuestFormLink={canCopyGuestFormLink}
      />

      <CalendarBookingCelebration trigger={celebration} onDone={() => setCelebration(null)} />
    </>
  );
}
