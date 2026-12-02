ALTER TABLE public.ai_agent_settings
  ADD COLUMN IF NOT EXISTS daily_social_post_limit integer NOT NULL DEFAULT 5
  CHECK (daily_social_post_limit BETWEEN 0 AND 100);

CREATE TABLE IF NOT EXISTS public.marketing_social_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL CHECK (platform IN ('facebook', 'instagram')),
  external_account_id text NOT NULL,
  display_name text NOT NULL,
  token_ciphertext text NOT NULL,
  token_expires_at timestamptz,
  permissions text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'connected'
    CHECK (status IN ('connected', 'reconnect_required', 'disconnected')),
  connected_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (platform, external_account_id)
);

CREATE TABLE IF NOT EXISTS public.marketing_social_oauth_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  state_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'exchanged')),
  discovered_accounts_ciphertext text,
  connected_external_account_ids text[] NOT NULL DEFAULT '{}',
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_social_publish_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.marketing_studio_projects(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.marketing_social_accounts(id) ON DELETE RESTRICT,
  campaign_id uuid REFERENCES public.marketing_campaigns(id) ON DELETE SET NULL,
  media_type text NOT NULL CHECK (media_type IN ('text', 'image', 'video')),
  asset_path text,
  caption text NOT NULL CHECK (char_length(caption) BETWEEN 1 AND 2200),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'scheduled', 'processing', 'published', 'failed', 'cancelled')),
  approval_status text NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'not_required')),
  scheduled_at timestamptz NOT NULL DEFAULT now(),
  external_post_id text,
  published_url text,
  error_message text,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 10),
  claimed_at timestamptz,
  published_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  idempotency_key text NOT NULL UNIQUE,
  provider_state jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(provider_state) = 'object')
);

CREATE TABLE IF NOT EXISTS public.marketing_social_post_metrics (
  job_id uuid PRIMARY KEY REFERENCES public.marketing_social_publish_jobs(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('facebook', 'instagram')),
  reach bigint CHECK (reach IS NULL OR reach >= 0),
  impressions bigint CHECK (impressions IS NULL OR impressions >= 0),
  engagement bigint CHECK (engagement IS NULL OR engagement >= 0),
  clicks bigint CHECK (clicks IS NULL OR clicks >= 0),
  raw_metrics jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(raw_metrics) = 'object'),
  synced_at timestamptz,
  error_message text
);

CREATE INDEX IF NOT EXISTS marketing_social_accounts_status_idx
  ON public.marketing_social_accounts(status, platform);
CREATE INDEX IF NOT EXISTS marketing_social_oauth_expiry_idx
  ON public.marketing_social_oauth_states(expires_at);
CREATE INDEX IF NOT EXISTS marketing_social_jobs_due_idx
  ON public.marketing_social_publish_jobs(status, scheduled_at)
  WHERE status IN ('pending', 'scheduled');
CREATE INDEX IF NOT EXISTS marketing_social_jobs_account_idx
  ON public.marketing_social_publish_jobs(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS marketing_social_post_metrics_synced_idx
  ON public.marketing_social_post_metrics(synced_at DESC);

ALTER TABLE public.marketing_social_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_social_oauth_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_social_publish_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_social_post_metrics ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.marketing_social_accounts, public.marketing_social_oauth_states,
  public.marketing_social_publish_jobs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.marketing_social_accounts, public.marketing_social_oauth_states,
  public.marketing_social_publish_jobs TO service_role;
REVOKE ALL ON public.marketing_social_post_metrics FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.marketing_social_post_metrics TO service_role;

CREATE OR REPLACE FUNCTION public.claim_marketing_social_job(p_job_id uuid)
RETURNS TABLE(claimed boolean, message text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit integer;
  v_agent_status text;
  v_published_today integer;
BEGIN
  SELECT daily_social_post_limit, status
    INTO v_limit, v_agent_status
    FROM public.ai_agent_settings
    WHERE singleton = true
    FOR UPDATE;

  IF NOT FOUND OR v_agent_status <> 'active' THEN
    RETURN QUERY SELECT false, 'Marketing agent is paused.';
    RETURN;
  END IF;

  SELECT count(*)::integer INTO v_published_today
    FROM public.marketing_social_publish_jobs
    WHERE (status IN ('processing', 'published') OR provider_state ->> 'publication_outcome' = 'unknown')
      AND coalesce(claimed_at, published_at) >= date_trunc('day', now());

  IF v_limit = 0 OR v_published_today >= v_limit THEN
    RETURN QUERY SELECT false, 'Daily social publishing limit reached.';
    RETURN;
  END IF;

  UPDATE public.marketing_social_publish_jobs
    SET status = 'processing', claimed_at = now(), attempts = attempts + 1,
        error_message = NULL, updated_at = now()
    WHERE id = p_job_id
      AND status IN ('pending', 'scheduled')
      AND approval_status IN ('approved', 'not_required')
      AND scheduled_at <= now()
      AND attempts < 3;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'Job is not due, approved, or available to process.';
    RETURN;
  END IF;

  RETURN QUERY SELECT true, NULL::text;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_marketing_social_job(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_marketing_social_job(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.claim_marketing_instagram_poll(p_job_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_agent_status text;
BEGIN
  SELECT status INTO v_agent_status
    FROM public.ai_agent_settings
    WHERE singleton = true
    FOR UPDATE;

  IF NOT FOUND OR v_agent_status <> 'active' THEN
    RETURN false;
  END IF;

  UPDATE public.marketing_social_publish_jobs
    SET claimed_at = now(), updated_at = now()
    WHERE id = p_job_id
      AND status = 'processing'
      AND provider_state ? 'instagram_container_id'
      AND (claimed_at IS NULL OR claimed_at < now() - interval '5 minutes');
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_marketing_instagram_poll(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_marketing_instagram_poll(uuid) TO service_role;
