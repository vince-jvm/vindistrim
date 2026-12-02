-- Add publish fields to assignments so teachers can save drafts and publish
ALTER TABLE IF EXISTS public.assignments
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS published_at timestamptz;

UPDATE public.assignments SET published_at = now() WHERE is_published = TRUE AND published_at IS NULL;

GRANT SELECT, INSERT, UPDATE ON public.assignments TO authenticated;