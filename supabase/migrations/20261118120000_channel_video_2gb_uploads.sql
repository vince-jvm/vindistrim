-- Allow individual video objects up to 2 GiB in both video upload buckets.
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES
  ('channel-video', 'channel-video', true, 2147483648),
  ('channel-videos', 'channel-videos', true, 2147483648)
ON CONFLICT (id) DO UPDATE
  SET public = true,
      file_size_limit = 2147483648,
      allowed_mime_types = NULL;
