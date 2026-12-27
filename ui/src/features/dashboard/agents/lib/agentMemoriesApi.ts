import { callEdgeFunction } from '@/features/dashboard/org/lib/edgeClient';

export type AgentMemoryScope = 'organization' | 'property' | 'guest';
export type AgentMemoryKind = 'fact' | 'preference' | 'procedure';

export type AgentMemory = {
  id: string;
  scope: AgentMemoryScope;
  propertyId: string | null;
  conversationId: string | null;
  kind: AgentMemoryKind;
  content: string;
  createdAt: string;
  updatedAt: string;
};

export type AgentMemoriesResponse = {
  memories: AgentMemory[];
  /** The org is at the cap, counting guest notes this member cannot see. */
  atLimit: boolean;
  limit: number;
  /** Properties this member may add or change notes for (property and guest notes). */
  editablePropertyIds: string[];
  canEdit: boolean;
};

export type NewAgentMemory = {
  scope: 'organization' | 'property';
  propertyId: string | null;
  kind: AgentMemoryKind;
  content: string;
};

export const AGENT_MEMORY_MAX_LENGTH = 500;
export const AGENT_MEMORY_MIN_LENGTH = 3;

/** Counts characters the way the server does, so an emoji is one, not two. */
export function memoryLength(text: string): number {
  return [...text].length;
}

export function clampMemory(text: string): string {
  const chars = [...text];
  return chars.length > AGENT_MEMORY_MAX_LENGTH
    ? chars.slice(0, AGENT_MEMORY_MAX_LENGTH).join('')
    : text;
}

function orgPath(orgSlug: string, id?: string): string {
  const params = new URLSearchParams({ org_slug: orgSlug });
  if (id) params.set('id', id);
  return `agent-memories?${params}`;
}

export function fetchAgentMemories(orgSlug: string): Promise<AgentMemoriesResponse> {
  return callEdgeFunction<AgentMemoriesResponse>(orgPath(orgSlug));
}

export function createAgentMemory(
  orgSlug: string,
  input: NewAgentMemory
): Promise<{ memory: AgentMemory }> {
  return callEdgeFunction<{ memory: AgentMemory }>(orgPath(orgSlug), {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateAgentMemory(
  orgSlug: string,
  id: string,
  patch: { content?: string; kind?: AgentMemoryKind }
): Promise<{ memory: AgentMemory }> {
  return callEdgeFunction<{ memory: AgentMemory }>(orgPath(orgSlug, id), {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function archiveAgentMemory(orgSlug: string, id: string): Promise<{ memory: AgentMemory }> {
  return callEdgeFunction<{ memory: AgentMemory }>(orgPath(orgSlug, id), { method: 'DELETE' });
}
