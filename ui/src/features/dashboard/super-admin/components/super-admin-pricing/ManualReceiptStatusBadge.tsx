import type { StatusTone } from '@/features/dashboard/bookings/lib/bookingStatus';
import type { ManualReceiptStatus } from '@/features/dashboard/super-admin/hooks/useManualPaymentReviews';

import { toneBadgeClasses } from '@/lib/statusToneColors';
import { cn } from '@/lib/utils';

const STATUS: Record<ManualReceiptStatus, { label: string; tone: StatusTone }> = {
  submitted: { label: 'Waiting', tone: 'amber' },
  approved: { label: 'Approved', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
};

export function ManualReceiptStatusBadge({ status }: { status: ManualReceiptStatus }) {
  const { label, tone } = STATUS[status];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] font-medium',
        toneBadgeClasses(tone)
      )}
    >
      {label}
    </span>
  );
}
