ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS attachment_path TEXT,
  ADD COLUMN IF NOT EXISTS attachment_name TEXT,
  ADD COLUMN IF NOT EXISTS attachment_mime TEXT,
  ADD COLUMN IF NOT EXISTS attachment_size BIGINT,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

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
      AND attachment_mime IN (
        'image/jpeg', 'image/png', 'image/webp', 'image/gif',
        'video/mp4', 'video/webm', 'video/quicktime'
      )
      AND attachment_size IS NOT NULL
      AND attachment_size BETWEEN 1 AND 52428800
      AND expires_at IS NOT NULL
    )
  );

CREATE INDEX IF NOT EXISTS idx_direct_messages_expiring_attachments
  ON public.direct_messages (expires_at)
  WHERE attachment_path IS NOT NULL;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'direct-message-media',
  'direct-message-media',
  FALSE,
  52428800,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime']
)
ON CONFLICT (id) DO UPDATE SET
  public = FALSE,
  file_size_limit = 52428800,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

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
    OR NEW.attachment_size NOT BETWEEN 1 AND 52428800
    OR NEW.attachment_mime NOT IN (
      'image/jpeg', 'image/png', 'image/webp', 'image/gif',
      'video/mp4', 'video/webm', 'video/quicktime'
    )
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

DROP TRIGGER IF EXISTS direct_message_set_attachment_expiry ON public.direct_messages;
CREATE TRIGGER direct_message_set_attachment_expiry
  BEFORE INSERT ON public.direct_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_direct_message_attachment_expiry();

REVOKE ALL ON FUNCTION public.set_direct_message_attachment_expiry() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "direct_messages_insert_sender" ON public.direct_messages;
CREATE POLICY "direct_messages_insert_sender"
  ON public.direct_messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.direct_conversations conversation
      WHERE conversation.id = direct_messages.conversation_id
        AND (conversation.participant_1_id = auth.uid() OR conversation.participant_2_id = auth.uid())
    )
    AND (
      attachment_path IS NULL
      OR (
        split_part(attachment_path, '/', 1) = conversation_id::TEXT
        AND split_part(attachment_path, '/', 2) = auth.uid()::TEXT
      )
    )
  );

DROP POLICY IF EXISTS "Direct message participants read unexpired media" ON storage.objects;
CREATE POLICY "Direct message participants read unexpired media"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'direct-message-media'
    AND EXISTS (
      SELECT 1
      FROM public.direct_messages message
      JOIN public.direct_conversations conversation ON conversation.id = message.conversation_id
      WHERE message.attachment_path = storage.objects.name
        AND message.expires_at > NOW()
        AND (conversation.participant_1_id = auth.uid() OR conversation.participant_2_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Direct message participants upload private media" ON storage.objects;
CREATE POLICY "Direct message participants upload private media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'direct-message-media'
    AND split_part(name, '/', 2) = auth.uid()::TEXT
    AND EXISTS (
      SELECT 1
      FROM public.direct_conversations conversation
      WHERE conversation.id::TEXT = split_part(name, '/', 1)
        AND (conversation.participant_1_id = auth.uid() OR conversation.participant_2_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Direct message participants delete own or expired media" ON storage.objects;
CREATE POLICY "Direct message participants delete own or expired media"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'direct-message-media'
    AND (
      (
        split_part(name, '/', 2) = auth.uid()::TEXT
        AND EXISTS (
          SELECT 1
          FROM public.direct_conversations conversation
          WHERE conversation.id::TEXT = split_part(name, '/', 1)
            AND (conversation.participant_1_id = auth.uid() OR conversation.participant_2_id = auth.uid())
        )
      )
      OR EXISTS (
        SELECT 1
        FROM public.direct_messages message
        JOIN public.direct_conversations conversation ON conversation.id = message.conversation_id
        WHERE message.attachment_path = storage.objects.name
          AND message.expires_at <= NOW()
          AND (conversation.participant_1_id = auth.uid() OR conversation.participant_2_id = auth.uid())
      )
    )
  );

NOTIFY pgrst, 'reload schema';
