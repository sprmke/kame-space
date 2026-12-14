import { useState } from 'react';

import { useQuery } from '@tanstack/react-query';
import { format, addDays } from 'date-fns';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { CalendarClock } from 'lucide-react';
import { toast } from 'sonner';

import { useRespondDateChangeRequest } from '@/features/dashboard/bookings/hooks/useTransitionBooking';
import {
  readCancellationPolicySnapshot,
  resolveCancellationPolicyDisplay,
} from '@/features/dashboard/org/lib/cancellationPolicy';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/lib/supabase/client';
import { formatMoney } from '@/utils/format/currency';
import { formatBookingDate, formatIsoDate } from '@/utils/format/bookingDisplay';

dayjs.extend(customParseFormat);

/** `from_*` are stored MM-DD-YYYY, `to_*` are ISO; accept both. */
function formatAnyStayDate(value: unknown): string {
  const text = String(value ?? '');
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? formatIsoDate(text) : formatBookingDate(text);
}

function useBookingDateChange(bookingId: string) {
  return useQuery({
    queryKey: ['booking-date-change', bookingId],
    queryFn: async () => {
      const { data } = await supabase
        .from('booking_change_requests')
        .select('*')
        .eq('booking_id', bookingId)
        .order('requested_at', { ascending: false })
        .limit(5);
      return (data ?? []) as Array<Record<string, unknown>>;
    },
    staleTime: 10_000,
  });
}

function MoneyRow({ label, value }: { label: string; value: number | null }) {
  if (value == null) return null;
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{formatMoney(value)}</dd>
    </div>
  );
}

/**
 * Host card for a guest date change under a Date change policy. Approve keeps
 * what the guest paid, returns the booking to Pending review, and re-checks
 * availability on the server.
 */
export function BookingDateChangeCard({
  booking,
  canEdit,
}: {
  booking: Record<string, unknown>;
  canEdit: boolean;
}) {
  const bookingId = String(booking.id ?? '');
  const { data: requests, refetch } = useBookingDateChange(bookingId);
  const respond = useRespondDateChangeRequest(bookingId);

  const snapshot = readCancellationPolicySnapshot(booking.cancellation_policy_snapshot);
  const policy = snapshot?.policy ?? null;
  const display = resolveCancellationPolicyDisplay(policy);

  const [approveOpen, setApproveOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [total, setTotal] = useState('');
  const [approveMessage, setApproveMessage] = useState('');
  const [declineMessage, setDeclineMessage] = useState('');

  if (display.remedy !== 'reschedule') return null;

  const open = (requests ?? []).find((row) => row.status === 'open');
  const last = open ?? (requests ?? [])[0];
  const quote = (open?.quote ?? {}) as Record<string, unknown>;
  const quoteTotal = quote.newTotalPhp == null ? null : Number(quote.newTotalPhp);
  const changesUsed = Math.max(0, Number(booking.guest_date_change_count) || 0);
  const windowDays = display.windowDays ?? 180; // 0 means any date
  const checkInRaw = String(booking.check_in_date ?? '');
  const checkInDate = checkInRaw ? dayjs(checkInRaw, 'MM-DD-YYYY') : null;
  const windowEnd =
    checkInDate && checkInDate.isValid() && windowDays > 0
      ? addDays(checkInDate.toDate(), windowDays)
      : null;

  const approve = async () => {
    if (!open) return;
    const amount = total.trim() ? Number(total) : quoteTotal;
    if (amount != null && !Number.isFinite(amount)) {
      toast.error('Enter a valid new total');
      return;
    }
    try {
      await respond.mutateAsync({
        requestId: String(open.id),
        action: 'approve',
        approvedTotalPhp: amount,
        hostMessage: approveMessage.trim() || undefined,
      });
      toast.success('Dates changed');
      setApproveOpen(false);
      setApproveMessage('');
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not approve');
    }
  };

  const decline = async () => {
    if (!open || !declineMessage.trim()) return;
    try {
      await respond.mutateAsync({
        requestId: String(open.id),
        action: 'decline',
        hostMessage: declineMessage.trim(),
      });
      toast.success('Request declined');
      setDeclineOpen(false);
      setDeclineMessage('');
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not decline');
    }
  };

  const formatYmd = formatAnyStayDate;

  return (
    <section className="border-border/70 space-y-4 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Reschedule</h2>
          <p className="text-muted-foreground text-xs">
            {changesUsed} of 1 change used
            {windowEnd ? ` · new dates by ${format(windowEnd, 'MMM d, yyyy')}` : ' · any new dates'}
          </p>
        </div>
      </div>

      <p className="text-muted-foreground text-sm">{display.description}</p>

      {open ? (
        <div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
          <div>
            <p className="text-sm font-medium">Guest asked to reschedule</p>
            <p className="text-muted-foreground text-xs">
              {formatYmd(open.from_check_in)} to {formatYmd(open.from_check_out)} →{' '}
              {formatYmd(open.to_check_in)} to {formatYmd(open.to_check_out)} ·{' '}
              {format(new Date(String(open.requested_at)), 'MMM d, h:mm a')}
            </p>
            {open.guest_note ? (
              <p className="text-muted-foreground mt-1 text-sm">{String(open.guest_note)}</p>
            ) : null}
          </div>

          <dl className="space-y-1 text-sm">
            <MoneyRow
              label="Current total"
              value={quote.currentTotalPhp == null ? null : Number(quote.currentTotalPhp)}
            />
            <MoneyRow label="New total (estimate)" value={quoteTotal} />
            <MoneyRow
              label="Stay payment moved"
              value={quote.carriedPhp == null ? null : Number(quote.carriedPhp)}
            />
            <MoneyRow
              label="Reschedule fee"
              value={quote.feePhp == null ? null : Number(quote.feePhp)}
            />
            <MoneyRow
              label="Pet, extra and parking fees, paid again"
              value={
                quote.feesNotCarriedPhp == null && quote.parkingNotCarriedPhp == null
                  ? null
                  : Number(quote.feesNotCarriedPhp ?? 0) + Number(quote.parkingNotCarriedPhp ?? 0)
              }
            />
            <MoneyRow
              label="Balance due at check-in"
              value={quote.newBalancePhp == null ? null : Number(quote.newBalancePhp)}
            />
          </dl>
          {typeof quote.guestAcknowledgedAt === 'string' ? (
            <p className="text-muted-foreground text-xs">
              The guest confirmed these terms on{' '}
              {format(new Date(quote.guestAcknowledgedAt), 'MMM d, yyyy')}.
            </p>
          ) : null}

          {canEdit ? (
            declineOpen ? (
              <div className="space-y-2">
                <Textarea
                  value={declineMessage}
                  rows={2}
                  placeholder="Tell the guest why"
                  aria-label="Message to the guest"
                  onChange={(event) => setDeclineMessage(event.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="settings-action"
                    onClick={() => setDeclineOpen(false)}
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={!declineMessage.trim() || respond.isPending}
                    onClick={decline}
                  >
                    Decline
                  </Button>
                </div>
              </div>
            ) : approveOpen ? (
              <div className="space-y-2">
                <div className="space-y-1">
                  <Label htmlFor="date-change-total">New stay total</Label>
                  <Input
                    id="date-change-total"
                    type="number"
                    min={1}
                    max={quoteTotal ?? undefined}
                    value={total}
                    placeholder={quoteTotal == null ? '' : String(quoteTotal)}
                    onChange={(event) => setTotal(event.target.value)}
                  />
                  <p className="text-muted-foreground text-xs">
                    You can approve at or below the quote. Changing the total needs pricing
                    permission.
                  </p>
                </div>
                <Textarea
                  value={approveMessage}
                  rows={2}
                  placeholder="Message to the guest (optional)"
                  aria-label="Message to the guest"
                  onChange={(event) => setApproveMessage(event.target.value)}
                />
                <p className="text-muted-foreground text-xs">
                  The booking goes back to Pending review so you can confirm pricing and re-send
                  documents for the new dates.
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="settings-action"
                    onClick={() => setApproveOpen(false)}
                  >
                    Back
                  </Button>
                  <Button type="button" size="sm" disabled={respond.isPending} onClick={approve}>
                    Approve and move dates
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="settings-action"
                  onClick={() => {
                    setTotal(quoteTotal == null ? '' : String(quoteTotal));
                    setDeclineOpen(true);
                  }}
                >
                  Decline
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setTotal(quoteTotal == null ? '' : String(quoteTotal));
                    setApproveOpen(true);
                  }}
                >
                  Approve change
                </Button>
              </div>
            )
          ) : (
            <p className="text-muted-foreground text-xs">Read only for your role.</p>
          )}
        </div>
      ) : last ? (
        <div className="bg-muted/40 space-y-1 rounded-xl p-3 text-sm">
          <p className="flex items-center gap-2 font-medium">
            <CalendarClock className="text-muted-foreground size-4" aria-hidden />
            {String(last.status) === 'approved'
              ? 'Dates changed'
              : String(last.status) === 'declined'
                ? 'Declined'
                : String(last.status) === 'withdrawn'
                  ? 'Withdrawn by the guest'
                  : String(last.status) === 'expired'
                    ? 'Expired at check-in'
                    : 'Superseded'}
          </p>
          <p className="text-muted-foreground text-xs">
            {formatYmd(last.from_check_in)} to {formatYmd(last.from_check_out)} →{' '}
            {formatYmd(last.to_check_in)} to {formatYmd(last.to_check_out)}
          </p>
          {last.host_message ? (
            <p className="text-muted-foreground text-xs">{String(last.host_message)}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
