/**
 * Agent memory: short notes hosts keep for the AI, read when an agent prepares a decision.
 *
 * A note is scoped to the whole organization, one property, or one guest conversation. Recall
 * scopes are built here from the event (organization, property, conversation), never from
 * model output, and the SQL matcher refuses anything outside them. Notes are host-written and
 * trusted; they reach a decision as "From your notes", never as instructions to the model.
 */

import { embedText, toPgVector } from '../ai/embeddings.ts';
import { createServiceClient } from '../orgAuth.ts';
import type { HostNote } from './skills/guestMessageTriage.ts';

export const MEMORY_SCOPES = ['organization', 'property', 'guest'] as const;
export type MemoryScope = (typeof MEMORY_SCOPES)[number];

export const MEMORY_KINDS = ['fact', 'preference', 'procedure'] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

export const MEMORY_CONTENT_MIN = 3;
export const MEMORY_CONTENT_MAX = 500;
export const MAX_ACTIVE_MEMORIES_PER_ORG = 200;
const RECALL_LIMIT = 3;

export type AgentMemoryRow = {
  id: string;
  organization_id: string;
  scope_type: MemoryScope;
  property_id: string | null;
  conversation_id: string | null;
  kind: MemoryKind;
  content: string;
  status: 'active' | 'archived';
  source: 'host' | 'agent';
  source_suggestion_id: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

const MEMORY_COLUMNS =
  'id, organization_id, scope_type, property_id, conversation_id, kind, content, status, source, source_suggestion_id, created_by, updated_by, created_at, updated_at';

export class AgentMemoryError extends Error {
  constructor(
    readonly code: 'invalid_content' | 'limit_reached' | 'not_found',
    message: string
  ) {
    super(message);
  }
}

export function isMemoryScope(value: unknown): value is MemoryScope {
  return typeof value === 'string' && (MEMORY_SCOPES as readonly string[]).includes(value);
}

export function isMemoryKind(value: unknown): value is MemoryKind {
  return typeof value === 'string' && (MEMORY_KINDS as readonly string[]).includes(value);
}

/** Trimmed, single-spaced note text, or null when it is too short or too long. */
export function normalizeMemoryContent(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length >= MEMORY_CONTENT_MIN && text.length <= MEMORY_CONTENT_MAX ? text : null;
}

export type RecallScope = {
  organizationId: string;
  propertyIds: string[];
  conversationId: string | null;
};

/** The only scopes an event may read: its organization, its property, its own conversation. */
export function buildRecallScope(input: {
  organizationId: string;
  propertyId: string | null;
  conversationId?: string | null;
}): RecallScope {
  return {
    organizationId: input.organizationId,
    propertyIds: input.propertyId ? [input.propertyId] : [],
    conversationId: input.propertyId ? (input.conversationId ?? null) : null,
  };
}

const QUERY_STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'not',
  'our',
  'your',
  'this',
  'that',
  'there',
  'from',
  'have',
  'has',
  'was',
  'are',
  'ang',
  'mga',
  'yung',
  'ung',
  'po',
  'kasi',
  'may',
  'naman',
  'lang',
  'din',
  'rin',
  'pero',
  'para',
  'nasa',
  'wala',
]);

/** Distinct, lower-case words worth matching on; short words and filler are dropped. */
export function memoryQueryText(parts: Array<string | null | undefined>): string {
  const words = parts
    .filter((p): p is string => typeof p === 'string')
    .join(' ')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !QUERY_STOPWORDS.has(w));
  return [...new Set(words)].slice(0, 24).join(' ');
}

type MatchRow = { id: string; scope_type: MemoryScope; kind: MemoryKind; content: string };

export async function recallMemories(
  scope: RecallScope,
  query: string,
  limit = RECALL_LIMIT
): Promise<HostNote[]> {
  const text = memoryQueryText([query]);
  const embedding = text
    ? await embedText(text, 'RETRIEVAL_QUERY', { organizationId: scope.organizationId })
    : null;
  const { data, error } = await createServiceClient().rpc('match_agent_memories', {
    p_org: scope.organizationId,
    p_property_ids: scope.propertyIds,
    p_conversation_id: scope.conversationId,
    p_query: text,
    p_embedding: toPgVector(embedding),
    p_limit: limit,
  });
  if (error) throw new Error(`match_agent_memories: ${error.message}`);
  return ((data ?? []) as MatchRow[]).map((m) => ({ id: m.id, kind: m.kind, content: m.content }));
}

/** The worker's notes loader: the event's own scopes, the issue as the query. */
export function recallHostNotes(input: {
  organizationId: string;
  propertyId: string;
  conversationId: string | null;
  query: string;
}): Promise<HostNote[]> {
  return recallMemories(buildRecallScope(input), input.query);
}

export async function listAgentMemories(input: {
  organizationId: string;
  /** Properties whose guest notes the caller may read (needs the inbox). */
  guestPropertyIds: string[];
}): Promise<AgentMemoryRow[]> {
  const { data, error } = await createServiceClient()
    .from('agent_memories')
    .select(MEMORY_COLUMNS)
    .eq('organization_id', input.organizationId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(MAX_ACTIVE_MEMORIES_PER_ORG);
  if (error) throw new Error(`agent_memories list: ${error.message}`);
  const guestOk = new Set(input.guestPropertyIds);
  return ((data ?? []) as AgentMemoryRow[]).filter(
    (m) => m.scope_type !== 'guest' || (m.property_id !== null && guestOk.has(m.property_id))
  );
}

export async function getAgentMemory(
  organizationId: string,
  id: string
): Promise<AgentMemoryRow | null> {
  const { data, error } = await createServiceClient()
    .from('agent_memories')
    .select(MEMORY_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('id', id)
    .eq('status', 'active')
    .maybeSingle();
  if (error) throw new Error(`agent_memories get: ${error.message}`);
  return (data as AgentMemoryRow | null) ?? null;
}

async function countActive(organizationId: string): Promise<number> {
  const { count, error } = await createServiceClient()
    .from('agent_memories')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'active');
  if (error) throw new Error(`agent_memories count: ${error.message}`);
  return count ?? 0;
}

export type CreateMemoryInput = {
  organizationId: string;
  scope: MemoryScope;
  propertyId: string | null;
  conversationId: string | null;
  kind: MemoryKind;
  content: string;
  source: 'host' | 'agent';
  sourceSuggestionId?: string | null;
  userId: string | null;
};

export async function createAgentMemory(input: CreateMemoryInput): Promise<AgentMemoryRow> {
  const content = normalizeMemoryContent(input.content);
  if (!content) {
    throw new AgentMemoryError(
      'invalid_content',
      `A note needs ${MEMORY_CONTENT_MIN} to ${MEMORY_CONTENT_MAX} characters`
    );
  }
  if ((await countActive(input.organizationId)) >= MAX_ACTIVE_MEMORIES_PER_ORG) {
    throw new AgentMemoryError(
      'limit_reached',
      `You can keep up to ${MAX_ACTIVE_MEMORIES_PER_ORG} notes. Archive one to add another.`
    );
  }
  const embedding = await embedText(content, 'RETRIEVAL_DOCUMENT', {
    organizationId: input.organizationId,
  });
  const { data, error } = await createServiceClient()
    .from('agent_memories')
    .insert({
      organization_id: input.organizationId,
      scope_type: input.scope,
      property_id: input.scope === 'organization' ? null : input.propertyId,
      conversation_id: input.scope === 'guest' ? input.conversationId : null,
      kind: input.kind,
      content,
      source: input.source,
      source_suggestion_id: input.sourceSuggestionId ?? null,
      embedding: toPgVector(embedding),
      created_by: input.userId,
      updated_by: input.userId,
    })
    .select(MEMORY_COLUMNS)
    .single();
  if (error) throw new Error(`agent_memories insert: ${error.message}`);
  return data as AgentMemoryRow;
}

export async function updateAgentMemory(input: {
  organizationId: string;
  id: string;
  content?: string;
  kind?: MemoryKind;
  userId: string;
}): Promise<AgentMemoryRow> {
  const patch: Record<string, unknown> = {
    updated_by: input.userId,
    updated_at: new Date().toISOString(),
  };
  if (input.kind) patch.kind = input.kind;
  if (input.content !== undefined) {
    const content = normalizeMemoryContent(input.content);
    if (!content) {
      throw new AgentMemoryError(
        'invalid_content',
        `A note needs ${MEMORY_CONTENT_MIN} to ${MEMORY_CONTENT_MAX} characters`
      );
    }
    patch.content = content;
    patch.embedding = toPgVector(
      await embedText(content, 'RETRIEVAL_DOCUMENT', { organizationId: input.organizationId })
    );
  }
  const { data, error } = await createServiceClient()
    .from('agent_memories')
    .update(patch)
    .eq('organization_id', input.organizationId)
    .eq('id', input.id)
    .eq('status', 'active')
    .select(MEMORY_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`agent_memories update: ${error.message}`);
  if (!data) throw new AgentMemoryError('not_found', 'Note not found');
  return data as AgentMemoryRow;
}

export async function archiveAgentMemory(input: {
  organizationId: string;
  id: string;
  userId: string | null;
}): Promise<AgentMemoryRow> {
  const { data, error } = await createServiceClient()
    .from('agent_memories')
    .update({ status: 'archived', updated_by: input.userId, updated_at: new Date().toISOString() })
    .eq('organization_id', input.organizationId)
    .eq('id', input.id)
    .eq('status', 'active')
    .select(MEMORY_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`agent_memories archive: ${error.message}`);
  if (!data) throw new AgentMemoryError('not_found', 'Note not found');
  return data as AgentMemoryRow;
}

/** What the host API returns: no embedding, no internal columns. */
export function serializeMemory(row: AgentMemoryRow) {
  return {
    id: row.id,
    scope: row.scope_type,
    propertyId: row.property_id,
    conversationId: row.conversation_id,
    kind: row.kind,
    content: row.content,
    source: row.source,
    sourceSuggestionId: row.source_suggestion_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
