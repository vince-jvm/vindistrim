ALTER TABLE public.facebook_notification_channels
  ADD COLUMN IF NOT EXISTS page_picture_url text,
  ADD COLUMN IF NOT EXISTS auto_announce_live boolean NOT NULL DEFAULT false;

ALTER TABLE public.marketing_social_accounts
  ADD COLUMN IF NOT EXISTS profile_picture_url text,
  ADD COLUMN IF NOT EXISTS page_tasks text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.marketing_social_publish_jobs
  ADD COLUMN IF NOT EXISTS asset_paths text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS link_url text;

CREATE TABLE IF NOT EXISTS public.marketing_social_insight_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.marketing_social_accounts(id) ON DELETE CASCADE,
  job_id uuid REFERENCES public.marketing_social_publish_jobs(id) ON DELETE SET NULL,
  external_object_id text NOT NULL,
  object_kind text NOT NULL CHECK (object_kind IN ('page', 'post')),
  metric_name text NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  metric_value numeric NOT NULL CHECK (metric_value >= 0),
  captured_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, external_object_id, object_kind, metric_name, period_start, period_end)
);

CREATE INDEX IF NOT EXISTS marketing_social_insight_history_date_idx
  ON public.marketing_social_insight_history(period_end DESC, account_id);

ALTER TABLE public.marketing_social_insight_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.marketing_social_insight_history FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.marketing_social_insight_history TO service_role;

CREATE TABLE IF NOT EXISTS public.facebook_live_announcement_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id uuid NOT NULL REFERENCES public.streams(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.facebook_notification_channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page_id text NOT NULL,
  stream_title text NOT NULL,
  thumbnail_url text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'published', 'failed', 'unknown', 'cancelled')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  processing_started_at timestamptz,
  external_post_id text,
  published_url text,
  last_error text,
  idempotency_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (stream_id, channel_id)
);

CREATE INDEX IF NOT EXISTS facebook_live_announcement_jobs_due_idx
  ON public.facebook_live_announcement_jobs(next_attempt_at, created_at)
  WHERE status = 'pending';

ALTER TABLE public.facebook_live_announcement_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.facebook_live_announcement_jobs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.facebook_live_announcement_jobs TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_facebook_live_announcements()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status = 'live'
     AND NEW.user_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'live') THEN
    INSERT INTO public.facebook_live_announcement_jobs (
      stream_id, channel_id, user_id, page_id, stream_title, thumbnail_url, idempotency_key
    )
    SELECT
      NEW.id, channel.id, channel.user_id, channel.page_id, NEW.title, NEW.thumbnail_url,
      NEW.id::text || ':' || channel.id::text
    FROM public.facebook_notification_channels AS channel
    WHERE channel.user_id = NEW.user_id
      AND channel.status = 'connected'
      AND channel.auto_announce_live = true
      AND channel.permissions @> ARRAY['pages_manage_posts']::text[]
    ON CONFLICT (stream_id, channel_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_facebook_live_announcements() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS enqueue_facebook_live_announcements ON public.streams;
CREATE TRIGGER enqueue_facebook_live_announcements
  AFTER INSERT OR UPDATE OF status ON public.streams
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_facebook_live_announcements();

CREATE OR REPLACE FUNCTION public.claim_facebook_live_announcement_jobs(p_limit integer DEFAULT 20)
RETURNS SETOF public.facebook_live_announcement_jobs
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH due AS (
    SELECT id
    FROM public.facebook_live_announcement_jobs
    WHERE status = 'pending'
      AND next_attempt_at <= now()
      AND attempts < 3
    ORDER BY next_attempt_at, created_at
    FOR UPDATE SKIP LOCKED
    LIMIT LEAST(GREATEST(p_limit, 1), 50)
  )
  UPDATE public.facebook_live_announcement_jobs AS job
  SET status = 'processing',
      attempts = job.attempts + 1,
      processing_started_at = now(),
      last_error = NULL,
      updated_at = now()
  FROM due
  WHERE job.id = due.id
  RETURNING job.*;
$$;

REVOKE ALL ON FUNCTION public.claim_facebook_live_announcement_jobs(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_facebook_live_announcement_jobs(integer) TO service_role;
