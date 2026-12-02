CREATE TABLE IF NOT EXISTS public.calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.streams(id) ON DELETE CASCADE,
  initiated_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  call_type text NOT NULL CHECK (call_type IN ('voice', 'video')),
  call_mode text NOT NULL CHECK (call_mode IN ('private', 'group')),
  status text NOT NULL DEFAULT 'ringing'
    CHECK (status IN ('ringing', 'active', 'ended', 'cancelled', 'missed', 'rejected')),
  livekit_room_name text,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_calls_room_id ON public.calls(room_id);
CREATE INDEX IF NOT EXISTS idx_calls_status ON public.calls(status);
CREATE INDEX IF NOT EXISTS idx_calls_created_at ON public.calls(created_at DESC);

CREATE TABLE IF NOT EXISTS public.call_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id uuid NOT NULL REFERENCES public.calls(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invitation_status text NOT NULL DEFAULT 'invited'
    CHECK (invitation_status IN ('invited', 'accepted', 'rejected', 'left')),
  joined_at timestamptz,
  left_at timestamptz,
  is_muted boolean NOT NULL DEFAULT false,
  camera_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (call_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_call_participants_call ON public.call_participants(call_id);
CREATE INDEX IF NOT EXISTS idx_call_participants_user ON public.call_participants(user_id);

CREATE TABLE IF NOT EXISTS public.call_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id uuid NOT NULL REFERENCES public.calls(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  signal_type text NOT NULL CHECK (signal_type IN ('offer', 'answer', 'ice_candidate')),
  signal_payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_call_signals_call_created
  ON public.call_signals(call_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.call_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id uuid NOT NULL REFERENCES public.calls(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  call_result text NOT NULL,
  duration_seconds integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_call_history_call ON public.call_history(call_id);
CREATE INDEX IF NOT EXISTS idx_call_history_user ON public.call_history(user_id);
CREATE INDEX IF NOT EXISTS idx_call_history_created ON public.call_history(created_at DESC);

ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_history ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_call_participant(p_call_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.call_participants cp
    WHERE cp.call_id = p_call_id
      AND cp.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.calls c
    WHERE c.id = p_call_id
      AND c.initiated_by = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_call_participant(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_call_participant(uuid) TO authenticated;

DROP POLICY IF EXISTS "call participants can read calls" ON public.calls;
CREATE POLICY "call participants can read calls"
  ON public.calls FOR SELECT TO authenticated
  USING (
    initiated_by = auth.uid()
    OR public.is_call_participant(id)
  );

DROP POLICY IF EXISTS "room authenticated users can initiate calls" ON public.calls;
CREATE POLICY "room authenticated users can initiate calls"
  ON public.calls FOR INSERT TO authenticated
  WITH CHECK (
    initiated_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.streams s
      WHERE s.id = room_id
        AND s.status = 'live'
    )
  );

DROP POLICY IF EXISTS "call hosts and participants can update calls" ON public.calls;
CREATE POLICY "call hosts and participants can update calls"
  ON public.calls FOR UPDATE TO authenticated
  USING (
    initiated_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.call_participants cp
      WHERE cp.call_id = calls.id AND cp.user_id = auth.uid()
    )
  )
  WITH CHECK (
    initiated_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.call_participants cp
      WHERE cp.call_id = calls.id AND cp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "call participants can read participants" ON public.call_participants;
CREATE POLICY "call participants can read participants"
  ON public.call_participants FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_call_participant(call_id)
  );

DROP POLICY IF EXISTS "call hosts can invite participants" ON public.call_participants;
CREATE POLICY "call hosts can invite participants"
  ON public.call_participants FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.calls c
      WHERE c.id = call_id AND c.initiated_by = auth.uid()
    )
  );

DROP POLICY IF EXISTS "users can update their own call participation" ON public.call_participants;
CREATE POLICY "users can update their own call participation"
  ON public.call_participants FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.calls c
      WHERE c.id = call_id AND c.initiated_by = auth.uid()
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.calls c
      WHERE c.id = call_id AND c.initiated_by = auth.uid()
    )
  );

DROP POLICY IF EXISTS "call participants can exchange signalling" ON public.call_signals;
CREATE POLICY "call participants can exchange signalling"
  ON public.call_signals FOR ALL TO authenticated
  USING (
    sender_id = auth.uid()
    OR receiver_id = auth.uid()
  )
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.call_participants cp
      WHERE cp.call_id = call_signals.call_id
        AND cp.user_id IN (auth.uid(), receiver_id)
    )
  );

DROP POLICY IF EXISTS "users can read their call history" ON public.call_history;
CREATE POLICY "users can read their call history"
  ON public.call_history FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "users can record their call history" ON public.call_history;
CREATE POLICY "users can record their call history"
  ON public.call_history FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON public.calls TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.call_participants TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.call_signals TO authenticated;
GRANT SELECT, INSERT ON public.call_history TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'calls'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.calls;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'call_participants'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.call_participants;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'call_signals'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.call_signals;
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
