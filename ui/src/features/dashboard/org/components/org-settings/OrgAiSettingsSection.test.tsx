import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { OrgAiSettingsSection } from '@/features/dashboard/org/components/org-settings/OrgAiSettingsSection';

const usage = vi.hoisted(() => ({ todayCostUsd: 0 }));

vi.mock('@/features/dashboard/org/hooks/useAiPlatformSettings', () => ({
  useAiPlatformSettings: () => ({ data: { enabled: true }, isLoading: false }),
  useAiPlatformUsage: () => ({
    data: {
      todayCallCount: 3,
      dailyCallLimit: 100,
      monthCallCount: 40,
      monthlyCallLimit: 1000,
      todayCostUsd: usage.todayCostUsd,
      dailyCostUsdLimit: 10,
      monthCreditsConsumed: 5,
      monthlyCreditLimit: 100,
      walletBalanceCredits: 0,
      planTier: 'pro',
      quotaExceeded: false,
    },
    isLoading: false,
  }),
  useUpdateAiPlatformSettings: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('@/features/dashboard/ai-assistant/hooks/useAiDashboardAssistantSettings', () => {
  const data = { enabled: false, disabledPropertyIds: [], platformEnabled: true };
  return {
    useAiDashboardAssistantSettings: () => ({ data, isLoading: false }),
    useUpdateAiDashboardAssistantSettings: () => ({ mutateAsync: vi.fn(), isPending: false }),
  };
});
vi.mock('@/features/dashboard/org/hooks/useOrganizations', () => ({
  useProperties: () => ({ data: { properties: [] } }),
}));
vi.mock('@/features/dashboard/org/lib/adminApiScope', () => ({ useOrgSlugParam: () => 'acme' }));
vi.mock('@/features/dashboard/team/hooks/useOrgPermissions', () => ({
  useOrgPermissions: () => ({ data: { canEditAiPlatform: true, canEditAiAssistant: true } }),
}));
vi.mock('@/features/dashboard/org/components/org-settings/OrgVoiceReceptionistGroup', () => ({
  OrgVoiceReceptionistGroup: () => null,
}));
vi.mock('@/hooks/useUnsavedChangesGuard', () => ({ useUnsavedChangesGuard: () => {} }));

describe('OrgAiSettingsSection daily cost stat', () => {
  it.each([
    [9.996, '$9.99 / $10'],
    [9.999999, '$9.99 / $10'],
    [0.29, '$0.29 / $10'],
    [10, '$10.00 / $10'],
  ])('shows a charged cost of %s as %s', (cost, shown) => {
    usage.todayCostUsd = cost;
    render(<OrgAiSettingsSection />);
    expect(screen.getByText(/ \/ \$10$/).textContent).toBe(shown);
  });

  it('labels the number as the charged cost counted against the daily limit', () => {
    render(<OrgAiSettingsSection />);
    expect(screen.getByText('Charged to daily limit')).toBeTruthy();
  });
});
