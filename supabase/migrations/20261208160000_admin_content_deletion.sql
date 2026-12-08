CREATE OR REPLACE FUNCTION public.admin_delete_store(p_store_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.users AS admin
    WHERE admin.id = auth.uid()
      AND (
        lower(COALESCE(admin.role, '')) IN ('super_admin', 'super')
      )
  ) THEN
    RAISE EXCEPTION 'Only platform admins can delete stores.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.ecom_products WHERE store_id = p_store_id;
  DELETE FROM public.stores WHERE id = p_store_id;
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_tv_channel(p_channel_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.users AS admin
    WHERE admin.id = auth.uid()
      AND (
        lower(COALESCE(admin.role, '')) IN ('super_admin', 'super')
      )
  ) THEN
    RAISE EXCEPTION 'Only platform admins can delete TV channels.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.tv_channels WHERE id = p_channel_id;
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_interactive_service_room(p_room_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_room_code text;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.users AS admin
    WHERE admin.id = auth.uid()
      AND (
        lower(COALESCE(admin.role, '')) IN ('super_admin', 'super')
      )
  ) THEN
    RAISE EXCEPTION 'Only platform admins can delete rooms.' USING ERRCODE = '42501';
  END IF;

  SELECT room.room_code
  INTO v_room_code
  FROM public.interactive_service_rooms AS room
  WHERE room.id = p_room_id
  FOR UPDATE;

  IF v_room_code IS NULL THEN
    RETURN false;
  END IF;

  DELETE FROM public.service_chat_messages WHERE room_code = v_room_code;
  DELETE FROM public.service_chat_bans WHERE room_code = v_room_code;
  DELETE FROM public.prayer_requests WHERE room_code = v_room_code;
  UPDATE public.classes SET room_code = NULL WHERE room_code = v_room_code;
  DELETE FROM public.interactive_service_rooms WHERE id = p_room_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_store(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_tv_channel(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_interactive_service_room(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_store(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_tv_channel(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_interactive_service_room(uuid) TO authenticated;
