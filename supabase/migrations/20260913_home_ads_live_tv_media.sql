-- Home ad rotation, live TV poster metadata, and channel video upload metadata.

-- Home ads are displayed in queue order and advance every two minutes.
ALTER TABLE public.ad_listings
  ADD COLUMN IF NOT EXISTS home_queue_position integer,
  ADD COLUMN IF NOT EXISTS home_interval_seconds integer NOT NULL DEFAULT 120;

UPDATE public.ad_listings
SET home_queue_position = CASE
  WHEN (schedule_times->>'home_queue_position') ~ '^[0-9]+$'
    THEN (schedule_times->>'home_queue_position')::integer
  ELSE NULL
END
WHERE placement = 'home-popup'
  AND home_queue_position IS NULL
  AND schedule_times ? 'home_queue_position';

UPDATE public.ad_listings
SET home_interval_seconds = 120
WHERE placement = 'home-popup'
  AND (home_interval_seconds IS NULL OR home_interval_seconds < 1);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ad_listings_home_queue_position_positive'
  ) THEN
    ALTER TABLE public.ad_listings
      ADD CONSTRAINT ad_listings_home_queue_position_positive
      CHECK (home_queue_position IS NULL OR home_queue_position > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ad_listings_home_interval_seconds_positive'
  ) THEN
    ALTER TABLE public.ad_listings
      ADD CONSTRAINT ad_listings_home_interval_seconds_positive
      CHECK (home_interval_seconds > 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_ad_listings_home_queue
  ON public.ad_listings (home_queue_position, created_at)
  WHERE placement = 'home-popup' AND is_active = true;

-- Channel posters are separate from logos and banners so they can be used as
-- the visual poster for TV channel cards and embeds.
ALTER TABLE public.tv_channels
  ADD COLUMN IF NOT EXISTS poster_url text,
  ADD COLUMN IF NOT EXISTS poster_alt text;

UPDATE public.tv_channels
SET poster_url = COALESCE(poster_url, banner_url)
WHERE poster_url IS NULL AND banner_url IS NOT NULL;

ALTER TABLE public.streams
  ADD COLUMN IF NOT EXISTS poster_url text,
  ADD COLUMN IF NOT EXISTS poster_alt text;

UPDATE public.streams
SET poster_url = COALESCE(poster_url, thumbnail_url)
WHERE poster_url IS NULL AND thumbnail_url IS NOT NULL;

-- Metadata for videos uploaded to a TV channel's channel-video storage bucket.
ALTER TABLE public.channel_videos
  ADD COLUMN IF NOT EXISTS storage_path text,
  ADD COLUMN IF NOT EXISTS thumbnail_path text,
  ADD COLUMN IF NOT EXISTS file_size_bytes bigint,
  ADD COLUMN IF NOT EXISTS mime_type text,
  ADD COLUMN IF NOT EXISTS upload_status text NOT NULL DEFAULT 'ready',
  ADD COLUMN IF NOT EXISTS uploaded_at timestamptz;

UPDATE public.channel_videos
SET uploaded_at = created_at
WHERE uploaded_at IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'channel_videos_upload_status_valid'
  ) THEN
    ALTER TABLE public.channel_videos
      ADD CONSTRAINT channel_videos_upload_status_valid
      CHECK (upload_status IN ('pending', 'processing', 'ready', 'failed'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_channel_videos_upload_status
  ON public.channel_videos (channel_id, upload_status, created_at DESC);

NOTIFY pgrst, 'reload schema';