-- Agent memory, Phase 4 of the agentic operations platform (#846).
-- Plan: docs/workflow/in-progress/agentic-operations-platform.md
--
-- agent_memories      short notes the host keeps for the AI ("our plumber is Mang Jun"), each
--                     scoped to the whole organization, one property, or one guest conversation.
-- match_agent_memories hybrid recall (full text + vector, reciprocal rank fusion) inside the
--                     scopes the caller passes. Scopes are built in code from the verified
--                     caller and the event, never from model output.
--
-- Service role only (RLS on, no client policies), like the other agent tables. A guest note
-- follows its conversation: deleting the conversation (guest erasure) deletes the note.
-- Design notes (exact scan, no ANN index; thresholds): docs/architecture/agents.md section 5a.

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.agent_memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  scope_type TEXT NOT NULL
    CONSTRAINT agent_memories_scope_type_check
      CHECK (scope_type IN ('organization', 'property', 'guest')),
  property_id UUID REFERENCES public.properties (id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES public.social_conversations (id) ON DELETE CASCADE,
  kind TEXT NOT NULL
    CONSTRAINT agent_memories_kind_check CHECK (kind IN ('fact', 'preference', 'procedure')),
  content TEXT NOT NULL
    CONSTRAINT agent_memories_content_length CHECK (char_length(btrim(content)) BETWEEN 3 AND 500),
  status TEXT NOT NULL DEFAULT 'active'
    CONSTRAINT agent_memories_status_check CHECK (status IN ('active', 'archived')),
  embedding extensions.vector(768),
  fts TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT agent_memories_scope_shape CHECK (
    (scope_type = 'organization' AND property_id IS NULL AND conversation_id IS NULL)
    OR (scope_type = 'property' AND property_id IS NOT NULL AND conversation_id IS NULL)
    OR (scope_type = 'guest' AND property_id IS NOT NULL AND conversation_id IS NOT NULL)
  )
);

COMMENT ON TABLE public.agent_memories IS
  'Host notes the AI agents read when they prepare a decision. Scoped to an organization, a property or one guest conversation.';

CREATE INDEX IF NOT EXISTS idx_agent_memories_org_active
  ON public.agent_memories (organization_id, scope_type, property_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_agent_memories_conversation
  ON public.agent_memories (conversation_id)
  WHERE conversation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_agent_memories_fts ON public.agent_memories USING GIN (fts);

ALTER TABLE public.agent_memories ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Recall
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.match_agent_memories(
  p_org UUID,
  p_property_ids UUID[],
  p_conversation_id UUID,
  p_query TEXT,
  p_embedding extensions.vector(768),
  p_limit INTEGER DEFAULT 5,
  p_min_similarity DOUBLE PRECISION DEFAULT 0.58
)
RETURNS TABLE (
  id UUID,
  scope_type TEXT,
  kind TEXT,
  content TEXT,
  score DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SET search_path = public, extensions
AS $$
  WITH scoped AS (
    SELECT m.id, m.scope_type, m.kind, m.content, m.fts, m.embedding
    FROM public.agent_memories m
    WHERE m.organization_id = p_org
      AND m.status = 'active'
      AND (
        m.scope_type = 'organization'
        OR (m.scope_type = 'property' AND m.property_id = ANY (p_property_ids))
        OR (
          m.scope_type = 'guest'
          AND m.conversation_id = p_conversation_id
          AND m.property_id = ANY (p_property_ids)
        )
      )
  ),
  query AS (
    SELECT to_tsquery(
      'english',
      (
        SELECT string_agg(quote_literal(word), ' | ')
        FROM unnest(tsvector_to_array(to_tsvector('english', p_query))) AS word
      )
    ) AS q
  ),
  text_ranked AS (
    SELECT s.id, row_number() OVER (ORDER BY ts_rank_cd(s.fts, query.q) DESC, s.id) AS rank
    FROM scoped s, query
    WHERE query.q IS NOT NULL AND s.fts @@ query.q
  ),
  vector_ranked AS (
    SELECT s.id, row_number() OVER (ORDER BY s.embedding <=> p_embedding, s.id) AS rank
    FROM scoped s
    WHERE p_embedding IS NOT NULL
      AND s.embedding IS NOT NULL
      AND 1 - (s.embedding <=> p_embedding) >= p_min_similarity
  ),
  fused AS (
    SELECT COALESCE(t.id, v.id) AS id,
      COALESCE(1.0 / (50 + t.rank), 0) + COALESCE(1.0 / (50 + v.rank), 0) AS score
    FROM text_ranked t
    FULL OUTER JOIN vector_ranked v ON v.id = t.id
  )
  SELECT s.id, s.scope_type, s.kind, s.content,
    COALESCE(f.score, 0) + CASE WHEN s.scope_type = 'guest' THEN 1 ELSE 0 END AS score
  FROM scoped s
  LEFT JOIN fused f ON f.id = s.id
  WHERE f.id IS NOT NULL OR s.scope_type = 'guest'
  ORDER BY score DESC, s.id
  LIMIT p_limit;
$$;

COMMENT ON FUNCTION public.match_agent_memories(
  UUID, UUID[], UUID, TEXT, extensions.vector, INTEGER, DOUBLE PRECISION
) IS
  'Active notes of one org inside the given property and conversation scopes: full text and vector ranks fused (RRF k = 50), guest notes first. Service role only.';

REVOKE ALL ON FUNCTION public.match_agent_memories(
  UUID, UUID[], UUID, TEXT, extensions.vector, INTEGER, DOUBLE PRECISION
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_agent_memories(
  UUID, UUID[], UUID, TEXT, extensions.vector, INTEGER, DOUBLE PRECISION
) TO service_role;
