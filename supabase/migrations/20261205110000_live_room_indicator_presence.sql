CREATE OR REPLACE FUNCTION public.get_live_interactive_service_room_ids()
RETURNS TABLE (room_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT room.id
  FROM public.interactive_service_rooms room
  WHERE room.is_active = true
    AND EXISTS (
      SELECT 1
      FROM public.interactive_service_participants host
      WHERE host.room_id = room.id
        AND host.is_host = true
        AND host.last_seen_at >= now() - interval '60 seconds'
    );
$$;

REVOKE ALL ON FUNCTION public.get_live_interactive_service_room_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_live_interactive_service_room_ids() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
