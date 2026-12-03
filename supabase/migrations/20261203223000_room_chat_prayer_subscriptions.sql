ALTER TABLE public.prayer_requests
  ADD COLUMN IF NOT EXISTS prayed_at timestamptz,
  ADD COLUMN IF NOT EXISTS prayed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS room_code text REFERENCES public.interactive_service_rooms(room_code) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_prayer_requests_room_created
  ON public.prayer_requests (room_code, created_at DESC)
  WHERE room_code IS NOT NULL;

ALTER TABLE public.service_chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read room chat messages" ON public.service_chat_messages;
CREATE POLICY "Anyone can read room chat messages"
  ON public.service_chat_messages
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Anyone can send room chat messages" ON public.service_chat_messages;
CREATE POLICY "Anyone can send room chat messages"
  ON public.service_chat_messages
  FOR INSERT TO anon, authenticated
  WITH CHECK (room_code <> '' AND length(message) <= 500);

DROP POLICY IF EXISTS "Authors and room hosts can update room chat messages" ON public.service_chat_messages;
CREATE POLICY "Authors and room hosts can update room chat messages"
  ON public.service_chat_messages
  FOR UPDATE TO authenticated
  USING (
    sender_id = auth.uid()::text
    OR EXISTS (
      SELECT 1
      FROM public.interactive_service_rooms room
      WHERE room.room_code = service_chat_messages.room_code
        AND room.host_id = auth.uid()
    )
  )
  WITH CHECK (
    length(message) <= 500
    AND (
      sender_id = auth.uid()::text
      OR EXISTS (
        SELECT 1
        FROM public.interactive_service_rooms room
        WHERE room.room_code = service_chat_messages.room_code
          AND room.host_id = auth.uid()
      )
    )
  );

GRANT SELECT, INSERT ON public.service_chat_messages TO anon, authenticated;
REVOKE UPDATE ON public.service_chat_messages FROM anon, authenticated;
GRANT UPDATE (message, is_deleted, deleted_by)
  ON public.service_chat_messages TO authenticated;

ALTER TABLE public.prayer_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read prayer requests" ON public.prayer_requests;
CREATE POLICY "Anyone can read prayer requests"
  ON public.prayer_requests
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Users can submit prayer requests" ON public.prayer_requests;
CREATE POLICY "Users can submit prayer requests"
  ON public.prayer_requests
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    (user_id IS NULL OR user_id = auth.uid())
    AND (
      room_code IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.interactive_service_rooms room
        WHERE room.room_code = prayer_requests.room_code
      )
    )
  );

DROP POLICY IF EXISTS "Authors and room hosts can update prayer requests" ON public.prayer_requests;
CREATE POLICY "Authors and room hosts can update prayer requests"
  ON public.prayer_requests
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.interactive_service_rooms room
      WHERE room.room_code = prayer_requests.room_code
        AND room.host_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.users profile
      WHERE profile.id = auth.uid()
        AND profile.role IN ('admin', 'broadcaster')
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.interactive_service_rooms room
      WHERE room.room_code = prayer_requests.room_code
        AND room.host_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.users profile
      WHERE profile.id = auth.uid()
        AND profile.role IN ('admin', 'broadcaster')
    )
  );

DROP POLICY IF EXISTS "Authors and room hosts can delete prayer requests" ON public.prayer_requests;
CREATE POLICY "Authors and room hosts can delete prayer requests"
  ON public.prayer_requests
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.interactive_service_rooms room
      WHERE room.room_code = prayer_requests.room_code
        AND room.host_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.users profile
      WHERE profile.id = auth.uid()
        AND profile.role IN ('admin', 'broadcaster')
    )
  );

GRANT SELECT, INSERT ON public.prayer_requests TO anon, authenticated;
REVOKE UPDATE ON public.prayer_requests FROM anon, authenticated;
GRANT UPDATE (name, request_text, is_urgent, status, prayed_at, prayed_by)
  ON public.prayer_requests TO authenticated;
GRANT DELETE ON public.prayer_requests TO authenticated;

CREATE TABLE IF NOT EXISTS public.interactive_room_activity_notification_events (
  event_type text NOT NULL CHECK (event_type IN ('message', 'prayer')),
  event_id uuid NOT NULL,
  room_id uuid NOT NULL REFERENCES public.interactive_service_rooms(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('sending', 'sent', 'failed')),
  sent_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_type, event_id)
);

ALTER TABLE public.interactive_room_activity_notification_events ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.interactive_room_activity_notification_events TO service_role;

CREATE OR REPLACE FUNCTION public.claim_interactive_room_activity_notification(
  p_event_type text,
  p_event_id uuid,
  p_room_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_event_type NOT IN ('message', 'prayer') THEN
    RETURN false;
  END IF;

  INSERT INTO public.interactive_room_activity_notification_events (event_type, event_id, room_id, status)
  VALUES (p_event_type, p_event_id, p_room_id, 'sending')
  ON CONFLICT (event_type, event_id) DO NOTHING;

  IF FOUND THEN
    RETURN true;
  END IF;

  UPDATE public.interactive_room_activity_notification_events
  SET status = 'sending',
      room_id = p_room_id,
      error_message = NULL,
      updated_at = now()
  WHERE event_type = p_event_type
    AND event_id = p_event_id
    AND status = 'failed';

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_interactive_room_activity_notification(text, uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_interactive_room_activity_notification(text, uuid, uuid)
  TO service_role;
