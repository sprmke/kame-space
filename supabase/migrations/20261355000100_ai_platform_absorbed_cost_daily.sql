-- What the platform spent per organization and day outside its recorded usage (issue #973). Its own
-- table, so host usage and the super admin spend figures, charts and row counts do not change.

CREATE TABLE public.ai_platform_absorbed_cost_daily (
  organization_id UUID NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,
  cost_usd NUMERIC(14, 6) NOT NULL DEFAULT 0,
  PRIMARY KEY (organization_id, usage_date)
);

COMMENT ON TABLE public.ai_platform_absorbed_cost_daily IS
  'USD the platform spent for an organization per day outside ai_platform_usage_daily: platform-only calls and paid attempts that failed over. Only the real-cost stop reads it.';

ALTER TABLE public.ai_platform_absorbed_cost_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_platform_absorbed_cost_daily FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_platform_absorbed_cost_daily TO service_role;

CREATE FUNCTION public.add_ai_platform_absorbed_cost(
  p_organization_id UUID,
  p_usage_date DATE,
  p_cost_usd NUMERIC
)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.ai_platform_absorbed_cost_daily (organization_id, usage_date, cost_usd)
  VALUES (p_organization_id, p_usage_date, p_cost_usd)
  ON CONFLICT (organization_id, usage_date) DO UPDATE SET
    cost_usd = ai_platform_absorbed_cost_daily.cost_usd + EXCLUDED.cost_usd;
$$;

REVOKE ALL ON FUNCTION public.add_ai_platform_absorbed_cost(UUID, DATE, NUMERIC)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_ai_platform_absorbed_cost(UUID, DATE, NUMERIC)
  TO service_role;
