-- Only service_role and postgres can insert usage events, and both may already run
-- ai_charged_cost_from_credits, so the insert trigger needs no elevated rights (#1108).

ALTER FUNCTION public.set_ai_usage_event_charged_cost() SECURITY INVOKER;
