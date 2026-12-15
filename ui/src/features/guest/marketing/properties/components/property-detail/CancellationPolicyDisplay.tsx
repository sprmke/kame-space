import { Check } from 'lucide-react';

import type { ResolvedCancellationPolicyDisplay } from '@/features/dashboard/org/lib/cancellationPolicy';

import { cn } from '@/lib/utils';

export function CancellationPolicyDisplay({
  policy,
}: {
  policy: ResolvedCancellationPolicyDisplay;
}) {
  const iconClasses =
    policy.tone === 'positive'
      ? 'text-green-600 dark:text-green-400'
      : policy.tone === 'warning'
        ? 'text-amber-700 dark:text-amber-300'
        : 'text-muted-foreground';

  return (
    <div className="border-border bg-card rounded-2xl border p-4 md:p-5">
      <div className="flex items-start gap-3">
        <Check className={cn('mt-0.5 h-5 w-5 shrink-0', iconClasses)} aria-hidden />
        <div className="min-w-0">
          <p className="text-foreground font-medium">{policy.title}</p>
          <p className="text-muted-foreground mt-1 text-sm">{policy.description}</p>
          {policy.timeline.length > 0 ? (
            <ul className="text-muted-foreground mt-3 space-y-1.5 text-sm">
              {policy.timeline.map((row) => (
                <li key={row.daysBefore} className="flex items-center gap-2">
                  <span
                    className={cn(
                      'size-1.5 shrink-0 rounded-full',
                      row.refundPercent >= 100
                        ? 'bg-emerald-500'
                        : row.refundPercent > 0
                          ? 'bg-amber-500'
                          : 'bg-muted-foreground/50'
                    )}
                    aria-hidden
                  />
                  {policy.remedy === 'reschedule'
                    ? row.refundPercent >= 100
                      ? (policy.rescheduleFeePhp ?? 0) > 0
                        ? `₱${policy.rescheduleFeePhp?.toLocaleString('en-PH')} reschedule fee until ${row.label}`
                        : `Free to reschedule until ${row.label}`
                      : `${100 - row.refundPercent}% reschedule fee${
                          (policy.rescheduleFeePhp ?? 0) > 0
                            ? ` + ₱${policy.rescheduleFeePhp?.toLocaleString('en-PH')}`
                            : ''
                        } until ${row.label}`
                    : `${row.refundPercent}% of paid at least ${row.label}`}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}
