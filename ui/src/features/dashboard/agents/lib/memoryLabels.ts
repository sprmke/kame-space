import type { AgentMemoryKind } from '@/features/dashboard/agents/lib/agentMemoriesApi';

export const MEMORY_KIND_OPTIONS: { value: AgentMemoryKind; label: string }[] = [
  { value: 'fact', label: 'Fact' },
  { value: 'preference', label: 'Preference' },
  { value: 'procedure', label: 'How to' },
];

export const MEMORY_KIND_LABEL: Record<AgentMemoryKind, string> = {
  fact: 'Fact',
  preference: 'Preference',
  procedure: 'How to',
};

export const ALL_PROPERTIES_SCOPE = '__organization__';
