import type { ReactNode } from 'react';

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { TelegramNotificationsSettingsProvider } from '@/features/dashboard/bookings/components/telegram-notifications/TelegramNotificationsSettingsContext';
import { useTelegramNotificationModuleBase } from '@/features/dashboard/bookings/hooks/useTelegramNotificationModuleBase';

vi.mock('@/features/dashboard/org/lib/adminAssetScope', () => ({
  useAdminAssetScope: () => ({ propertyId: 'property-1' }),
  assetScopeKey: () => 'property:property-1',
}));
vi.mock('@/features/dashboard/plans/components/UpgradeModalProvider', () => ({
  useUpgradeModal: () => ({ open: () => {} }),
}));
vi.mock('@/features/dashboard/plans/hooks/useFeatureGate', () => ({
  useFeatureGate: () => ({ canUse: true, isLoading: false }),
}));

const settings = {
  enabled: true,
  credentials: {
    botToken: 'demo-token',
    chatId: '-100000',
    tokenConfigured: true,
    chatIdConfigured: true,
    tokenSource: 'db' as const,
    chatIdSource: 'db' as const,
    secretsEncryptionConfigured: true,
  },
};
const settingsQuery = { data: settings, isLoading: false, isError: false, error: null };
const update = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false };

function renderModule({ editable = true, testSend = vi.fn() } = {}) {
  const testSendMutation = { mutate: testSend, isPending: false };
  return renderHook(
    () =>
      useTelegramNotificationModuleBase({
        useSettings: () => settingsQuery,
        useUpdate: () => update,
        useTestSend: () => testSendMutation,
        verify: { action: 'verify_staff_telegram_env', groupLabel: 'Staff group' },
      }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <TelegramNotificationsSettingsProvider settingsEditable={editable}>
          {children}
        </TelegramNotificationsSettingsProvider>
      ),
    }
  );
}

describe('useTelegramNotificationModuleBase', () => {
  it('checks the saved connection for a member who can edit', () => {
    const testSend = vi.fn();

    renderModule({ testSend });

    expect(testSend).toHaveBeenCalledTimes(1);
  });

  it('does not call the edit-only connection check for a view-only member', () => {
    const testSend = vi.fn();

    const { result } = renderModule({ editable: false, testSend });

    expect(testSend).not.toHaveBeenCalled();
    expect(result.current.connectionOk).toBeNull();
  });

  it('keeps a failed schedule update pending after Manage is closed and reopened', () => {
    const first = renderModule();
    act(() => {
      first.result.current.recordCronSyncResult({ cronSync: { ok: false } });
    });
    first.unmount();

    const reopened = renderModule();

    expect(reopened.result.current.cronSyncPending).toBe(true);

    act(() => {
      reopened.result.current.recordCronSyncResult({ cronSync: { ok: true } });
    });

    expect(reopened.result.current.cronSyncPending).toBe(false);
  });
});
