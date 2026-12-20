import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { useNotificationPreferences } from '@/features/dashboard/notifications/hooks/useNotificationPreferences';
import { formatQuietHoursTime } from '@/features/dashboard/notifications/lib/notificationPreferences';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useConnectivity } from '@/hooks/useConnectivity';

/** Coalesce a native time picker's stream of changes into one write. */
const QUIET_HOURS_SAVE_DELAY_MS = 500;

/**
 * Quiet hours is a schedule, not a notification group, so it sits in its own
 * section below Push preferences instead of as a ninth switch in that list.
 * Times are saved in the stored IANA zone; start === end means "no window".
 *
 * Time fields keep a local draft and save once the picker settles: `type="time"`
 * fires `change` on every step, which used to send one PUT per keystroke. A
 * pending edit is flushed on blur and on unmount so closing the sheet keeps it.
 */
export function QuietHoursCard() {
  const fieldId = useId();
  const headingId = `${fieldId}-heading`;
  const startId = `${fieldId}-start`;
  const endId = `${fieldId}-end`;
  const { preferences, loading, saving, canEdit, error, refetch, update } =
    useNotificationPreferences();
  const { connected } = useConnectivity();
  const disabled = !connected || saving || !canEdit;

  const [start, setStart] = useState(preferences.quietHoursStart);
  const [end, setEnd] = useState(preferences.quietHoursEnd);

  const updateRef = useRef(update);
  updateRef.current = update;
  const pendingRef = useRef<{ quietHoursStart?: string; quietHoursEnd?: string }>({});
  const timerRef = useRef<number | null>(null);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const pending = pendingRef.current;
    pendingRef.current = {};
    if (Object.keys(pending).length > 0) updateRef.current(pending);
  }, []);

  /* Keep the fields honest when the server value lands or another tab changes it. */
  useEffect(() => {
    setStart(preferences.quietHoursStart);
  }, [preferences.quietHoursStart]);

  useEffect(() => {
    setEnd(preferences.quietHoursEnd);
  }, [preferences.quietHoursEnd]);

  /* Never drop the last edit when the sheet closes mid-debounce. */
  useEffect(() => flush, [flush]);

  const scheduleSave = (patch: { quietHoursStart?: string; quietHoursEnd?: string }) => {
    pendingRef.current = { ...pendingRef.current, ...patch };
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(flush, QUIET_HOURS_SAVE_DELAY_MS);
  };

  const invalidWindow = preferences.quietHoursEnabled && start === end;

  if (loading) {
    return (
      <div>
        <div className="flex items-center justify-between gap-3">
          <div className="bg-muted h-4 w-28 animate-pulse rounded" />
          <div className="bg-muted h-6 w-11 animate-pulse rounded-full" />
        </div>
        <div className="bg-muted/70 mt-2 h-3 w-56 animate-pulse rounded" />
      </div>
    );
  }

  if (error) {
    return (
      <section aria-labelledby={headingId}>
        <h3
          id={headingId}
          className="text-foreground text-[13px] font-semibold leading-tight sm:text-sm"
        >
          Quiet hours
        </h3>
        <p className="text-muted-foreground mt-1 text-sm">Could not load preferences.</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2 min-h-11 min-w-11"
          onClick={() => void refetch()}
        >
          Retry
        </Button>
      </section>
    );
  }

  return (
    <section aria-labelledby={headingId}>
      <div className="flex items-center justify-between gap-3">
        <h3
          id={headingId}
          className="text-foreground text-[13px] font-semibold leading-tight sm:text-sm"
        >
          Quiet hours
        </h3>
        <Switch
          aria-label="Quiet hours"
          checked={preferences.quietHoursEnabled}
          disabled={disabled}
          onCheckedChange={(enabled) =>
            update({ quietHoursEnabled: enabled }, enabled ? 'Quiet hours on' : 'Quiet hours off')
          }
        />
      </div>

      <p className="text-card-description mt-0.5">
        {preferences.quietHoursEnabled && !invalidWindow
          ? `Phone push is paused from ${formatQuietHoursTime(preferences.quietHoursStart)} to ${formatQuietHoursTime(preferences.quietHoursEnd)}.`
          : 'Pause phone push alerts during a window.'}
      </p>

      {preferences.quietHoursEnabled ? (
        <div className="mt-3 space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="settings-field-label" htmlFor={startId}>
                From
              </label>
              <Input
                id={startId}
                type="time"
                value={start}
                disabled={disabled}
                aria-invalid={invalidWindow || undefined}
                onChange={(event) => {
                  if (!event.target.value) return;
                  setStart(event.target.value);
                  scheduleSave({ quietHoursStart: event.target.value });
                }}
                onBlur={flush}
              />
            </div>
            <div className="space-y-1.5">
              <label className="settings-field-label" htmlFor={endId}>
                To
              </label>
              <Input
                id={endId}
                type="time"
                value={end}
                disabled={disabled}
                aria-invalid={invalidWindow || undefined}
                onChange={(event) => {
                  if (!event.target.value) return;
                  setEnd(event.target.value);
                  scheduleSave({ quietHoursEnd: event.target.value });
                }}
                onBlur={flush}
              />
            </div>
          </div>

          {invalidWindow ? (
            <p className="text-destructive text-xs" role="alert">
              From and To can&apos;t be the same time.
            </p>
          ) : (
            <p className="text-muted-foreground text-xs">
              Times use {preferences.quietHoursTimezone.replace(/_/g, ' ')}.
            </p>
          )}
        </div>
      ) : null}
    </section>
  );
}
