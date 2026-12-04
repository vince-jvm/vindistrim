CREATE TABLE IF NOT EXISTS public.direct_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_1_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  participant_2_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  last_message_preview TEXT,
  last_message_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT direct_conversations_distinct_participants CHECK (participant_1_id <> participant_2_id),
  CONSTRAINT direct_conversations_canonical_participants CHECK (participant_1_id < participant_2_id),
  CONSTRAINT direct_conversations_unique_pair UNIQUE (participant_1_id, participant_2_id)
);

CREATE TABLE IF NOT EXISTS public.direct_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.direct_conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_direct_conversations_participant_1
  ON public.direct_conversations (participant_1_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_direct_conversations_participant_2
  ON public.direct_conversations (participant_2_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_direct_messages_conversation_created
  ON public.direct_messages (conversation_id, created_at);

ALTER TABLE public.direct_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "direct_conversations_select_participants" ON public.direct_conversations;
CREATE POLICY "direct_conversations_select_participants"
  ON public.direct_conversations FOR SELECT TO authenticated
  USING (participant_1_id = auth.uid() OR participant_2_id = auth.uid());

DROP POLICY IF EXISTS "direct_conversations_insert_participant" ON public.direct_conversations;
CREATE POLICY "direct_conversations_insert_participant"
  ON public.direct_conversations FOR INSERT TO authenticated
  WITH CHECK (
    participant_1_id < participant_2_id
    AND (participant_1_id = auth.uid() OR participant_2_id = auth.uid())
  );

DROP POLICY IF EXISTS "direct_messages_select_participants" ON public.direct_messages;
CREATE POLICY "direct_messages_select_participants"
  ON public.direct_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.direct_conversations conversation
      WHERE conversation.id = direct_messages.conversation_id
        AND (conversation.participant_1_id = auth.uid() OR conversation.participant_2_id = auth.uid())
    )
  );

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
  );

DROP POLICY IF EXISTS "direct_messages_update_recipient_read_at" ON public.direct_messages;
CREATE POLICY "direct_messages_update_recipient_read_at"
  ON public.direct_messages FOR UPDATE TO authenticated
  USING (
    sender_id <> auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.direct_conversations conversation
      WHERE conversation.id = direct_messages.conversation_id
        AND (conversation.participant_1_id = auth.uid() OR conversation.participant_2_id = auth.uid())
    )
  )
  WITH CHECK (
    sender_id <> auth.uid()
    AND read_at IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.direct_conversations conversation
      WHERE conversation.id = direct_messages.conversation_id
        AND (conversation.participant_1_id = auth.uid() OR conversation.participant_2_id = auth.uid())
    )
  );

REVOKE ALL ON public.direct_conversations FROM PUBLIC, anon;
REVOKE ALL ON public.direct_messages FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.direct_conversations TO authenticated;
GRANT SELECT, INSERT ON public.direct_messages TO authenticated;
REVOKE UPDATE ON public.direct_messages FROM PUBLIC, anon, authenticated;
GRANT UPDATE (read_at) ON public.direct_messages TO authenticated;

CREATE OR REPLACE FUNCTION public.get_or_create_direct_conversation(other_user_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_user_id UUID := auth.uid();
  first_participant UUID;
  second_participant UUID;
  conversation_id UUID;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required to start a direct conversation.';
  END IF;
  IF other_user_id IS NULL OR other_user_id = current_user_id THEN
    RAISE EXCEPTION 'Choose another VindiStream member to start a direct conversation.';
  END IF;

  first_participant := LEAST(current_user_id, other_user_id);
  second_participant := GREATEST(current_user_id, other_user_id);

  INSERT INTO public.direct_conversations (participant_1_id, participant_2_id)
  VALUES (first_participant, second_participant)
  ON CONFLICT (participant_1_id, participant_2_id) DO NOTHING
  RETURNING id INTO conversation_id;

  IF conversation_id IS NULL THEN
    SELECT id INTO conversation_id
    FROM public.direct_conversations
    WHERE participant_1_id = first_participant
      AND participant_2_id = second_participant;
  END IF;

  RETURN conversation_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_or_create_direct_conversation(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_create_direct_conversation(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_direct_conversation_preview()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.direct_conversations
  SET last_message_preview = LEFT(NEW.body, 200),
      last_message_at = NEW.created_at,
      updated_at = NEW.created_at
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS direct_message_updates_conversation ON public.direct_messages;
CREATE TRIGGER direct_message_updates_conversation
  AFTER INSERT ON public.direct_messages
  FOR EACH ROW EXECUTE FUNCTION public.update_direct_conversation_preview();

REVOKE ALL ON FUNCTION public.update_direct_conversation_preview() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'direct_conversations'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.direct_conversations;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'direct_messages'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.direct_messages;
    END IF;
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
