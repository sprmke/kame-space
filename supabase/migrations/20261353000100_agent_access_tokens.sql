-- Agent access (#933): scoped, revocable tokens a host creates for their own AI agent.
--
-- Only the SHA-256 hash of a token is stored. Both tables are service-role only: edge
-- functions are the only readers and writers, so RLS is on with no policy.

CREATE TABLE IF NOT EXISTS public.agent_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  token_prefix text NOT NULL CHECK (char_length(token_prefix) <= 20),
  scopes text[] NOT NULL CHECK (
    scopes = ARRAY['read']::text[] OR scopes = ARRAY['read', 'write']::text[]
  ),
  expires_at timestamptz NOT NULL,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT agent_tokens_expiry_window CHECK (
    expires_at > created_at AND expires_at <= created_at + interval '366 days'
  )
);

CREATE INDEX IF NOT EXISTS idx_agent_tokens_user
  ON public.agent_tokens (user_id, created_at DESC);

ALTER TABLE public.agent_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.agent_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.agent_tokens TO service_role;

COMMENT ON TABLE public.agent_tokens IS
  'Agent access tokens. Hash only, never the token. Service-role only.';
COMMENT ON COLUMN public.agent_tokens.token_prefix IS
  'First characters of the token, shown in the settings list so a host can tell tokens apart.';

CREATE TABLE IF NOT EXISTS public.agent_write_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  token_id uuid NOT NULL REFERENCES public.agent_tokens (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  operation text NOT NULL,
  method text NOT NULL,
  path text NOT NULL,
  status integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_write_events_token
  ON public.agent_write_events (token_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_write_events_user
  ON public.agent_write_events (user_id);

ALTER TABLE public.agent_write_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.agent_write_events FROM PUBLIC, anon, authenticated;
-- `id` is an identity column, so inserts need no grant on its sequence.
GRANT ALL ON TABLE public.agent_write_events TO service_role;

COMMENT ON TABLE public.agent_write_events IS
  'One row per write made with an agent token. Never holds a request or response body.';
COMMENT ON COLUMN public.agent_write_events.status IS
  'HTTP status of the write. NULL means the write started and its result was not recorded.';
