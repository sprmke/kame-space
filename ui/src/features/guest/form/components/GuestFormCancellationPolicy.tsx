import { addDays, format, parseISO } from 'date-fns';

import {
  isCancellationPolicyNonRefundable,
  type ResolvedCancellationPolicyDisplay,
} from '@/features/dashboard/org/lib/cancellationPolicy';

import { NoticeCallout } from '@/components/help/NoticeCallout';
import { Checkbox } from '@/components/ui/checkbox';
import { formatMoney } from '@/utils/format/currency';

function daysLabel(days: number): string {
  if (days === 0) return 'check-in day';
  return days === 1 ? '1 day' : `${days} days`;
}

/**
 * Compact policy card on the last booking step. The checkbox is the guest's
 * agreement record; the server stores `cancellation_policy_accepted_at`.
 */
export function GuestFormCancellationPolicy({
  policy,
  checkInDate,
  accepted,
  onAcceptedChange,
  showAgreement,
  showPolicyChangedNotice = false,
}: {
  policy: ResolvedCancellationPolicyDisplay;
  checkInDate: string;
  accepted: boolean;
  onAcceptedChange: (accepted: boolean) => void;
  showAgreement: boolean;
  showPolicyChangedNotice?: boolean;
}) {
  if (policy.unset) {
    return (
      <div className="border-border/80 bg-muted/30 rounded-xl border px-4 py-3 text-sm">
        <p className="font-medium">Cancellation</p>
        <p className="text-muted-foreground mt-1">
          Your host has not set cancellation terms yet. Ask them before you book.
        </p>
      </div>
    );
  }

  const checkIn = parseISO(checkInDate);
  const validCheckIn = !Number.isNaN(checkIn.getTime());
  const isDateChange = policy.remedy === 'reschedule';
  const flatFee = policy.rescheduleFeePhp ?? 0;
  const windowEnd =
    validCheckIn && isDateChange && policy.windowDays
      ? format(addDays(checkIn, policy.windowDays), 'MMM d, yyyy')
      : null;

  return (
    <div className="border-border/80 bg-card rounded-xl border px-4 py-4 shadow-sm">
      {showPolicyChangedNotice ? (
        <NoticeCallout tone="warning" className="mb-3">
          The cancellation policy was updated. Review the new terms and tick the box again.
        </NoticeCallout>
      ) : null}
      <p className="text-sm font-semibold">{policy.title}</p>
      <p className="text-muted-foreground mt-1 text-sm">{policy.description}</p>
      <p className="text-muted-foreground mt-1 text-xs">
        {policy.needsReview
          ? 'Your host will confirm cancellation terms.'
          : isDateChange
            ? 'You can reschedule once and your host approves it. Pet, parking and extra fees are paid again.'
            : 'Percentages apply to what you have paid.'}
      </p>

      {isDateChange ? (
        <NoticeCallout tone="warning" className="mt-3">
          This booking is non-refundable. You can reschedule your stay instead.
        </NoticeCallout>
      ) : isCancellationPolicyNonRefundable(policy) ? (
        <NoticeCallout tone="warning" className="mt-3">
          This booking is non-refundable. You will not get back what you paid.
        </NoticeCallout>
      ) : null}

      {windowEnd ? (
        <p className="text-muted-foreground mt-2 text-xs">
          Your new check-in must be on or before {windowEnd}.
        </p>
      ) : isDateChange && policy.windowDays === 0 ? (
        <p className="text-muted-foreground mt-2 text-xs">Your new check-in can be any date.</p>
      ) : null}

      {policy.timeline.length > 0 ? (
        <ul className="mt-3 space-y-1.5">
          {policy.timeline.map((row) => (
            <li key={row.daysBefore} className="text-muted-foreground flex gap-2 text-sm">
              <span
                className={
                  row.refundPercent >= 100
                    ? 'mt-1.5 size-2 shrink-0 rounded-full bg-emerald-500'
                    : row.refundPercent > 0
                      ? 'mt-1.5 size-2 shrink-0 rounded-full bg-amber-500'
                      : 'bg-muted-foreground/50 mt-1.5 size-2 shrink-0 rounded-full'
                }
                aria-hidden
              />
              <span>
                <span className="text-foreground font-medium">
                  {isDateChange
                    ? row.refundPercent >= 100
                      ? flatFee > 0
                        ? `${formatMoney(flatFee)} reschedule fee`
                        : 'Free to reschedule'
                      : `${100 - row.refundPercent}% reschedule fee${
                          flatFee > 0 ? ` + ${formatMoney(flatFee)}` : ''
                        }`
                    : `${row.refundPercent}% of paid`}
                </span>{' '}
                until{' '}
                {validCheckIn
                  ? format(addDays(checkIn, -row.daysBefore), 'MMM d, yyyy')
                  : `${daysLabel(row.daysBefore)} before check-in`}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {showAgreement ? (
        <label className="border-border/70 mt-4 flex min-h-[44px] items-start gap-3 border-t pt-4 text-sm">
          <Checkbox
            checked={accepted}
            onCheckedChange={(checked) => onAcceptedChange(checked === true)}
            aria-describedby="cancellation-agreement-hint"
            className="mt-0.5 size-5"
          />
          <span>
            <span className="block font-medium">I agree to the cancellation policy</span>
            <span
              id="cancellation-agreement-hint"
              className="text-muted-foreground mt-0.5 block text-xs"
            >
              This is the policy that applies to this booking.
            </span>
          </span>
        </label>
      ) : null}
    </div>
  );
}
