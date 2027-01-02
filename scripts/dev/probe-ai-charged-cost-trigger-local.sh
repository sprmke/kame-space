#!/usr/bin/env bash
# The usage event insert trigger fills a missing charged cost when service_role inserts, without
# SECURITY DEFINER. Run against a seeded local stack with every migration applied; the inserts are
# rolled back.
set -euo pipefail

container="$(docker ps --format '{{.Names}}' | grep -x 'supabase_db_guest-form-management' || true)"
if [[ -z "$container" ]]; then
  echo "probe-ai-charged-cost-trigger-local: no local database container, run bun run start:supabase first"
  exit 1
fi

docker exec -i "$container" psql -U postgres -d "${PROBE_DB:-postgres}" -v ON_ERROR_STOP=1 -q <<'SQL'
BEGIN;
UPDATE public.ai_platform_global_settings SET credit_unit_usd = 0.001 WHERE id = 1;
SET LOCAL ROLE service_role;

DO $$
DECLARE
  org UUID := (SELECT id FROM public.organizations LIMIT 1);
  stored NUMERIC[];
BEGIN
  IF org IS NULL THEN
    RAISE EXCEPTION 'no organization to insert against, run bun run db:reset';
  END IF;

  IF (SELECT prosecdef FROM pg_proc
      WHERE oid = 'public.set_ai_usage_event_charged_cost()'::regprocedure) THEN
    RAISE EXCEPTION 'set_ai_usage_event_charged_cost is still SECURITY DEFINER';
  END IF;

  WITH inserted AS (
    INSERT INTO public.ai_platform_usage_events
      (organization_id, feature, provider, model, estimated_cost_usd, credits_consumed, charged_cost_usd)
    VALUES
      (org, 'probe', 'gemini', 'probe', 0.02, 3, NULL),
      (org, 'probe', 'gemini', 'probe', 0.001, 3, NULL),
      (org, 'probe', 'gemini', 'probe', 0.02, 3, 0.0005)
    RETURNING charged_cost_usd
  )
  SELECT array_agg(charged_cost_usd ORDER BY charged_cost_usd) INTO stored FROM inserted;

  IF stored IS DISTINCT FROM ARRAY[0.0005, 0.001, 0.003]::NUMERIC[] THEN
    RAISE EXCEPTION 'stored charged costs are %, expected {0.0005,0.001,0.003}', stored;
  END IF;
END;
$$;

ROLLBACK;
SQL

echo "probe-ai-charged-cost-trigger-local: OK"
