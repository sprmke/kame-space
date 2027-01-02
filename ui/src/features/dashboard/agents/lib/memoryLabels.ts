import type { AgentMemoryKind } from '@/features/dashboard/agents/lib/agentMemoriesApi';

export const MEMORY_KIND_LABEL: Record<AgentMemoryKind, string> = {
  fact: 'Fact',
  preference: 'Preference',
  procedure: 'How to',
};

const MEMORY_KINDS: readonly AgentMemoryKind[] = ['fact', 'preference', 'procedure'];

export const MEMORY_KIND_OPTIONS = MEMORY_KINDS.map((value) => ({
  value,
  label: MEMORY_KIND_LABEL[value],
}));

export function isMemoryKind(value: string): value is AgentMemoryKind {
  return MEMORY_KINDS.some((kind) => kind === value);
}

export const ALL_PROPERTIES_SCOPE = '__organization__';
