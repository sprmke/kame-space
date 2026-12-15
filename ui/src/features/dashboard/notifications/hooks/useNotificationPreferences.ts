import { useCallback, useRef } from 'react';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  fetchNotificationPreferences,
  NOTIFICATION_PREFERENCES_QUERY_KEY,
  saveNotificationPreferences,
  type NotificationPreferences,
} from '@/features/dashboard/notifications/lib/notificationPreferences';

/**
 * Instant-save preferences. Toggles have no Save button: each change writes once
 * and the previous value comes back if the request fails.
 */
export function useNotificationPreferences() {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: NOTIFICATION_PREFERENCES_QUERY_KEY,
    queryFn: fetchNotificationPreferences,
    staleTime: 5 * 60_000,
  });

  const hasData = query.data !== undefined;
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const save = useMutation({
    mutationFn: ({ next }: { next: NotificationPreferences; successMessage?: string }) =>
      saveNotificationPreferences(next),
    onMutate: async ({ next }) => {
      await qc.cancelQueries({ queryKey: NOTIFICATION_PREFERENCES_QUERY_KEY });
      const previous = qc.getQueryData<NotificationPreferences>(NOTIFICATION_PREFERENCES_QUERY_KEY);
      qc.setQueryData(NOTIFICATION_PREFERENCES_QUERY_KEY, next);
      return { previous };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) {
        qc.setQueryData(NOTIFICATION_PREFERENCES_QUERY_KEY, ctx.previous);
      }
      toast.error(err instanceof Error ? err.message : "Couldn't save preferences.");
    },
    onSuccess: (saved, vars) => {
      qc.setQueryData(NOTIFICATION_PREFERENCES_QUERY_KEY, saved);
      if (vars.successMessage) toast.success(vars.successMessage);
    },
  });

  const update = useCallback(
    (patch: Partial<NotificationPreferences>, successMessage?: string) => {
      // Reject only before the first successful load. Retained cache from an
      // earlier load is safe to merge into even if a background refetch failed.
      if (
        qc.getQueryData<NotificationPreferences>(NOTIFICATION_PREFERENCES_QUERY_KEY) === undefined
      ) {
        toast.error('Preferences have not loaded yet. Try again.');
        return;
      }
      /*
       * Serialize writes. Each payload is built when the write runs, not when it
       * is queued, so a save from the other card cannot overwrite a newer edit.
       */
      queue.current = queue.current
        .then(() => {
          const current =
            qc.getQueryData<NotificationPreferences>(NOTIFICATION_PREFERENCES_QUERY_KEY) ??
            DEFAULT_NOTIFICATION_PREFERENCES;
          return save.mutateAsync({ next: { ...current, ...patch }, successMessage });
        })
        .catch(() => undefined);
    },
    [qc, save]
  );

  return {
    preferences: query.data ?? DEFAULT_NOTIFICATION_PREFERENCES,
    loading: query.isPending,
    saving: save.isPending,
    canEdit: hasData,
    error: query.isError,
    refetch: query.refetch,
    update,
  };
}
