-- Super-admin rollup for the agent health card on /admin/ai?tab=usage.
-- One row per (dimension, key) so the edge function never pages raw agent rows:
--   run_status        agent_runs by status, with credits
--   model_runs        runs that called the model (key 'all'), with latency percentiles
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
    COALESCE(SUM(r.credits), 0)
  FROM public.agent_runs r
  WHERE r.created_at >= p_since
  GROUP BY r.status
  UNION ALL
  SELECT
    'model_runs'::TEXT,
    'all',
    COUNT(*),
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY r.latency_ms))::INT,
    (percentile_disc(0.95) WITHIN GROUP (ORDER BY r.latency_ms))::INT,
    0::NUMERIC
  FROM public.agent_runs r
  WHERE r.created_at >= p_since
    AND r.status IN ('proposed', 'auto_executed', 'noop', 'failed')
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
