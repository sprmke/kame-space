import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AgentSettingsResponse } from '@/features/dashboard/agents/lib/agentDecisionsApi';

let orgSlug = 'org-a';
const byOrg: Record<string, AgentSettingsResponse> = {};
const mutateAsync = vi.fn();
const refetch = vi.fn();

vi.mock('@/features/dashboard/org/lib/adminApiScope', () => ({
  useOrgSlugParam: () => orgSlug,
}));
vi.mock('@/features/dashboard/agents/hooks/useAgentSettings', () => ({
  useAgentSettings: (slug: string) => ({
    data: byOrg[slug],
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch,
  }),
  useUpdateAgentSettings: () => ({ mutateAsync, isPending: false }),
}));
vi.mock('@/hooks/useUnsavedChangesGuard', () => ({ useUnsavedChangesGuard: () => undefined }));
vi.mock('@/hooks/useMediaQuery', () => ({ useIsBelowLg: () => false }));

const { OrgAgentSettingsGroup } =
  await import('@/features/dashboard/agents/components/OrgAgentSettingsGroup');

function response(organizationId: string, enabled: boolean): AgentSettingsResponse {
  return {
    settings: {
      organizationId,
      enabled,
      autonomy: { 'maintenance.create_item': 'suggest' },
      notifyGuest: true,
      disabledPropertyIds: [],
      updatedAt: null,
    },
    planEligible: true,
    aiBlocker: null,
    actions: [
      {
        type: 'maintenance.create_item',
        label: 'maintenance item',
        risk: 'low',
        autoAllowed: true,
      },
    ],
    stats: {},
  };
}

describe('OrgAgentSettingsGroup', () => {
  beforeEach(() => {
    orgSlug = 'org-a';
    byOrg['org-a'] = response('a', true);
    byOrg['org-b'] = response('b', false);
    mutateAsync.mockReset();
    refetch.mockReset();
  });

  it('shows each action label while loading, so the card does not jump', () => {
    orgSlug = 'org-loading';
    render(<OrgAgentSettingsGroup properties={[]} readOnly={false} />);
    expect(screen.getByText('Maintenance items from guest reports')).toBeTruthy();
    expect(screen.getByText('Notes from what you tell the AI')).toBeTruthy();
  });

  it("shows the new organization's settings after switching, not the old draft", () => {
    const { rerender } = render(<OrgAgentSettingsGroup properties={[]} readOnly={false} />);
    const toggle = () => screen.getByRole('switch', { name: 'Enable AI agents' });
    expect(toggle().getAttribute('aria-checked')).toBe('true');

    orgSlug = 'org-b';
    rerender(<OrgAgentSettingsGroup properties={[]} readOnly={false} />);
    expect(toggle().getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Save AI agent settings' })).toBeNull();
  });

  it('keeps the toggle label visible while loading', () => {
    byOrg['org-a'] = undefined as unknown as AgentSettingsResponse;
    render(<OrgAgentSettingsGroup properties={[]} readOnly={false} />);
    expect(screen.getByText('Enable AI agents')).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  const save = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Save AI agent settings' }));

  it('sends only what changed, with the version it was opened on', async () => {
    byOrg['org-a'].settings.updatedAt = 'v1';
    mutateAsync.mockResolvedValue(response('a', true));
    render(<OrgAgentSettingsGroup properties={[]} readOnly={false} />);
    fireEvent.click(screen.getByRole('checkbox', { name: /Let guests know/ }));
    save();
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutateAsync.mock.calls[0][0]).toEqual({ notifyGuest: false, expectedUpdatedAt: 'v1' });
  });

  it("shows someone else's change after a refused save and keeps this one's edit", async () => {
    byOrg['org-a'].settings.updatedAt = 'v1';
    byOrg['org-a'].settings.autonomy = { 'maintenance.create_item': 'auto' };
    render(<OrgAgentSettingsGroup properties={[]} readOnly={false} />);
    fireEvent.click(screen.getByRole('checkbox', { name: /Let guests know/ }));

    const latest = response('a', true);
    latest.settings = {
      ...latest.settings,
      autonomy: { 'maintenance.create_item': 'off' },
      updatedAt: 'v2',
    };
    mutateAsync.mockRejectedValueOnce(Object.assign(new Error('changed'), { code: 'stale' }));
    refetch.mockResolvedValue({ data: latest });
    save();
    await waitFor(() => expect(screen.getByRole('combobox').textContent).toContain('Off'));
    expect(
      screen.getByRole('checkbox', { name: /Let guests know/ }).getAttribute('aria-checked')
    ).toBe('false');

    mutateAsync.mockResolvedValue({ settings: latest.settings });
    save();
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(2));
    expect(mutateAsync.mock.calls[1][0]).toEqual({ notifyGuest: false, expectedUpdatedAt: 'v2' });
  });
});
