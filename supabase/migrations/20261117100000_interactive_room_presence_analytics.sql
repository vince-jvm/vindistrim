CREATE TABLE IF NOT EXISTS public.interactive_service_participants (
  room_id uuid NOT NULL REFERENCES public.interactive_service_rooms(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  is_host boolean NOT NULL DEFAULT false,
  country text,
  region text,
  city text,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, session_id)
);

CREATE INDEX IF NOT EXISTS idx_interactive_service_participants_presence
  ON public.interactive_service_participants (room_id, last_seen_at DESC);

ALTER TABLE public.interactive_service_participants ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.track_interactive_service_participant(
  p_room_id uuid,
  p_session_id uuid,
  p_action text,
  p_country text DEFAULT NULL,
  p_region text DEFAULT NULL,
  p_city text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_host_id uuid;
  v_is_host boolean;
BEGIN
  IF p_room_id IS NULL OR p_session_id IS NULL THEN
    RAISE EXCEPTION 'Invalid participant presence session';
  END IF;

  IF p_action IS NULL OR p_action NOT IN ('joined', 'heartbeat', 'left') THEN
    RAISE EXCEPTION 'Invalid participant presence action';
  END IF;

  IF p_action = 'left' THEN
    DELETE FROM public.interactive_service_participants
    WHERE room_id = p_room_id AND session_id = p_session_id;
    RETURN;
  END IF;

  SELECT r.host_id INTO v_host_id
  FROM public.interactive_service_rooms r
  WHERE r.id = p_room_id AND r.is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Interactive room is not active';
  END IF;

  v_is_host := v_host_id IS NOT NULL AND v_host_id = auth.uid();

  IF p_action = 'joined' THEN
    INSERT INTO public.interactive_service_participants (
      room_id, session_id, is_host, country, region, city, joined_at, last_seen_at
    )
    VALUES (
      p_room_id, p_session_id, v_is_host,
      left(nullif(trim(p_country), ''), 100),
      left(nullif(trim(p_region), ''), 100),
      left(nullif(trim(p_city), ''), 100),
      now(), now()
    )
    ON CONFLICT (room_id, session_id) DO UPDATE
    SET is_host = EXCLUDED.is_host,
        country = EXCLUDED.country,
        region = EXCLUDED.region,
        city = EXCLUDED.city,
        joined_at = now(),
        last_seen_at = now();
  ELSE
    UPDATE public.interactive_service_participants
    SET last_seen_at = now(),
        country = coalesce(left(nullif(trim(p_country), ''), 100), country),
        region = coalesce(left(nullif(trim(p_region), ''), 100), region),
        city = coalesce(left(nullif(trim(p_city), ''), 100), city)
    WHERE room_id = p_room_id AND session_id = p_session_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_interactive_room_analytics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = auth.uid()
      AND (u.is_admin::text IN ('true', 't', '1') OR u.role = 'admin')
  ) THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.interactive_service_participants
  WHERE last_seen_at < now() - interval '10 minutes';

  SELECT jsonb_build_object(
    'live_participants', (
      SELECT count(*)
      FROM public.interactive_service_participants p
      JOIN public.interactive_service_rooms r ON r.id = p.room_id
      WHERE r.is_active = true
        AND p.last_seen_at >= now() - interval '60 seconds'
        AND EXISTS (
          SELECT 1
          FROM public.interactive_service_participants host
          WHERE host.room_id = p.room_id
            AND host.is_host = true
            AND host.last_seen_at >= now() - interval '60 seconds'
        )
    ),
    'live_rooms', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'room_id', r.id,
        'room_code', r.room_code,
        'title', coalesce(nullif(r.title, ''), 'Untitled room'),
        'participant_count', (
          SELECT count(*)
          FROM public.interactive_service_participants p
          WHERE p.room_id = r.id
            AND p.last_seen_at >= now() - interval '60 seconds'
        ),
        'max_participants', coalesce(r.max_participants, 0),
        'live_since', (
          SELECT min(p.joined_at)
          FROM public.interactive_service_participants p
          WHERE p.room_id = r.id
            AND p.is_host = true
            AND p.last_seen_at >= now() - interval '60 seconds'
        ),
        'locations', (
          SELECT coalesce(jsonb_agg(jsonb_build_object(
            'location', locations.location,
            'participants', locations.participants
          ) ORDER BY locations.participants DESC, locations.location), '[]'::jsonb)
          FROM (
            SELECT coalesce(
              nullif(concat_ws(', ',
                nullif(trim(p.city), ''),
                nullif(trim(p.region), ''),
                nullif(trim(p.country), '')
              ), ''),
              'Location unavailable'
            ) AS location,
              count(*) AS participants
            FROM public.interactive_service_participants p
            WHERE p.room_id = r.id
              AND p.last_seen_at >= now() - interval '60 seconds'
            GROUP BY 1
          ) locations
        )
      ) ORDER BY r.created_at DESC), '[]'::jsonb)
      FROM public.interactive_service_rooms r
      WHERE r.is_active = true
        AND EXISTS (
          SELECT 1
          FROM public.interactive_service_participants host
          WHERE host.room_id = r.id
            AND host.is_host = true
            AND host.last_seen_at >= now() - interval '60 seconds'
        )
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.track_interactive_service_participant(uuid, uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_interactive_service_participant(uuid, uuid, text, text, text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.get_interactive_room_analytics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_interactive_room_analytics() TO authenticated;

NOTIFY pgrst, 'reload schema';
