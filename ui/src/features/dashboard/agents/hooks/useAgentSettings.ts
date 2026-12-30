import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DECISION_COUNTS_KEY } from '@/features/dashboard/agents/hooks/useDecisions';
import {
  fetchAgentSettings,
  patchAgentSettings,
  type AgentSettingsPatch,
  type AgentSettingsResponse,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';

import { onlineOnly } from '@/lib/pwa/onlineOnly';

export const AGENT_SETTINGS_KEY = ['agent-settings'] as const;

export function useAgentSettings(orgSlug: string | null) {
  return useQuery({
    queryKey: [...AGENT_SETTINGS_KEY, orgSlug],
    queryFn: () => fetchAgentSettings(orgSlug as string),
    enabled: !!orgSlug,
    staleTime: 60_000,
  });
}

export function useUpdateAgentSettings(orgSlug: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    ...onlineOnly((patch: AgentSettingsPatch) => patchAgentSettings(orgSlug as string, patch)),
    onSuccess: ({ settings }) => {
      queryClient.setQueryData<AgentSettingsResponse>(
        [...AGENT_SETTINGS_KEY, orgSlug],
        (current) => (current ? { ...current, settings } : current)
      );
      void queryClient.invalidateQueries({ queryKey: DECISION_COUNTS_KEY });
    },
  });
}
