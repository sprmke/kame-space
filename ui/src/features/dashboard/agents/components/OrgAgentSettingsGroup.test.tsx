import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AgentSettingsResponse } from '@/features/dashboard/agents/lib/agentDecisionsApi';

let orgSlug = 'org-a';
const byOrg: Record<string, AgentSettingsResponse> = {};
const mutateAsync = vi.fn();

vi.mock('@/features/dashboard/org/lib/adminApiScope', () => ({
  useOrgSlugParam: () => orgSlug,
}));
vi.mock('@/features/dashboard/agents/hooks/useAgentSettings', () => ({
  useAgentSettings: (slug: string) => ({
    data: byOrg[slug],
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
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

  it('saves the draft for the organization on screen', async () => {
    mutateAsync.mockResolvedValue(response('a', false));
    render(<OrgAgentSettingsGroup properties={[]} readOnly={false} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Enable AI agents' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save AI agent settings' }));
    expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
  });
});
