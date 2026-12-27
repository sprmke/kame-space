import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { callEdgeFunction } from '@/features/dashboard/org/lib/edgeClient';

export type AgentTokenAccess = 'read' | 'write';

export type AgentToken = {
  id: string;
  name: string;
  prefix: string;
  scopes: AgentTokenAccess[];
  expiresAt: string;
  lastUsedAt: string | null;
};

export type CreateAgentTokenInput = {
  name: string;
  access: AgentTokenAccess;
  expiresInDays: number;
};

/** Tokens belong to the signed-in person, so the key has no organization in it. */
const AGENT_TOKENS_KEY = ['agent-tokens'] as const;

const post = <T>(body: Record<string, unknown>) =>
  callEdgeFunction<T>('agent-tokens', { method: 'POST', body: JSON.stringify(body) });

export function useAgentTokens(enabled: boolean) {
  return useQuery({
    queryKey: AGENT_TOKENS_KEY,
    enabled,
    queryFn: async () => (await callEdgeFunction<{ tokens: AgentToken[] }>('agent-tokens')).tokens,
  });
}

export function useCreateAgentToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAgentTokenInput) =>
      post<{ token: string; agentToken: AgentToken }>({ action: 'create', ...input }),
    // The token is a secret shown once: do not keep it in the mutation cache.
    gcTime: 0,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: AGENT_TOKENS_KEY }),
  });
}

export function useRevokeAgentToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => post<{ revoked: true }>({ action: 'revoke', id }),
    // Also after an error: the token may already be revoked in another tab.
    onSettled: () => queryClient.invalidateQueries({ queryKey: AGENT_TOKENS_KEY }),
  });
}
