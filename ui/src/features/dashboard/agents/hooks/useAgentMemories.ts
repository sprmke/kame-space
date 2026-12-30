import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  type AgentMemoriesResponse,
  type AgentMemory,
  type AgentMemoryKind,
  archiveAgentMemory,
  createAgentMemory,
  fetchAgentMemories,
  type NewAgentMemory,
  updateAgentMemory,
} from '@/features/dashboard/agents/lib/agentMemoriesApi';

import { onlineOnly } from '@/lib/pwa/onlineOnly';

export const AGENT_MEMORIES_KEY = ['agent-memories'] as const;

export function useAgentMemories(orgSlug: string | null, enabled = true) {
  return useQuery({
    queryKey: [...AGENT_MEMORIES_KEY, orgSlug],
    queryFn: () => fetchAgentMemories(orgSlug as string),
    enabled: !!orgSlug && enabled,
    staleTime: 60_000,
  });
}

type MemoryChange =
  | { kind: 'create'; input: NewAgentMemory }
  | { kind: 'update'; id: string; patch: { content?: string; kind?: AgentMemoryKind } }
  | { kind: 'archive'; id: string };

function applyChange(
  current: AgentMemoriesResponse | undefined,
  change: MemoryChange,
  memory: AgentMemory
): AgentMemoriesResponse | undefined {
  if (!current) return current;
  if (change.kind === 'create') return { ...current, memories: [memory, ...current.memories] };
  if (change.kind === 'archive') {
    return { ...current, memories: current.memories.filter((m) => m.id !== memory.id) };
  }
  return {
    ...current,
    memories: current.memories.map((m) => (m.id === memory.id ? memory : m)),
  };
}

export function useAgentMemoryMutation(orgSlug: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    ...onlineOnly((change: MemoryChange) => {
      const slug = orgSlug as string;
      if (change.kind === 'create') return createAgentMemory(slug, change.input);
      if (change.kind === 'update') return updateAgentMemory(slug, change.id, change.patch);
      return archiveAgentMemory(slug, change.id);
    }),
    onSuccess: ({ memory }, change) => {
      queryClient.setQueryData<AgentMemoriesResponse>([...AGENT_MEMORIES_KEY, orgSlug], (current) =>
        applyChange(current, change, memory)
      );
      if (change.kind !== 'update') {
        void queryClient.invalidateQueries({ queryKey: [...AGENT_MEMORIES_KEY, orgSlug] });
      }
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: [...AGENT_MEMORIES_KEY, orgSlug] });
    },
  });
}
