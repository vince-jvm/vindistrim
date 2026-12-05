CREATE OR REPLACE FUNCTION public.enqueue_direct_message_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_recipient_id uuid;
  v_sender_name text;
BEGIN
  SELECT
    CASE
      WHEN conversation.participant_1_id = NEW.sender_id THEN conversation.participant_2_id
      ELSE conversation.participant_1_id
    END
  INTO v_recipient_id
  FROM public.direct_conversations conversation
  WHERE conversation.id = NEW.conversation_id
    AND NEW.sender_id IN (conversation.participant_1_id, conversation.participant_2_id);

  IF v_recipient_id IS NULL THEN
    RAISE EXCEPTION 'Could not identify the direct-message recipient.';
  END IF;

  SELECT COALESCE(NULLIF(sender.name, ''), 'A VindiStream member')
  INTO v_sender_name
  FROM public.users sender
  WHERE sender.id = NEW.sender_id;

  PERFORM public.enqueue_user_notification_event(
    'CHAT_DIRECT_MESSAGE_RECEIVED',
    'direct-message:' || NEW.id::text,
    NEW.sender_id,
    'direct_message',
    NEW.conversation_id::text,
    v_recipient_id,
    'New private message',
    COALESCE(v_sender_name, 'A VindiStream member') || ' sent you a message.',
    '/?view=interactive-service&tab=chats&dm=' || NEW.sender_id::text,
    NULL,
    jsonb_build_object(
      'conversation_id', NEW.conversation_id,
      'message_id', NEW.id,
      'sender_id', NEW.sender_id
    )
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS direct_message_notification ON public.direct_messages;
CREATE TRIGGER direct_message_notification
  AFTER INSERT ON public.direct_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_direct_message_notification();

CREATE OR REPLACE FUNCTION public.enqueue_direct_call_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller_name text;
BEGIN
  IF NEW.room_id IS NOT NULL OR NEW.callee_id IS NULL OR NEW.status <> 'ringing' THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(NULLIF(caller.name, ''), 'A VindiStream member')
  INTO v_caller_name
  FROM public.users caller
  WHERE caller.id = NEW.initiated_by;

  PERFORM public.enqueue_user_notification_event(
    'CHAT_ROOM_INCOMING_CALL',
    'direct-call:' || NEW.id::text || ':incoming',
    NEW.initiated_by,
    'call',
    NEW.id::text,
    NEW.callee_id,
    CASE WHEN NEW.call_type = 'video' THEN 'Incoming video call' ELSE 'Incoming voice call' END,
    COALESCE(v_caller_name, 'A VindiStream member') || ' is calling you.',
    '/?view=interactive-service&tab=calls',
    NULL,
    jsonb_build_object(
      'call_id', NEW.id,
      'call_type', NEW.call_type,
      'caller_id', NEW.initiated_by
    )
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS direct_call_notification ON public.calls;
CREATE TRIGGER direct_call_notification
  AFTER INSERT ON public.calls
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_direct_call_notification();

DROP POLICY IF EXISTS "Direct conversation members can receive typing broadcasts" ON realtime.messages;
CREATE POLICY "Direct conversation members can receive typing broadcasts"
  ON realtime.messages FOR SELECT TO authenticated
  USING (
    realtime.topic() LIKE 'direct-messages:%'
    AND EXISTS (
      SELECT 1
      FROM public.direct_conversations conversation
      WHERE conversation.id::text = split_part(realtime.topic(), ':', 2)
        AND (conversation.participant_1_id = auth.uid() OR conversation.participant_2_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Direct conversation members can send typing broadcasts" ON realtime.messages;
CREATE POLICY "Direct conversation members can send typing broadcasts"
  ON realtime.messages FOR INSERT TO authenticated
  WITH CHECK (
    realtime.topic() LIKE 'direct-messages:%'
    AND EXISTS (
      SELECT 1
      FROM public.direct_conversations conversation
      WHERE conversation.id::text = split_part(realtime.topic(), ':', 2)
        AND (conversation.participant_1_id = auth.uid() OR conversation.participant_2_id = auth.uid())
    )
  );
