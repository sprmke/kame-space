import type { ReactNode } from 'react';

import {
  TelegramNotificationsSettingsProvider,
  useTelegramNotificationsSettingsEditable,
} from '@/features/dashboard/bookings/components/telegram-notifications/TelegramNotificationsSettingsContext';

export function TelegramModuleEditLock({
  locked,
  children,
}: {
  locked: boolean;
  children: ReactNode;
}) {
  const settingsEditable = useTelegramNotificationsSettingsEditable();

  return (
    <TelegramNotificationsSettingsProvider settingsEditable={settingsEditable && !locked}>
      {children}
    </TelegramNotificationsSettingsProvider>
  );
}
