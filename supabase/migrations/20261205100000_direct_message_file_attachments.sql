ALTER TABLE public.direct_messages
  DROP CONSTRAINT IF EXISTS direct_messages_attachment_metadata_check;

ALTER TABLE public.direct_messages
  ADD CONSTRAINT direct_messages_attachment_metadata_check CHECK (
    (
      attachment_path IS NULL
      AND attachment_name IS NULL
      AND attachment_mime IS NULL
      AND attachment_size IS NULL
      AND expires_at IS NULL
    )
    OR (
      attachment_path IS NOT NULL
      AND attachment_name IS NOT NULL
      AND length(attachment_name) BETWEEN 1 AND 255
      AND attachment_mime IS NOT NULL
      AND length(attachment_mime) <= 255
      AND attachment_mime ~ '^[[:alnum:]][[:alnum:]!#$&^_.+-]*/[[:alnum:]][[:alnum:]!#$&^_.+-]*$'
      AND attachment_size IS NOT NULL
      AND attachment_size BETWEEN 1 AND 52428800
      AND expires_at IS NOT NULL
    )
  );

UPDATE storage.buckets
SET allowed_mime_types = NULL,
    file_size_limit = 52428800
WHERE id = 'direct-message-media';

CREATE OR REPLACE FUNCTION public.set_direct_message_attachment_expiry()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.attachment_path IS NULL THEN
    NEW.attachment_name := NULL;
    NEW.attachment_mime := NULL;
    NEW.attachment_size := NULL;
    NEW.expires_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.attachment_size IS NULL
    OR NEW.attachment_mime IS NULL
    OR length(NEW.attachment_mime) > 255
    OR NEW.attachment_mime !~ '^[[:alnum:]][[:alnum:]!#$&^_.+-]*/[[:alnum:]][[:alnum:]!#$&^_.+-]*$'
    OR NEW.attachment_size NOT BETWEEN 1 AND 52428800
    OR split_part(NEW.attachment_path, '/', 1) <> NEW.conversation_id::TEXT
    OR split_part(NEW.attachment_path, '/', 2) <> NEW.sender_id::TEXT
    OR split_part(NEW.attachment_path, '/', 3) = ''
    OR array_length(string_to_array(NEW.attachment_path, '/'), 1) <> 3
  THEN
    RAISE EXCEPTION 'Invalid direct-message attachment.';
  END IF;

  NEW.expires_at := COALESCE(NEW.created_at, NOW()) + INTERVAL '24 hours';
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_direct_message_attachment_expiry() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
