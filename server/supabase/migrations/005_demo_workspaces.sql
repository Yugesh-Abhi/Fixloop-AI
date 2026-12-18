
-- 005_demo_workspaces.sql
-- Isolated, persistent workspaces for FixLoop AI judge demonstrations.
-- Demo data is accessed exclusively through trusted backend service-role code.

CREATE TABLE IF NOT EXISTS public.demo_workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- SHA-256 hash of a cryptographically random demo access token.
  -- The plaintext token must never be stored in this table.
  token_hash TEXT NOT NULL UNIQUE,

  -- Complete isolated demo application state.
  state JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,

  CONSTRAINT demo_workspaces_token_hash_length
    CHECK (char_length(token_hash) = 64),

  CONSTRAINT demo_workspaces_state_is_object
    CHECK (jsonb_typeof(state) = 'object'),

  CONSTRAINT demo_workspaces_expiry_after_creation
    CHECK (expires_at > created_at)
);

-- Used by backend cleanup and expiry checks.
CREATE INDEX IF NOT EXISTS idx_demo_workspaces_expires_at
  ON public.demo_workspaces (expires_at);

-- No direct access from browser-facing Supabase roles.
ALTER TABLE public.demo_workspaces ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.demo_workspaces FROM PUBLIC;
REVOKE ALL ON TABLE public.demo_workspaces FROM anon;
REVOKE ALL ON TABLE public.demo_workspaces FROM authenticated;

-- Trusted backend service-role access only.
GRANT ALL ON TABLE public.demo_workspaces TO service_role;

COMMENT ON TABLE public.demo_workspaces IS
  'Isolated judge-demo workspaces. Access exclusively through trusted backend service-role code.';
