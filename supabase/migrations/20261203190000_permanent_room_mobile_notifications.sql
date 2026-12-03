ALTER TABLE public.interactive_service_rooms
  ADD COLUMN IF NOT EXISTS live_session_id uuid;

CREATE TABLE IF NOT EXISTS public.interactive_service_room_subscriptions (
  room_id uuid NOT NULL REFERENCES public.interactive_service_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_interactive_room_subscriptions_user
  ON public.interactive_service_room_subscriptions (user_id);

ALTER TABLE public.interactive_service_room_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own interactive room subscriptions"
  ON public.interactive_service_room_subscriptions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users subscribe to permanent interactive rooms"
  ON public.interactive_service_room_subscriptions
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.interactive_service_rooms room
      WHERE room.id = room_id AND room.is_permanent = true
    )
  );

CREATE POLICY "Users update own interactive room subscriptions"
  ON public.interactive_service_room_subscriptions
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.interactive_service_rooms room
      WHERE room.id = room_id AND room.is_permanent = true
    )
  );

CREATE POLICY "Users unsubscribe from own interactive rooms"
  ON public.interactive_service_room_subscriptions
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.mobile_push_tokens (
  token text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('android', 'ios')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mobile_push_tokens_user
  ON public.mobile_push_tokens (user_id);

ALTER TABLE public.mobile_push_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own mobile push tokens"
  ON public.mobile_push_tokens
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users register own mobile push tokens"
  ON public.mobile_push_tokens
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users update own mobile push tokens"
  ON public.mobile_push_tokens
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users remove own mobile push tokens"
  ON public.mobile_push_tokens
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.interactive_service_room_live_notification_events (
  room_id uuid NOT NULL REFERENCES public.interactive_service_rooms(id) ON DELETE CASCADE,
  live_session_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('sending', 'sent', 'failed')),
  sent_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, live_session_id)
);

ALTER TABLE public.interactive_service_room_live_notification_events ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.claim_interactive_service_room_live_notification(
  p_room_id uuid,
  p_live_session_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.interactive_service_room_live_notification_events (room_id, live_session_id, status)
  VALUES (p_room_id, p_live_session_id, 'sending')
  ON CONFLICT (room_id, live_session_id) DO NOTHING;

  IF FOUND THEN
    RETURN true;
  END IF;

  UPDATE public.interactive_service_room_live_notification_events
  SET status = 'sending',
      error_message = NULL,
      updated_at = now()
  WHERE room_id = p_room_id
    AND live_session_id = p_live_session_id
    AND status = 'failed';

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_interactive_service_room_live_notification(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_interactive_service_room_live_notification(uuid, uuid)
  TO service_role;
