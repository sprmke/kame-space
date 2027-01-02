-- Super-admin rollup for the agent health card on /admin/ai?tab=usage.
-- One row per (dimension, key) so the edge function never pages raw agent rows:
--   run_status        agent_runs by status, with credits
--   triage_runs       guest message triage runs, the ones that call the model (keys 'all' and
--                     'failed'), with percentiles of the model step ('extract') time
--   skip_reason       skipped runs by reason
--   error_code        failed runs by error code
--   suggestion_status agent_suggestions created in the range, by status
--   suggestion_edited executed suggestions the host edited first (key 'edited')
--   event_status      agent_events created in the range, by status
CREATE OR REPLACE FUNCTION public.super_admin_agent_health(p_since TIMESTAMPTZ)
RETURNS TABLE (
  dimension TEXT,
  key TEXT,
  total BIGINT,
  latency_p50_ms INT,
  latency_p95_ms INT,
  credits NUMERIC
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    'run_status'::TEXT,
    r.status,
    COUNT(*),
    NULL::INT,
    NULL::INT,
    SUM(r.credits)
  FROM public.agent_runs r
  WHERE r.created_at >= p_since
  GROUP BY r.status
  UNION ALL
  SELECT
    'triage_runs'::TEXT,
    k.key,
    COUNT(*) FILTER (WHERE k.key = 'all' OR t.status = 'failed'),
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY t.extract_ms))::INT,
    (percentile_disc(0.95) WITHIN GROUP (ORDER BY t.extract_ms))::INT,
    0::NUMERIC
  FROM (
    -- A failed run is recorded under the event type, not the skill (agentWorker.ts).
    SELECT r.status,
      (
        SELECT (step ->> 'ms')::INT
        FROM jsonb_array_elements(r.steps) AS step
        WHERE step ->> 'name' = 'extract'
        LIMIT 1
      ) AS extract_ms
    FROM public.agent_runs r
    WHERE r.created_at >= p_since
      AND r.skill_id IN ('guest_message_triage', 'inbox.guest_message')
      AND r.status <> 'skipped'
  ) t
  CROSS JOIN (VALUES ('all'), ('failed')) AS k (key)
  GROUP BY k.key
  UNION ALL
  SELECT 'skip_reason'::TEXT, COALESCE(r.skip_reason, 'unknown'), COUNT(*), NULL::INT, NULL::INT, 0::NUMERIC
  FROM public.agent_runs r
  WHERE r.created_at >= p_since AND r.status = 'skipped'
  GROUP BY 2
  UNION ALL
  SELECT 'error_code'::TEXT, COALESCE(r.error_code, 'unknown'), COUNT(*), NULL::INT, NULL::INT, 0::NUMERIC
  FROM public.agent_runs r
  WHERE r.created_at >= p_since AND r.status = 'failed'
  GROUP BY 2
  UNION ALL
  SELECT 'suggestion_status'::TEXT, s.status, COUNT(*), NULL::INT, NULL::INT, 0::NUMERIC
  FROM public.agent_suggestions s
  WHERE s.created_at >= p_since
  GROUP BY s.status
  UNION ALL
  SELECT 'suggestion_edited'::TEXT, 'edited', COUNT(*), NULL::INT, NULL::INT, 0::NUMERIC
  FROM public.agent_suggestions s
  WHERE s.created_at >= p_since AND s.status = 'executed' AND s.edited
  UNION ALL
  SELECT 'event_status'::TEXT, e.status, COUNT(*), NULL::INT, NULL::INT, 0::NUMERIC
  FROM public.agent_events e
  WHERE e.created_at >= p_since
  GROUP BY e.status;
$$;

REVOKE ALL ON FUNCTION public.super_admin_agent_health(TIMESTAMPTZ) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.super_admin_agent_health(TIMESTAMPTZ) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.super_admin_agent_health(TIMESTAMPTZ) TO service_role;
