-- Provider-scoped daily AI spend (issue #754). `ai_platform_usage_daily` is per organization and
-- has no provider column, so the per-provider budget cap (AI_BUDGET_USD_<PROVIDER>) reads this
-- rollup instead. The AI gateway adds every non-cached call to Anthropic, OpenAI or OpenCode Go here,
-- including platform-only and unbilled (mode 'none') calls.

CREATE TABLE IF NOT EXISTS public.ai_provider_usage_daily (
  provider TEXT NOT NULL,
  usage_date DATE NOT NULL,
  call_count INT NOT NULL DEFAULT 0,
  cost_usd NUMERIC(14, 6) NOT NULL DEFAULT 0,
  PRIMARY KEY (provider, usage_date)
);

COMMENT ON TABLE public.ai_provider_usage_daily IS
  'Daily AI spend per answering provider (anthropic, openai, opencode_go, gemini, groq). Backs the AI_BUDGET_USD_<PROVIDER> cap; written by the AI gateway only.';

ALTER TABLE public.ai_provider_usage_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_provider_usage_daily FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_provider_usage_daily TO service_role;

CREATE OR REPLACE FUNCTION public.increment_ai_provider_usage_daily(
  p_provider TEXT,
  p_usage_date DATE,
  p_call_count INT,
  p_cost_usd NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.ai_provider_usage_daily (provider, usage_date, call_count, cost_usd)
  VALUES (p_provider, p_usage_date, p_call_count, p_cost_usd)
  ON CONFLICT (provider, usage_date) DO UPDATE SET
    call_count = ai_provider_usage_daily.call_count + EXCLUDED.call_count,
    cost_usd = ai_provider_usage_daily.cost_usd + EXCLUDED.cost_usd;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_ai_provider_usage_daily(TEXT, DATE, INT, NUMERIC)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_ai_provider_usage_daily(TEXT, DATE, INT, NUMERIC)
  TO service_role;
