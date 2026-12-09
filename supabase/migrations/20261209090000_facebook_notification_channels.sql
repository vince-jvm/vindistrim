ALTER TABLE public.marketing_social_oauth_states
  ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'marketing'
  CHECK (purpose IN ('marketing', 'facebook_channel'));

CREATE TABLE IF NOT EXISTS public.facebook_notification_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('profile', 'store')),
  target_id uuid NOT NULL,
  page_id text NOT NULL,
  page_name text NOT NULL,
  token_ciphertext text NOT NULL,
  token_expires_at timestamptz,
  permissions text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'connected'
    CHECK (status IN ('connected', 'reconnect_required', 'disconnected')),
  last_published_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT facebook_notification_profile_target
    CHECK (target_type <> 'profile' OR target_id = user_id),
  UNIQUE (user_id, target_type, target_id, page_id)
);

CREATE INDEX IF NOT EXISTS facebook_notification_channels_target_idx
  ON public.facebook_notification_channels(user_id, target_type, target_id, status);

CREATE TABLE IF NOT EXISTS public.facebook_notification_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.facebook_notification_channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  idempotency_key uuid NOT NULL UNIQUE,
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2200),
  status text NOT NULL DEFAULT 'publishing'
    CHECK (status IN ('publishing', 'published', 'failed', 'unknown')),
  external_post_id text,
  published_url text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS facebook_notification_posts_user_created_idx
  ON public.facebook_notification_posts(user_id, created_at DESC);

ALTER TABLE public.facebook_notification_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facebook_notification_posts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.facebook_notification_channels, public.facebook_notification_posts
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.facebook_notification_channels, public.facebook_notification_posts
  TO service_role;

CREATE OR REPLACE FUNCTION public.cleanup_facebook_notification_store_channels()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM public.facebook_notification_channels
  WHERE target_type = 'store' AND target_id = OLD.id;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_facebook_notification_store_channels() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS cleanup_facebook_notification_store_channels ON public.stores;
CREATE TRIGGER cleanup_facebook_notification_store_channels
  AFTER DELETE ON public.stores
  FOR EACH ROW
  EXECUTE FUNCTION public.cleanup_facebook_notification_store_channels();

DROP TRIGGER IF EXISTS cleanup_facebook_notification_store_channels_on_owner_change ON public.stores;
CREATE TRIGGER cleanup_facebook_notification_store_channels_on_owner_change
  AFTER UPDATE OF user_id ON public.stores
  FOR EACH ROW
  WHEN (OLD.user_id IS DISTINCT FROM NEW.user_id)
  EXECUTE FUNCTION public.cleanup_facebook_notification_store_channels();
