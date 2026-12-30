-- agent_events_due() follow-ups (#846 review):
--   * guest-reported decisions never expire (agentPolicy.ts#GUEST_REPORTED_SKILLS), so they no
--     longer count as due work, or the worker would wake every 30 s for nothing;
--   * a decision stuck in `executing` for 10 minutes wakes the worker so settleStuckExecutions()
--     runs without waiting for an unrelated event.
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
    WHERE s.status = 'pending'
      AND s.expires_at <= NOW()
      AND s.skill_id NOT IN ('guest_message_triage', 'guest_chat_report')
  )
  OR EXISTS (
    SELECT 1 FROM public.agent_suggestions s
    WHERE s.status = 'executing' AND s.updated_at < NOW() - INTERVAL '10 minutes'
  );
$$;

REVOKE ALL ON FUNCTION public.agent_events_due() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agent_events_due() TO service_role;
