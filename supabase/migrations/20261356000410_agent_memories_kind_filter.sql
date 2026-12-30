-- match_agent_memories: optional kind filter applied before the limit, and a query stemmed once.
--
-- A maintenance proposal only uses facts and how-tos. Filtering after the RPC let higher-ranked
-- preferences fill every candidate slot, so a matching fact never came back. The query words come
-- from to_tsvector('english', ...) already stemmed; building the tsquery with the english config
-- stemmed them again (Porter is not idempotent: "agre" becomes "agr"), losing matches. The
-- simple config keeps the lexemes as they are.

DROP FUNCTION IF EXISTS public.match_agent_memories(
  UUID, UUID[], UUID, TEXT, extensions.vector, INTEGER, DOUBLE PRECISION
);

CREATE OR REPLACE FUNCTION public.match_agent_memories(
  p_org UUID,
  p_property_ids UUID[],
  p_conversation_id UUID,
  p_query TEXT,
  p_embedding extensions.vector(768),
  p_limit INTEGER DEFAULT 5,
  p_min_similarity DOUBLE PRECISION DEFAULT 0.58,
  p_kinds TEXT[] DEFAULT NULL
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
      AND (p_kinds IS NULL OR m.kind = ANY (p_kinds))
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
      'simple',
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
  UUID, UUID[], UUID, TEXT, extensions.vector, INTEGER, DOUBLE PRECISION, TEXT[]
) IS
  'Active notes of one org inside the given property and conversation scopes, optionally only some kinds: full text and vector ranks fused (RRF k = 50), guest notes first. Service role only.';

REVOKE ALL ON FUNCTION public.match_agent_memories(
  UUID, UUID[], UUID, TEXT, extensions.vector, INTEGER, DOUBLE PRECISION, TEXT[]
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_agent_memories(
  UUID, UUID[], UUID, TEXT, extensions.vector, INTEGER, DOUBLE PRECISION, TEXT[]
) TO service_role;
