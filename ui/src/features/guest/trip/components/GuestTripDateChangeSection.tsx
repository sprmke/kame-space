import { useMemo, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { CalendarClock, ChevronRight, Undo2 } from 'lucide-react';
import { toast } from 'sonner';

import { PublicPropertyCalendar } from '@/features/guest/property/components/PublicPropertyCalendar';
import {
  fetchGuestDateChangeQuote,
  GUEST_TRIP_QUERY_KEY,
  GuestCancellationError,
  requestGuestDateChange,
  withdrawGuestDateChangeRequest,
  type GuestDateChangeQuote,
  type GuestTrip,
} from '@/features/guest/trip/lib/guestTripApi';

import { NoticeCallout } from '@/components/help/NoticeCallout';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  ResponsiveModal,
  ResponsiveModalContent,
  ResponsiveModalFooter,
  ResponsiveModalHeader,
  ResponsiveModalTitle,
} from '@/components/ui/responsive-modal';
import { Textarea } from '@/components/ui/textarea';
import { GuestTripSection } from '@/features/guest/trip/components/GuestTripSection';
import { resolveDateChangeCreditDisplay } from '@/features/guest/trip/lib/dateChangeCreditDisplay';
import { formatBookingDate, formatIsoDate } from '@/utils/format/bookingDisplay';
import { formatMoney } from '@/utils/format/currency';

function formatManila(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function formatYmd(value: string | null | undefined): string {
  const text = String(value ?? '');
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? formatIsoDate(text) : formatBookingDate(text);
}

function toYmd(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

function MoneyLine({ label, value }: { label: string; value: number | null }) {
  if (value == null) return null;
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{formatMoney(value)}</span>
    </div>
  );
}

/**
 * Trip page date change card for a Date change policy. One approved change per
 * booking; the host approves every request.
 */
export function GuestTripDateChangeSection({
  trip,
  onChanged,
}: {
  trip: GuestTrip;
  onChanged?: () => void;
}) {
  const queryClient = useQueryClient();
  const dateChange = trip.dateChange;
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'pick' | 'review'>('pick');
  const [checkIn, setCheckIn] = useState<Date | null>(null);
  const [checkOut, setCheckOut] = useState<Date | null>(null);
  const [note, setNote] = useState('');
  const [quote, setQuote] = useState<GuestDateChangeQuote | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: GUEST_TRIP_QUERY_KEY });
    onChanged?.();
  };

  const firstDeadline = useMemo(() => {
    const deadlines = dateChange?.deadlines ?? [];
    return deadlines[0] ?? null;
  }, [dateChange?.deadlines]);

  if (!dateChange?.enabled) return null;

  const request = dateChange.request;
  const openRequest = request?.status === 'open' ? request : null;
  const lastApproved = request?.status === 'approved' ? request : null;
  const lastDeclined = request?.status === 'declined' ? request : null;
  const lastExpired = request?.status === 'expired' ? request : null;
  const usedUp = dateChange.changesUsed >= dateChange.maxChanges;
  const canStart = dateChange.allowed && !openRequest && !usedUp && !lastApproved;

  const resetSheet = () => {
    setStep('pick');
    setQuote(null);
    setNote('');
    setAgreed(false);
  };

  const startChange = () => {
    resetSheet();
    setCheckIn(null);
    setCheckOut(null);
    setOpen(true);
  };

  const loadQuote = async () => {
    if (!checkIn || !checkOut) return;
    setLoadingQuote(true);
    try {
      const next = await fetchGuestDateChangeQuote(trip.bookingId, toYmd(checkIn), toYmd(checkOut));
      if (!next.allowed) {
        toast.error(
          next.blockReason === 'outside_window' && dateChange?.windowEndYmd
            ? `Your new check-in must be on or before ${formatYmd(dateChange.windowEndYmd)}.`
            : next.blockReason === 'in_past'
              ? 'Pick a check-in date in the future.'
              : 'Those dates cannot be rescheduled. Pick different dates.'
        );
        return;
      }
      if (!next.available) {
        toast.error('Those dates are already booked. Pick different dates.');
        return;
      }
      setAgreed(false);
      setQuote(next);
      setStep('review');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not quote those dates');
    } finally {
      setLoadingQuote(false);
    }
  };

  const send = async () => {
    if (!checkIn || !checkOut) return;
    setBusy(true);
    try {
      await requestGuestDateChange({
        bookingId: trip.bookingId,
        checkIn: toYmd(checkIn),
        checkOut: toYmd(checkOut),
        guestNote: note,
        quoteFingerprint: quote?.fingerprint,
      });
      toast.success('Request sent to your host');
      setOpen(false);
      resetSheet();
      await refresh();
    } catch (err) {
      if (err instanceof GuestCancellationError && err.code === 'cancellation_request_open') {
        toast.error('You have a cancellation request open. Withdraw it first.');
      } else if (err instanceof GuestCancellationError && err.code === 'quote_changed') {
        toast.error('The reschedule terms changed. Review the updated quote and confirm again.');
        setAgreed(false);
        setQuote(null);
        setStep('pick');
      } else {
        toast.error(err instanceof Error ? err.message : 'Could not send the request');
      }
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async () => {
    setBusy(true);
    try {
      await withdrawGuestDateChangeRequest(trip.bookingId);
      toast.success('Request withdrawn');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not withdraw the request');
    } finally {
      setBusy(false);
    }
  };

  const feesPaidAgain = quote?.feesNotCarriedPhp ?? 0;
  const paidAgain = feesPaidAgain + (quote?.parkingNotCarriedPhp ?? 0);
  const percentFee = Math.max(0, (quote?.feePhp ?? 0) - (quote?.flatFeePhp ?? 0));
  const { newStayTotalPhp, movedCreditPhp, unusedCreditPhp } =
    resolveDateChangeCreditDisplay(quote);

  const flatFee = dateChange.rescheduleFeePhp ?? 0;
  const deadlineLabel = firstDeadline
    ? firstDeadline.refundPercent >= 100
      ? flatFee > 0
        ? `${formatMoney(flatFee)} reschedule fee until ${formatManila(firstDeadline.deadlineIso)}`
        : `Free to reschedule until ${formatManila(firstDeadline.deadlineIso)}`
      : `${100 - firstDeadline.refundPercent}% reschedule fee${
          flatFee > 0 ? ` plus ${formatMoney(flatFee)}` : ''
        } until ${formatManila(firstDeadline.deadlineIso)}`
    : null;

  const blockedCopy =
    dateChange.blockReason === 'after_last_deadline'
      ? 'The deadline to reschedule has passed.'
      : dateChange.blockReason === 'change_used'
        ? 'You have already rescheduled this booking.'
        : dateChange.blockReason === 'external'
          ? 'Reschedule on the channel where you booked.'
          : dateChange.blockReason === 'status'
            ? 'This booking can no longer be rescheduled.'
            : dateChange.blockReason === 'unset_policy'
              ? 'Your host has not set reschedule terms.'
              : dateChange.blockReason === 'policy_not_date_change'
                ? 'This booking has a refund policy instead.'
                : null;

  return (
    <GuestTripSection id="change-dates" title="Reschedule">
      {openRequest ? (
        <div className="space-y-3">
          <p className="text-sm">
            Reschedule requested: {formatYmd(openRequest.fromCheckIn)} to{' '}
            {formatYmd(openRequest.fromCheckOut)} → {formatYmd(openRequest.toCheckIn)} to{' '}
            {formatYmd(openRequest.toCheckOut)}. Waiting for your host.
          </p>
          <p className="text-muted-foreground text-xs">
            Your current dates stay booked until your host approves.
          </p>
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px] w-full"
            onClick={withdraw}
            loading={busy}
          >
            <Undo2 className="mr-2 size-4" aria-hidden />
            Withdraw request
          </Button>
        </div>
      ) : lastApproved ? (
        <div className="space-y-1">
          <p className="text-sm">Your new dates are confirmed.</p>
          <p className="text-muted-foreground text-xs">
            You have already rescheduled. Your host may ask for documents again for the new dates.
          </p>
        </div>
      ) : lastDeclined ? (
        <div className="space-y-2">
          <p className="text-sm">Your host could not approve the reschedule.</p>
          {lastDeclined.hostMessage ? (
            <p className="text-muted-foreground text-sm">{lastDeclined.hostMessage}</p>
          ) : null}
          {canStart ? (
            <Button type="button" variant="outline" className="min-h-[44px]" onClick={startChange}>
              Try other dates
            </Button>
          ) : null}
        </div>
      ) : lastExpired ? (
        <p className="text-sm">
          Your request expired at check-in. Your original dates stayed booked.
        </p>
      ) : canStart ? (
        <div className="space-y-3">
          {deadlineLabel ? (
            <div className="bg-muted/40 flex items-start gap-2 rounded-xl p-3 text-sm">
              <CalendarClock className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                {deadlineLabel}
                {dateChange.windowEndYmd ? (
                  <>
                    {'. '}Your new check-in must be on or before{' '}
                    {formatYmd(dateChange.windowEndYmd)}.
                  </>
                ) : (
                  <>{'. '}Your new check-in can be any date.</>
                )}
              </span>
            </div>
          ) : null}
          <p className="text-muted-foreground text-xs">
            You can reschedule once, and your host approves it. Your stay payment moves to the new
            dates. Pet, parking and extra fees are paid again.
          </p>
          <Button type="button" className="min-h-[44px]" onClick={startChange}>
            Reschedule
            <ChevronRight className="ml-1 size-4" aria-hidden />
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-muted-foreground text-sm">
            {blockedCopy ?? 'Rescheduling is not available for this booking.'}
          </p>
          {trip.contact.email ? (
            <a
              className="text-primary text-sm underline-offset-4 hover:underline"
              href={`mailto:${trip.contact.email}`}
            >
              Message your host
            </a>
          ) : null}
        </div>
      )}

      <ResponsiveModal
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) resetSheet();
        }}
      >
        <ResponsiveModalContent sheetLayout="split">
          <ResponsiveModalHeader className="border-border shrink-0 border-b px-4 py-3 sm:px-5">
            <ResponsiveModalTitle>
              {step === 'review' ? 'Review new dates' : 'Pick new dates'}
            </ResponsiveModalTitle>
          </ResponsiveModalHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
            {step === 'pick' ? (
              <div className="space-y-3">
                <PublicPropertyCalendar
                  propertyName={trip.property.name}
                  propertySlug={trip.property.slug}
                  value={{ checkIn, checkOut }}
                  onDatesChange={(nextIn, nextOut) => {
                    setCheckIn(nextIn);
                    setCheckOut(nextOut);
                    setAgreed(false);
                  }}
                  showBookingAction={false}
                  compact
                />
                <p className="text-muted-foreground text-xs">
                  {checkIn && checkOut
                    ? `${format(checkIn, 'MMM d')} to ${format(checkOut, 'MMM d, yyyy')}`
                    : 'Pick a new check-in and check-out.'}
                </p>
              </div>
            ) : quote ? (
              <div className="space-y-4">
                <div className="bg-muted/40 space-y-1 rounded-xl p-3">
                  <p className="text-sm font-medium">
                    {formatYmd(trip.stay.checkInDate)} to {formatYmd(trip.stay.checkOutDate)} →{' '}
                    {checkIn ? format(checkIn, 'MMM d, yyyy') : ''} to{' '}
                    {checkOut ? format(checkOut, 'MMM d, yyyy') : ''}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {quote.nightsBefore} nights → {quote.nightsAfter} nights
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border p-3">
                  <p className="text-xs font-medium">What happens to what you paid</p>
                  <MoneyLine label="Stay payment moved to new dates" value={movedCreditPhp} />
                  {unusedCreditPhp > 0 ? (
                    <MoneyLine label="Unused credit (not refunded)" value={unusedCreditPhp} />
                  ) : null}
                  {percentFee > 0 ? (
                    <MoneyLine label="Kept as reschedule fee" value={percentFee} />
                  ) : null}
                  {paidAgain > 0 ? (
                    <MoneyLine label="Pet, extra and parking fees (not moved)" value={paidAgain} />
                  ) : null}
                </div>

                <div className="space-y-1 rounded-xl border p-3">
                  <p className="mb-1 text-xs font-medium">What you pay at check-in</p>
                  <MoneyLine label="New total (estimate)" value={newStayTotalPhp} />
                  <MoneyLine label="Stay payment already moved" value={-movedCreditPhp} />
                  {feesPaidAgain > 0 ? (
                    <MoneyLine label="Pet and extra fees, paid again" value={feesPaidAgain} />
                  ) : null}
                  {(quote.flatFeePhp ?? 0) > 0 ? (
                    <MoneyLine label="Reschedule fee" value={quote.flatFeePhp ?? 0} />
                  ) : null}
                  <div className="border-border/70 mt-2 flex items-baseline justify-between gap-3 border-t pt-2 text-sm">
                    <span className="font-medium">Balance due at check-in</span>
                    <span className="text-base font-semibold">
                      {formatMoney(quote.newBalancePhp)}
                    </span>
                  </div>
                </div>

                {paidAgain > 0 ? (
                  <NoticeCallout tone="warning">
                    {formatMoney(paidAgain)} you paid for pet, extra or parking fees does not move.
                    You pay it again.
                  </NoticeCallout>
                ) : null}

                {quote.notRefundedPhp > 0 ? (
                  <NoticeCallout tone="warning">
                    {formatMoney(quote.notRefundedPhp)} of what you paid is not refunded.
                  </NoticeCallout>
                ) : null}

                <p className="text-muted-foreground text-xs">
                  Your host confirms the final price. Fees may change.
                </p>

                <label className="border-border/70 flex min-h-[44px] items-start gap-3 rounded-xl border p-3 text-sm">
                  <Checkbox
                    checked={agreed}
                    onCheckedChange={(value) => setAgreed(value === true)}
                    className="mt-0.5"
                    aria-label="I understand the reschedule terms"
                  />
                  <span>
                    I understand I can reschedule only once, my host must approve it, and the fees
                    above apply. Pet, extra and parking fees are paid again.
                  </span>
                </label>

                <div className="space-y-1">
                  <label htmlFor="date-change-note" className="text-sm font-medium">
                    Note to your host (optional)
                  </label>
                  <Textarea
                    id="date-change-note"
                    value={note}
                    rows={2}
                    maxLength={500}
                    onChange={(event) => setNote(event.target.value)}
                  />
                </div>
              </div>
            ) : null}
          </div>

          <ResponsiveModalFooter className="border-border/60 flex gap-2 border-t px-4 py-3 sm:px-5">
            {step === 'pick' ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px] flex-1 sm:flex-none"
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="min-h-[44px] flex-1 sm:ml-auto sm:flex-none"
                  disabled={!checkIn || !checkOut}
                  loading={loadingQuote}
                  onClick={loadQuote}
                >
                  Review
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px] flex-1 sm:flex-none"
                  onClick={() => {
                    setStep('pick');
                    setAgreed(false);
                    setQuote(null);
                  }}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  className="min-h-[44px] flex-1 sm:ml-auto sm:flex-none"
                  loading={busy}
                  disabled={!agreed}
                  onClick={send}
                >
                  Send request
                </Button>
              </>
            )}
          </ResponsiveModalFooter>
        </ResponsiveModalContent>
      </ResponsiveModal>
    </GuestTripSection>
  );
}
