-- What a host is charged per AI call, in USD, next to the real cost (issue #935).

ALTER TABLE public.ai_platform_usage_events
  ADD COLUMN IF NOT EXISTS charged_cost_usd NUMERIC(12, 6);

ALTER TABLE public.ai_platform_usage_daily
  ADD COLUMN IF NOT EXISTS charged_cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0;

ALTER TABLE public.ai_platform_property_usage_daily
  ADD COLUMN IF NOT EXISTS charged_cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.ai_platform_usage_events.charged_cost_usd IS
  'USD the host is charged for this call, never above estimated_cost_usd (the real cost). 0 when the platform absorbs the call.';
COMMENT ON COLUMN public.ai_platform_usage_daily.charged_cost_usd IS
  'USD charged to the organization this day. Backs the host-facing daily cost limit; estimated_cost_usd backs the platform ceiling.';
COMMENT ON COLUMN public.ai_platform_property_usage_daily.charged_cost_usd IS
  'USD charged for this property this day. Backs the property daily cost limit.';

-- The rule for a call or day without a recorded charge: the lower of the real cost and the
-- credits at the current price, which is what the daily limit counted until now.
CREATE FUNCTION public.ai_charged_cost_from_credits(
  p_estimated_cost_usd NUMERIC,
  p_credits_consumed NUMERIC
)
RETURNS NUMERIC
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT LEAST(
    COALESCE(p_estimated_cost_usd, 0),
    COALESCE(p_credits_consumed, 0) * (
      SELECT NULLIF(credit_unit_usd, 0) FROM public.ai_platform_global_settings WHERE id = 1
    )
  );
$$;

REVOKE ALL ON FUNCTION public.ai_charged_cost_from_credits(NUMERIC, NUMERIC)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_charged_cost_from_credits(NUMERIC, NUMERIC) TO service_role;

UPDATE public.ai_platform_usage_daily
SET charged_cost_usd = public.ai_charged_cost_from_credits(estimated_cost_usd, credits_consumed);

UPDATE public.ai_platform_property_usage_daily
SET charged_cost_usd = public.ai_charged_cost_from_credits(estimated_cost_usd, credits_consumed);

UPDATE public.ai_platform_usage_events
SET charged_cost_usd = public.ai_charged_cost_from_credits(estimated_cost_usd, credits_consumed);

ALTER TABLE public.ai_platform_usage_events
  ALTER COLUMN charged_cost_usd SET NOT NULL;

-- Functions deployed before this migration insert events without a charge.
CREATE FUNCTION public.set_ai_usage_event_charged_cost()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.charged_cost_usd :=
    public.ai_charged_cost_from_credits(NEW.estimated_cost_usd, NEW.credits_consumed);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_ai_usage_event_charged_cost()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER set_ai_usage_event_charged_cost
  BEFORE INSERT ON public.ai_platform_usage_events
  FOR EACH ROW
  WHEN (NEW.charged_cost_usd IS NULL)
  EXECUTE FUNCTION public.set_ai_usage_event_charged_cost();

-- Functions deployed before this migration omit p_charged_cost_usd: each call then counts at the
-- lower of its real cost and its credits.
DROP FUNCTION IF EXISTS public.increment_ai_platform_usage_daily(
  UUID, DATE, INT, BIGINT, BIGINT, NUMERIC, NUMERIC
);
DROP FUNCTION IF EXISTS public.increment_ai_platform_property_usage_daily(
  UUID, UUID, DATE, INT, BIGINT, BIGINT, NUMERIC, NUMERIC
);

CREATE FUNCTION public.increment_ai_platform_usage_daily(
  p_organization_id UUID,
  p_usage_date DATE,
  p_call_count INT,
  p_input_tokens BIGINT,
  p_output_tokens BIGINT,
  p_estimated_cost_usd NUMERIC,
  p_credits_consumed NUMERIC DEFAULT 0,
  p_charged_cost_usd NUMERIC DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.ai_platform_usage_daily (
    organization_id,
    usage_date,
    call_count,
    input_tokens,
    output_tokens,
    estimated_cost_usd,
    credits_consumed,
    charged_cost_usd
  )
  VALUES (
    p_organization_id,
    p_usage_date,
    p_call_count,
    p_input_tokens,
    p_output_tokens,
    p_estimated_cost_usd,
    p_credits_consumed,
    COALESCE(
      p_charged_cost_usd,
      public.ai_charged_cost_from_credits(p_estimated_cost_usd, p_credits_consumed)
    )
  )
  ON CONFLICT (organization_id, usage_date) DO UPDATE SET
    call_count = ai_platform_usage_daily.call_count + EXCLUDED.call_count,
    input_tokens = ai_platform_usage_daily.input_tokens + EXCLUDED.input_tokens,
    output_tokens = ai_platform_usage_daily.output_tokens + EXCLUDED.output_tokens,
    estimated_cost_usd = ai_platform_usage_daily.estimated_cost_usd + EXCLUDED.estimated_cost_usd,
    credits_consumed = ai_platform_usage_daily.credits_consumed + EXCLUDED.credits_consumed,
    charged_cost_usd = ai_platform_usage_daily.charged_cost_usd + EXCLUDED.charged_cost_usd;
END;
$$;

CREATE FUNCTION public.increment_ai_platform_property_usage_daily(
  p_organization_id UUID,
  p_property_id UUID,
  p_usage_date DATE,
  p_call_count INT,
  p_input_tokens BIGINT,
  p_output_tokens BIGINT,
  p_estimated_cost_usd NUMERIC,
  p_credits_consumed NUMERIC DEFAULT 0,
  p_charged_cost_usd NUMERIC DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.ai_platform_property_usage_daily (
    organization_id,
    property_id,
    usage_date,
    call_count,
    input_tokens,
    output_tokens,
    estimated_cost_usd,
    credits_consumed,
    charged_cost_usd
  )
  VALUES (
    p_organization_id,
    p_property_id,
    p_usage_date,
    p_call_count,
    p_input_tokens,
    p_output_tokens,
    p_estimated_cost_usd,
    p_credits_consumed,
    COALESCE(
      p_charged_cost_usd,
      public.ai_charged_cost_from_credits(p_estimated_cost_usd, p_credits_consumed)
    )
  )
  ON CONFLICT (property_id, usage_date) DO UPDATE SET
    call_count = ai_platform_property_usage_daily.call_count + EXCLUDED.call_count,
    input_tokens = ai_platform_property_usage_daily.input_tokens + EXCLUDED.input_tokens,
    output_tokens = ai_platform_property_usage_daily.output_tokens + EXCLUDED.output_tokens,
    estimated_cost_usd = ai_platform_property_usage_daily.estimated_cost_usd + EXCLUDED.estimated_cost_usd,
    credits_consumed = ai_platform_property_usage_daily.credits_consumed + EXCLUDED.credits_consumed,
    charged_cost_usd = ai_platform_property_usage_daily.charged_cost_usd + EXCLUDED.charged_cost_usd;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_ai_platform_usage_daily(
  UUID, DATE, INT, BIGINT, BIGINT, NUMERIC, NUMERIC, NUMERIC
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_ai_platform_usage_daily(
  UUID, DATE, INT, BIGINT, BIGINT, NUMERIC, NUMERIC, NUMERIC
) TO service_role;

REVOKE ALL ON FUNCTION public.increment_ai_platform_property_usage_daily(
  UUID, UUID, DATE, INT, BIGINT, BIGINT, NUMERIC, NUMERIC, NUMERIC
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_ai_platform_property_usage_daily(
  UUID, UUID, DATE, INT, BIGINT, BIGINT, NUMERIC, NUMERIC, NUMERIC
) TO service_role;
