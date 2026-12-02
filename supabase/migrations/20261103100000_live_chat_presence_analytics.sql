CREATE TABLE IF NOT EXISTS public.live_chat_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id uuid NOT NULL REFERENCES public.streams(id) ON DELETE CASCADE,
  participant_id text NOT NULL,
  session_id text NOT NULL,
  nickname text NOT NULL DEFAULT 'Guest',
  country text,
  country_code text,
  region text,
  city text,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  duration_seconds integer NOT NULL DEFAULT 0,
  messages_sent integer NOT NULL DEFAULT 0,
  UNIQUE (stream_id, participant_id, session_id)
);

CREATE INDEX IF NOT EXISTS idx_live_chat_participants_stream_joined
  ON public.live_chat_participants(stream_id, joined_at DESC);

CREATE INDEX IF NOT EXISTS idx_live_chat_participants_active
  ON public.live_chat_participants(stream_id, last_seen_at DESC)
  WHERE left_at IS NULL;

CREATE TABLE IF NOT EXISTS public.live_chat_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id uuid NOT NULL REFERENCES public.streams(id) ON DELETE CASCADE,
  participant_session_id uuid REFERENCES public.live_chat_participants(id) ON DELETE SET NULL,
  participant_id text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('joined', 'left', 'message')),
  message_id uuid REFERENCES public.chat_messages(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_live_chat_interactions_stream_created
  ON public.live_chat_interactions(stream_id, created_at DESC);

ALTER TABLE public.live_chat_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_chat_interactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stream owners can read live chat participants" ON public.live_chat_participants;
CREATE POLICY "stream owners can read live chat participants"
  ON public.live_chat_participants
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.streams s
      WHERE s.id = stream_id
        AND s.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "stream owners can read live chat interactions" ON public.live_chat_interactions;
CREATE POLICY "stream owners can read live chat interactions"
  ON public.live_chat_interactions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.streams s
      WHERE s.id = stream_id
        AND s.user_id = auth.uid()
    )
  );

GRANT SELECT ON public.live_chat_participants, public.live_chat_interactions TO authenticated;

CREATE OR REPLACE FUNCTION public.start_live_chat_participant(
  p_stream_id uuid,
  p_participant_id text,
  p_session_id text,
  p_nickname text,
  p_country text DEFAULT NULL,
  p_country_code text DEFAULT NULL,
  p_region text DEFAULT NULL,
  p_city text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF p_participant_id IS NULL OR length(p_participant_id) > 160
     OR p_session_id IS NULL OR length(p_session_id) > 160 THEN
    RAISE EXCEPTION 'Invalid participant session';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.streams
    WHERE id = p_stream_id AND status = 'live'
  ) THEN
    RAISE EXCEPTION 'Stream is not live';
  END IF;

  INSERT INTO public.live_chat_participants AS participant (
    stream_id, participant_id, session_id, nickname, country, country_code,
    region, city, joined_at, last_seen_at, left_at, duration_seconds, messages_sent
  )
  VALUES (
    p_stream_id, p_participant_id, p_session_id, left(coalesce(nullif(trim(p_nickname), ''), 'Guest'), 30),
    p_country, p_country_code, p_region, p_city, now(), now(), NULL, 0, 0
  )
  ON CONFLICT (stream_id, participant_id, session_id) DO UPDATE
  SET nickname = left(coalesce(nullif(trim(EXCLUDED.nickname), ''), 'Guest'), 30),
      country = coalesce(EXCLUDED.country, participant.country),
      country_code = coalesce(EXCLUDED.country_code, participant.country_code),
      region = coalesce(EXCLUDED.region, participant.region),
      city = coalesce(EXCLUDED.city, participant.city),
      joined_at = CASE WHEN participant.left_at IS NULL THEN participant.joined_at ELSE now() END,
      last_seen_at = now(),
      duration_seconds = CASE WHEN participant.left_at IS NULL THEN participant.duration_seconds ELSE 0 END,
      messages_sent = CASE WHEN participant.left_at IS NULL THEN participant.messages_sent ELSE 0 END,
      left_at = NULL
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.heartbeat_live_chat_participant(
  p_stream_id uuid,
  p_participant_id text,
  p_session_id text,
  p_nickname text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.live_chat_participants
  SET nickname = left(coalesce(nullif(trim(p_nickname), ''), nickname), 30),
      last_seen_at = now(),
      duration_seconds = greatest(
        duration_seconds,
        floor(extract(epoch FROM (now() - joined_at)))::integer
      )
  WHERE stream_id = p_stream_id
    AND participant_id = p_participant_id
    AND session_id = p_session_id
    AND left_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.streams
      WHERE id = p_stream_id AND status = 'live'
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.end_live_chat_participant(
  p_stream_id uuid,
  p_participant_id text,
  p_session_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.live_chat_participants
  SET left_at = now(),
      last_seen_at = now(),
      duration_seconds = greatest(
        duration_seconds,
        floor(extract(epoch FROM (now() - joined_at)))::integer
      )
  WHERE stream_id = p_stream_id
    AND participant_id = p_participant_id
    AND session_id = p_session_id
    AND left_at IS NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_live_chat_participant_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.live_chat_interactions (
      stream_id, participant_session_id, participant_id, event_type
    )
    VALUES (NEW.stream_id, NEW.id, NEW.participant_id, 'joined');
  ELSIF OLD.left_at IS DISTINCT FROM NEW.left_at THEN
    INSERT INTO public.live_chat_interactions (
      stream_id, participant_session_id, participant_id, event_type
    )
    VALUES (
      NEW.stream_id, NEW.id, NEW.participant_id,
      CASE WHEN NEW.left_at IS NULL THEN 'joined' ELSE 'left' END
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS live_chat_participant_activity ON public.live_chat_participants;
CREATE TRIGGER live_chat_participant_activity
  AFTER INSERT OR UPDATE OF left_at ON public.live_chat_participants
  FOR EACH ROW
  EXECUTE FUNCTION public.record_live_chat_participant_activity();

CREATE OR REPLACE FUNCTION public.record_live_chat_message_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_participant_session_id uuid;
BEGIN
  SELECT id INTO v_participant_session_id
  FROM public.live_chat_participants
  WHERE stream_id = NEW.stream_id
    AND participant_id = NEW.sender_id
    AND left_at IS NULL
  ORDER BY last_seen_at DESC
  LIMIT 1;

  IF v_participant_session_id IS NOT NULL THEN
    UPDATE public.live_chat_participants
    SET messages_sent = messages_sent + 1,
        last_seen_at = greatest(last_seen_at, NEW.created_at),
        duration_seconds = greatest(
          duration_seconds,
          floor(extract(epoch FROM (NEW.created_at - joined_at)))::integer
        )
    WHERE id = v_participant_session_id;

    INSERT INTO public.live_chat_interactions (
      stream_id, participant_session_id, participant_id, event_type, message_id, created_at
    )
    VALUES (
      NEW.stream_id, v_participant_session_id, NEW.sender_id, 'message', NEW.id, NEW.created_at
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS live_chat_message_activity ON public.chat_messages;
CREATE TRIGGER live_chat_message_activity
  AFTER INSERT ON public.chat_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.record_live_chat_message_activity();

CREATE OR REPLACE FUNCTION public.close_live_chat_participants_on_stream_end()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.live_chat_participants
  SET left_at = now(),
      duration_seconds = greatest(
        duration_seconds,
        floor(extract(epoch FROM (now() - joined_at)))::integer
      )
  WHERE stream_id = NEW.id
    AND left_at IS NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS close_live_chat_participants_on_stream_end ON public.streams;
CREATE TRIGGER close_live_chat_participants_on_stream_end
  AFTER UPDATE OF status ON public.streams
  FOR EACH ROW
  WHEN (OLD.status = 'live' AND NEW.status <> 'live')
  EXECUTE FUNCTION public.close_live_chat_participants_on_stream_end();

GRANT EXECUTE ON FUNCTION public.start_live_chat_participant(uuid, text, text, text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.heartbeat_live_chat_participant(uuid, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.end_live_chat_participant(uuid, text, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
