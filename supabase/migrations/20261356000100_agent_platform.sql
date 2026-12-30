-- Agentic operations platform, wave 1 (#846).
-- Plan: docs/workflow/in-progress/agentic-operations-platform.md
--
-- agent_events       transactional outbox: domain changes enqueue work in the same transaction.
-- agent_runs         one trace row per skill run (ids, enums, timings; never guest text).
-- agent_suggestions  the host's Decisions inbox: AI-prepared actions waiting for a yes.
-- agent_org_settings opt-in switch and per-action autonomy for each organization.
--
-- Every table is service-role only (RLS on, no client policies): the edge functions are the
-- access layer, same as the other AI tables.

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.agent_org_settings (
  organization_id UUID PRIMARY KEY REFERENCES public.organizations (id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  autonomy JSONB NOT NULL DEFAULT '{}'::jsonb,
  notify_guest BOOLEAN NOT NULL DEFAULT TRUE,
  disabled_property_ids UUID[] NOT NULL DEFAULT '{}',
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT agent_org_settings_autonomy_object CHECK (jsonb_typeof(autonomy) = 'object')
);

COMMENT ON TABLE public.agent_org_settings IS
  'Per-org switch for proactive AI agents and per-action autonomy (off | suggest | auto). Off by default.';

ALTER TABLE public.agent_org_settings ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Outbox
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.agent_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  property_id UUID REFERENCES public.properties (id) ON DELETE CASCADE,
  parking_id UUID REFERENCES public.parkings (id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  dedupe_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  coalesced_count INTEGER NOT NULL DEFAULT 0,
  available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_until TIMESTAMPTZ,
  last_error TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT agent_events_status_check CHECK (
    status IN ('pending', 'processing', 'done', 'skipped', 'failed', 'dead')
  ),
  CONSTRAINT agent_events_last_error_len CHECK (last_error IS NULL OR char_length(last_error) <= 200)
);

-- One pending event per dedupe key: a burst of guest messages coalesces into one run.
CREATE UNIQUE INDEX IF NOT EXISTS agent_events_pending_dedupe_idx
  ON public.agent_events (dedupe_key)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS agent_events_due_idx
  ON public.agent_events (available_at)
  WHERE status IN ('pending', 'processing');

CREATE INDEX IF NOT EXISTS agent_events_org_created_idx
  ON public.agent_events (organization_id, created_at DESC);

COMMENT ON TABLE public.agent_events IS
  'Agent outbox. Written by triggers and edge code in the same transaction as the domain change; drained by agent-worker-cron.';

ALTER TABLE public.agent_events ENABLE ROW LEVEL SECURITY;

-- Enqueue (or coalesce into) the pending event for a dedupe key. A repeat pushes the run time
-- forward (debounce) and keeps the newest payload, but never past two minutes after the first one:
-- a guest who keeps writing about a flood must not hold back their own report.
CREATE OR REPLACE FUNCTION public.enqueue_agent_event(
  p_organization_id UUID,
  p_property_id UUID,
  p_parking_id UUID,
  p_event_type TEXT,
  p_subject_type TEXT,
  p_subject_id TEXT,
  p_payload JSONB,
  p_dedupe_key TEXT,
  p_delay_seconds INTEGER DEFAULT 0
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.agent_events (
    organization_id, property_id, parking_id, event_type, subject_type, subject_id,
    payload, dedupe_key, available_at
  )
  VALUES (
    p_organization_id, p_property_id, p_parking_id, p_event_type, p_subject_type, p_subject_id,
    COALESCE(p_payload, '{}'::jsonb), p_dedupe_key,
    NOW() + make_interval(secs => GREATEST(COALESCE(p_delay_seconds, 0), 0))
  )
  ON CONFLICT (dedupe_key) WHERE status = 'pending'
  DO UPDATE SET
    payload = EXCLUDED.payload,
    available_at = GREATEST(
      public.agent_events.available_at,
      LEAST(EXCLUDED.available_at, public.agent_events.created_at + INTERVAL '2 minutes')
    ),
    coalesced_count = public.agent_events.coalesced_count + 1,
    updated_at = NOW()
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_agent_event(UUID, UUID, UUID, TEXT, TEXT, TEXT, JSONB, TEXT, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_agent_event(UUID, UUID, UUID, TEXT, TEXT, TEXT, JSONB, TEXT, INTEGER)
  TO service_role;

-- Claim due events for one worker run. SKIP LOCKED lets two workers run side by side without
-- taking the same row; locked_until returns a crashed worker's rows to the queue. A row whose
-- worker died on every attempt is closed as dead here, because no worker lived to do it.
CREATE OR REPLACE FUNCTION public.claim_agent_events(
  p_limit INTEGER,
  p_lock_seconds INTEGER,
  p_max_attempts INTEGER
)
RETURNS SETOF public.agent_events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.agent_events e
  SET status = 'dead',
      last_error = 'attempts_exhausted',
      locked_until = NULL,
      processed_at = NOW(),
      updated_at = NOW()
  WHERE e.status = 'processing'
    AND e.locked_until < NOW()
    AND e.attempts >= p_max_attempts;

  RETURN QUERY
  WITH due AS (
    SELECT e.id
    FROM public.agent_events e
    WHERE (
        (e.status = 'pending' AND e.available_at <= NOW())
        OR (e.status = 'processing' AND e.locked_until IS NOT NULL AND e.locked_until < NOW())
      )
    ORDER BY e.available_at
    LIMIT GREATEST(LEAST(p_limit, 50), 1)
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.agent_events e
  SET status = 'processing',
      attempts = e.attempts + 1,
      locked_until = NOW() + make_interval(secs => GREATEST(p_lock_seconds, 30)),
      updated_at = NOW()
  FROM due
  WHERE e.id = due.id
  RETURNING e.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_agent_events(INTEGER, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_agent_events(INTEGER, INTEGER, INTEGER) TO service_role;

-- ---------------------------------------------------------------------------
-- Run traces
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  property_id UUID REFERENCES public.properties (id) ON DELETE SET NULL,
  event_id UUID REFERENCES public.agent_events (id) ON DELETE SET NULL,
  skill_id TEXT NOT NULL,
  status TEXT NOT NULL,
  skip_reason TEXT,
  model TEXT,
  prompt_id TEXT,
  prompt_version TEXT,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  credits NUMERIC(12, 4) NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_code TEXT,
  suggestion_ids UUID[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT agent_runs_status_check CHECK (
    status IN ('proposed', 'auto_executed', 'noop', 'skipped', 'failed')
  )
);

CREATE INDEX IF NOT EXISTS agent_runs_org_created_idx
  ON public.agent_runs (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS agent_runs_created_idx
  ON public.agent_runs (created_at DESC);

COMMENT ON TABLE public.agent_runs IS
  'One row per agent skill run: what triggered it, the model, tokens, cost, timings and outcome. Ids and enums only.';

ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Decisions inbox
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.agent_suggestions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  property_id UUID REFERENCES public.properties (id) ON DELETE CASCADE,
  parking_id UUID REFERENCES public.parkings (id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  title TEXT NOT NULL,
  summary TEXT,
  rationale TEXT,
  priority TEXT NOT NULL DEFAULT 'normal',
  -- Sort key for To review: priority names do not sort by urgency.
  priority_rank SMALLINT NOT NULL GENERATED ALWAYS AS (
    CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END
  ) STORED,
  certainty TEXT NOT NULL DEFAULT 'likely',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  payload_version INTEGER NOT NULL DEFAULT 1,
  payload_hash TEXT NOT NULL,
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  memory_refs UUID[] NOT NULL DEFAULT '{}',
  dedupe_key TEXT NOT NULL,
  source_event_id UUID REFERENCES public.agent_events (id) ON DELETE SET NULL,
  run_id UUID REFERENCES public.agent_runs (id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  edited BOOLEAN NOT NULL DEFAULT FALSE,
  revision_count INTEGER NOT NULL DEFAULT 0,
  decided_by UUID,
  decided_at TIMESTAMPTZ,
  decision_reason TEXT,
  decision_note TEXT,
  result JSONB,
  undo_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT agent_suggestions_status_check CHECK (
    status IN (
      'pending', 'executing', 'executed', 'auto_executed', 'declined', 'expired',
      'failed', 'superseded', 'undone'
    )
  ),
  CONSTRAINT agent_suggestions_priority_check CHECK (priority IN ('urgent', 'high', 'normal', 'low')),
  CONSTRAINT agent_suggestions_certainty_check CHECK (certainty IN ('clear', 'likely', 'unsure')),
  CONSTRAINT agent_suggestions_decision_reason_check CHECK (
    decision_reason IS NULL
    OR decision_reason IN ('not_an_issue', 'already_handled', 'duplicate', 'wrong_details', 'other')
  ),
  CONSTRAINT agent_suggestions_text_lengths CHECK (
    char_length(title) <= 160
    AND (summary IS NULL OR char_length(summary) <= 600)
    AND (rationale IS NULL OR char_length(rationale) <= 600)
    AND (decision_note IS NULL OR char_length(decision_note) <= 500)
  ),
  CONSTRAINT agent_suggestions_listing_scope CHECK (property_id IS NULL OR parking_id IS NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS agent_suggestions_pending_dedupe_idx
  ON public.agent_suggestions (organization_id, dedupe_key)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS agent_suggestions_org_status_idx
  ON public.agent_suggestions (organization_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS agent_suggestions_org_queue_idx
  ON public.agent_suggestions (organization_id, priority_rank, created_at, id)
  WHERE status IN ('pending', 'executing');

CREATE INDEX IF NOT EXISTS agent_suggestions_property_status_idx
  ON public.agent_suggestions (property_id, status, created_at DESC)
  WHERE property_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS agent_suggestions_expiry_idx
  ON public.agent_suggestions (expires_at)
  WHERE status = 'pending';

COMMENT ON TABLE public.agent_suggestions IS
  'Decisions inbox: an AI-prepared action (payload + hash + evidence) waiting for a host to approve, edit, decline or redirect.';

ALTER TABLE public.agent_suggestions ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Maintenance: priority and provenance
-- ---------------------------------------------------------------------------

ALTER TABLE public.maintenance_items
  ADD COLUMN IF NOT EXISTS priority TEXT,
  ADD COLUMN IF NOT EXISTS source_suggestion_id UUID REFERENCES public.agent_suggestions (id) ON DELETE SET NULL;

ALTER TABLE public.maintenance_items DROP CONSTRAINT IF EXISTS maintenance_items_priority_check;
ALTER TABLE public.maintenance_items
  ADD CONSTRAINT maintenance_items_priority_check CHECK (
    priority IS NULL OR priority IN ('urgent', 'high', 'normal', 'low')
  );

COMMENT ON COLUMN public.maintenance_items.priority IS
  'urgent | high | normal | low. Null on items created before priorities existed.';
COMMENT ON COLUMN public.maintenance_items.source_suggestion_id IS
  'The agent suggestion that prepared this item, when an AI agent drafted it.';

-- ---------------------------------------------------------------------------
-- Signal: inbound guest messages
-- ---------------------------------------------------------------------------
--
-- Enqueues one debounced event per conversation, only for orgs that turned agents on. History
-- (Meta import and reconcile) never fires; keep the list equal to HISTORY_SOURCES in
-- _shared/agents/skills/guestMessageTriage.ts.

CREATE OR REPLACE FUNCTION public.agent_enqueue_inbound_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_property UUID;
  v_parking UUID;
BEGIN
  IF NEW.direction IS DISTINCT FROM 'inbound'
     OR COALESCE(NEW.source, '') IN ('import', 'reconcile') THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.agent_org_settings s
    WHERE s.organization_id = NEW.organization_id AND s.enabled
  ) THEN
    RETURN NEW;
  END IF;

  SELECT c.property_id, c.parking_id INTO v_property, v_parking
  FROM public.social_conversations c
  WHERE c.id = NEW.conversation_id;

  PERFORM public.enqueue_agent_event(
    NEW.organization_id,
    v_property,
    v_parking,
    'inbox.guest_message',
    'conversation',
    NEW.conversation_id::text,
    jsonb_build_object('conversationId', NEW.conversation_id, 'lastMessageId', NEW.id),
    'inbox.guest_message:' || NEW.conversation_id::text,
    45
  );
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Never block a guest's message on the agent outbox.
    RAISE WARNING 'agent_enqueue_inbound_message: %', SQLERRM;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.agent_enqueue_inbound_message() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS agent_enqueue_inbound_message ON public.social_messages;
CREATE TRIGGER agent_enqueue_inbound_message
  AFTER INSERT ON public.social_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.agent_enqueue_inbound_message();

-- ---------------------------------------------------------------------------
-- Notification types
-- ---------------------------------------------------------------------------

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (
  type IN (
    'booking_pending_review',
    'booking_ready_for_checkin',
    'booking_ready_for_checkout',
    'booking_sd_refund_due',
    'booking_gaf_auto_approved',
    'booking_pet_auto_approved',
    'booking_parking_matched',
    'parking_cancelled_by_host',
    'parking_request_cancelled',
    'parking_payment_expired',
    'parking_endorsement_failed',
    'inbox_new_message',
    'calendar_sync_failing',
    'calendar_conflict',
    'booking_external_imported',
    'booking_guest_form_completed',
    'booking_cancellation_requested',
    'booking_cancellation_request_resolved',
    'booking_cancelled_by_guest',
    'booking_refund_due',
    'booking_date_change_requested',
    'booking_date_change_resolved',
    'smart_pricing_updated',
    'property_settings_copied',
    'analytics_review_updated',
    'review_received',
    'review_due',
    'review_response_received',
    'maintenance_guest_reported',
    'guest_request_submitted',
    'booking_help_requested',
    'booking_receipt_uploaded',
    'booking_trip_viewed',
    'marketing_plan_ready',
    'marketing_item_due',
    'marketing_opportunity_urgent',
    'marketing_publish_held',
    'marketing_publish_failed',
    'billing_notice',
    'agent_decision_needed',
    'agent_action_done'
  )
);

-- ---------------------------------------------------------------------------
-- Worker cron (hosted). Gated on agent_events_due(), so idle runs cost no invocations.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.agent_events_due()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.agent_events e
    WHERE (e.status = 'pending' AND e.available_at <= NOW())
       OR (e.status = 'processing' AND e.locked_until < NOW())
  )
  OR EXISTS (
    SELECT 1 FROM public.agent_suggestions s
    WHERE s.status = 'pending' AND s.expires_at <= NOW()
  );
$$;

REVOKE ALL ON FUNCTION public.agent_events_due() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agent_events_due() TO service_role;

CREATE OR REPLACE FUNCTION public.sync_agent_worker_cron()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cron_expr text := '30 seconds';
  v_cmd text := $CMD$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/agent-worker-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'agent_worker_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Agent-Worker-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'agent_worker_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
)
WHERE public.agent_events_due();
$CMD$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'pg_cron is not installed');
  END IF;

  PERFORM cron.unschedule(jobname) FROM cron.job WHERE jobname = 'agent-worker';
  PERFORM cron.schedule('agent-worker', cron_expr, v_cmd);
  RETURN jsonb_build_object('ok', true, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object('ok', false, 'error', 'sync_agent_worker_cron failed: ' || sqlerrm);
END;
$$;

COMMENT ON FUNCTION public.sync_agent_worker_cron() IS
  'Rebuilds the agent-worker cron (every 30 s, gated on agent_events_due()). Safe to call without pg_cron/Vault.';

REVOKE ALL ON FUNCTION public.sync_agent_worker_cron() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_agent_worker_cron() TO service_role;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM public.sync_agent_worker_cron();
  END IF;
END
$do$;

-- Outbox retention: settled events after 14 days, dead ones after 30, runs after 90.
CREATE OR REPLACE FUNCTION public.prune_agent_outbox()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_events int := 0;
  v_runs int := 0;
BEGIN
  DELETE FROM public.agent_events
  WHERE (status IN ('done', 'skipped') AND processed_at < NOW() - INTERVAL '14 days')
     OR (status IN ('dead', 'failed') AND processed_at < NOW() - INTERVAL '30 days');
  GET DIAGNOSTICS v_events = ROW_COUNT;
  DELETE FROM public.agent_runs WHERE created_at < NOW() - INTERVAL '90 days';
  GET DIAGNOSTICS v_runs = ROW_COUNT;
  RETURN jsonb_build_object('events_deleted', v_events, 'runs_deleted', v_runs);
END;
$$;

REVOKE ALL ON FUNCTION public.prune_agent_outbox() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_agent_outbox() TO service_role;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobname) FROM cron.job WHERE jobname = 'agent-outbox-retention-daily';
    PERFORM cron.schedule('agent-outbox-retention-daily', '23 4 * * *', 'SELECT public.prune_agent_outbox();');
  END IF;
END
$do$;
