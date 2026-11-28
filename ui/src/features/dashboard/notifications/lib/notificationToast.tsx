import { toast } from 'sonner';

import { PlatformLogo } from '@/features/dashboard/inbox/components/PlatformLogo';
import { NotificationInboxTitle } from '@/features/dashboard/notifications/components/NotificationInboxTitle';
import type { NotificationRealtimeRow } from '@/features/dashboard/notifications/lib/notificationsApi';
import {
  enrichRealtimeNotificationRow,
  formatNotificationChatReceivedAt,
  formatNotificationGuestName,
  formatNotificationInboxPlatformLabel,
  formatNotificationStayContextLine,
  notificationIconFor,
  notificationInboxPlatform,
} from '@/features/dashboard/notifications/lib/notificationsDisplay';

type ShowNotificationToastOptions = {
  onView?: (row: NotificationRealtimeRow) => void;
  /** Re-checked after the async enrich so unmounted channels stay silent. */
  isCancelled?: () => boolean;
};

/** Realtime toast: category glyph, guest name, message, labeled stay/inquiry, received time. */
export function showNotificationToast(
  row: NotificationRealtimeRow,
  { onView, isCancelled }: ShowNotificationToastOptions = {}
) {
  void enrichRealtimeNotificationRow(row).then((enriched) => {
    if (isCancelled?.()) return;

    const inboxPlatform = notificationInboxPlatform(enriched.metadata);
    const platformLabel = formatNotificationInboxPlatformLabel(enriched.metadata);
    const Icon = notificationIconFor(enriched.type);
    const stayContext = formatNotificationStayContextLine(enriched.metadata);
    const chatReceivedAt = formatNotificationChatReceivedAt(enriched.type, row.created_at);
    const body = enriched.body?.trim();
    const isInbox = enriched.type === 'inbox_new_message';

    const guestName = formatNotificationGuestName(enriched);
    const nameBlock =
      isInbox && platformLabel ? (
        <NotificationInboxTitle name={guestName} platformLabel={platformLabel} />
      ) : (
        guestName
      );

    const toastTitle =
      isInbox && chatReceivedAt ? (
        <span className="flex w-full min-w-0 items-start justify-between gap-3">
          <span className="min-w-0">{nameBlock}</span>
          <span className="text-muted-foreground shrink-0 pt-0.5 text-[11px] font-normal tabular-nums leading-none">
            {chatReceivedAt}
          </span>
        </span>
      ) : (
        nameBlock
      );

    toast.message(toastTitle, {
      // Coalesced inbox rows fire an UPDATE per message — replace the toast instead of stacking.
      id: row.id,
      icon:
        isInbox && inboxPlatform ? (
          <span
            data-notification-toast-icon
            className="flex size-8 shrink-0 items-center justify-center"
          >
            <PlatformLogo platform={inboxPlatform} size="xs" className="size-8 rounded-full" />
          </span>
        ) : (
          <span
            data-notification-toast-icon
            className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-full"
          >
            <Icon className="size-4" aria-hidden />
          </span>
        ),
      description:
        body || stayContext ? (
          <span className="flex min-w-0 flex-col gap-0.5">
            {body ? (
              <span className="text-foreground/80 line-clamp-2 text-[13px] font-medium">
                {body}
              </span>
            ) : null}
            {stayContext ? (
              <span className="text-muted-foreground text-xs font-normal tabular-nums">
                {stayContext}
              </span>
            ) : null}
          </span>
        ) : undefined,
      action: onView ? { label: 'View', onClick: () => onView(row) } : undefined,
    });
  });
}
