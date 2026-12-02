-- Store the Supabase playback URL for each completed stream.
ALTER TABLE public.streams
  ADD COLUMN IF NOT EXISTS recording_url text;

NOTIFY pgrst, 'reload schema';
