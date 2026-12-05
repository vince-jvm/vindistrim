ALTER TABLE public.calls
  ALTER COLUMN room_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS callee_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.calls
  DROP CONSTRAINT IF EXISTS calls_direct_call_participants_check;

ALTER TABLE public.calls
  ADD CONSTRAINT calls_direct_call_participants_check CHECK (
    (room_id IS NULL AND callee_id IS NOT NULL AND call_mode = 'private' AND callee_id <> initiated_by)
    OR (room_id IS NOT NULL AND callee_id IS NULL)
  );

CREATE INDEX IF NOT EXISTS idx_calls_direct_callee_status
  ON public.calls (callee_id, status, created_at DESC)
  WHERE callee_id IS NOT NULL;

DROP POLICY IF EXISTS "call hosts and participants can update calls" ON public.calls;
CREATE POLICY "call hosts and participants can update calls"
  ON public.calls FOR UPDATE TO authenticated
  USING (
    room_id IS NOT NULL
    AND (
      initiated_by = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.call_participants cp
        WHERE cp.call_id = calls.id AND cp.user_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    room_id IS NOT NULL
    AND (
      initiated_by = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.call_participants cp
        WHERE cp.call_id = calls.id AND cp.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "call hosts can invite participants" ON public.call_participants;
CREATE POLICY "call hosts can invite participants"
  ON public.call_participants FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.calls c
      WHERE c.id = call_id
        AND c.room_id IS NOT NULL
        AND (user_id = auth.uid() OR c.initiated_by = auth.uid())
    )
  );

DROP POLICY IF EXISTS "users can update their own call participation" ON public.call_participants;
CREATE POLICY "users can update their own call participation"
  ON public.call_participants FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.calls c
      WHERE c.id = call_id
        AND c.room_id IS NOT NULL
        AND (user_id = auth.uid() OR c.initiated_by = auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.calls c
      WHERE c.id = call_id
        AND c.room_id IS NOT NULL
        AND (user_id = auth.uid() OR c.initiated_by = auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.request_direct_call(
  p_callee_id uuid,
  p_call_type text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_call_id uuid := gen_random_uuid();
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_callee_id IS NULL OR p_callee_id = v_caller_id THEN
    RAISE EXCEPTION 'Choose another user to call.';
  END IF;
  IF p_call_type NOT IN ('voice', 'video') THEN
    RAISE EXCEPTION 'Unsupported call type.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = p_callee_id AND u.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'This user is unavailable.';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      least(v_caller_id::text, p_callee_id::text) || ':' ||
      greatest(v_caller_id::text, p_callee_id::text),
      0
    )
  );

  IF EXISTS (
    SELECT 1
    FROM public.calls c
    WHERE c.room_id IS NULL
      AND c.status IN ('ringing', 'active')
      AND (
        (c.initiated_by = v_caller_id AND c.callee_id = p_callee_id)
        OR (c.initiated_by = p_callee_id AND c.callee_id = v_caller_id)
      )
  ) THEN
    RAISE EXCEPTION 'A call request or active call already exists between these users.';
  END IF;

  INSERT INTO public.calls (
    id, room_id, initiated_by, callee_id, call_type, call_mode,
    status, livekit_room_name
  )
  VALUES (
    v_call_id, NULL, v_caller_id, p_callee_id, p_call_type, 'private',
    'ringing', 'direct-' || v_call_id::text
  );

  INSERT INTO public.call_participants (call_id, user_id, invitation_status)
  VALUES
    (v_call_id, v_caller_id, 'invited'),
    (v_call_id, p_callee_id, 'invited');

  RETURN v_call_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.respond_to_direct_call(
  p_call_id uuid,
  p_accept boolean
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text;
  v_callee_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT c.status, c.callee_id
  INTO v_status, v_callee_id
  FROM public.calls c
  WHERE c.id = p_call_id AND c.room_id IS NULL AND c.call_mode = 'private'
  FOR UPDATE;

  IF NOT FOUND OR v_callee_id <> auth.uid() THEN
    RAISE EXCEPTION 'This call request is not addressed to you.' USING ERRCODE = '42501';
  END IF;
  IF v_status <> 'ringing' THEN
    RAISE EXCEPTION 'This call request is no longer waiting for approval.';
  END IF;

  IF p_accept THEN
    UPDATE public.call_participants
    SET invitation_status = 'accepted', joined_at = now(), left_at = NULL
    WHERE call_id = p_call_id AND user_id = auth.uid();

    UPDATE public.call_participants
    SET invitation_status = 'accepted', joined_at = now(), left_at = NULL
    WHERE call_id = p_call_id
      AND user_id = (SELECT initiated_by FROM public.calls WHERE id = p_call_id);

    UPDATE public.calls
    SET status = 'active', started_at = now()
    WHERE id = p_call_id;
    RETURN 'active';
  END IF;

  UPDATE public.call_participants
  SET invitation_status = 'rejected', left_at = now()
  WHERE call_id = p_call_id AND user_id = auth.uid();

  UPDATE public.call_participants
  SET invitation_status = 'left', left_at = now()
  WHERE call_id = p_call_id
    AND user_id = (SELECT initiated_by FROM public.calls WHERE id = p_call_id);

  UPDATE public.calls
  SET status = 'rejected', ended_at = now()
  WHERE id = p_call_id;
  RETURN 'rejected';
END;
$$;

CREATE OR REPLACE FUNCTION public.end_direct_call(p_call_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT c.status INTO v_status
  FROM public.calls c
  WHERE c.id = p_call_id
    AND c.room_id IS NULL
    AND c.call_mode = 'private'
    AND (c.initiated_by = auth.uid() OR c.callee_id = auth.uid())
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This call is unavailable.' USING ERRCODE = '42501';
  END IF;
  IF v_status NOT IN ('ringing', 'active') THEN
    RETURN v_status;
  END IF;

  UPDATE public.call_participants
  SET invitation_status = 'left', left_at = now()
  WHERE call_id = p_call_id AND user_id = auth.uid();

  UPDATE public.calls
  SET status = CASE WHEN v_status = 'ringing' THEN 'cancelled' ELSE 'ended' END,
      ended_at = now()
  WHERE id = p_call_id;

  RETURN CASE WHEN v_status = 'ringing' THEN 'cancelled' ELSE 'ended' END;
END;
$$;

REVOKE ALL ON FUNCTION public.request_direct_call(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.respond_to_direct_call(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.end_direct_call(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_direct_call(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_to_direct_call(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.end_direct_call(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
