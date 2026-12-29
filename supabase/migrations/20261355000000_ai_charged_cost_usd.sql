-- What a host is charged per AI call, in USD, next to the real cost (issues #935, #973).

ALTER TABLE public.ai_platform_usage_events
  ADD COLUMN IF NOT EXISTS charged_cost_usd NUMERIC(12, 6);

ALTER TABLE public.ai_platform_usage_daily
  ADD COLUMN IF NOT EXISTS charged_cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0;

ALTER TABLE public.ai_platform_property_usage_daily
  ADD COLUMN IF NOT EXISTS charged_cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.ai_platform_usage_events.charged_cost_usd IS
  'USD the host is charged for this call, never above estimated_cost_usd (the real cost). 0 when the platform absorbs the call. NULL for events recorded before this column existed.';
COMMENT ON COLUMN public.ai_platform_usage_daily.charged_cost_usd IS
  'USD charged to the organization this day. Backs the host-facing daily cost limit; estimated_cost_usd backs the platform ceiling.';
COMMENT ON COLUMN public.ai_platform_property_usage_daily.charged_cost_usd IS
  'USD charged for this property this day. Backs the property daily cost limit.';

-- Existing days get the value the limit used until now (the lower of the real cost and the
-- credits at the current price), so a limit neither resets nor jumps on the day this ships.
UPDATE public.ai_platform_usage_daily
SET charged_cost_usd = LEAST(
  estimated_cost_usd,
  credits_consumed * (
    SELECT NULLIF(credit_unit_usd, 0) FROM public.ai_platform_global_settings WHERE id = 1
  )
);

UPDATE public.ai_platform_property_usage_daily
SET charged_cost_usd = LEAST(
  estimated_cost_usd,
  credits_consumed * (
    SELECT NULLIF(credit_unit_usd, 0) FROM public.ai_platform_global_settings WHERE id = 1
  )
);

-- A new parameter makes a new overload, so drop the old signatures first. Functions deployed
-- before this migration keep working: they omit p_charged_cost_usd and each call counts at the
-- lower of its real cost and its credits, which adds up to the day's old value or less.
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
      LEAST(
        p_estimated_cost_usd,
        p_credits_consumed * (
          SELECT NULLIF(credit_unit_usd, 0) FROM public.ai_platform_global_settings WHERE id = 1
        )
      )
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
      LEAST(
        p_estimated_cost_usd,
        p_credits_consumed * (
          SELECT NULLIF(credit_unit_usd, 0) FROM public.ai_platform_global_settings WHERE id = 1
        )
      )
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
