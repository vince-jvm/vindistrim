CREATE OR REPLACE FUNCTION public.enqueue_notification_event(
  p_event_type text,
  p_idempotency_key text,
  p_actor_id uuid,
  p_resource_type text,
  p_resource_id text,
  p_title text,
  p_message text,
  p_action_url text,
  p_image_url text,
  p_metadata jsonb,
  p_deliveries jsonb
)
RETURNS TABLE(event_id uuid, inserted boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_id uuid;
  v_inserted boolean := false;
BEGIN
  IF p_deliveries IS NULL OR jsonb_typeof(p_deliveries) <> 'array'
     OR jsonb_array_length(p_deliveries) > 5000 THEN
    RAISE EXCEPTION 'Deliveries must be an array of at most 5000 entries.';
  END IF;
  IF p_action_url IS NOT NULL
     AND p_action_url !~ '^(/$|/[^/]|https://(www\.)?vindistream\.com/)' THEN
    RAISE EXCEPTION 'Notification action URL must be a VindiStream URL.';
  END IF;

  INSERT INTO public.notification_events (
    event_type, event_category, idempotency_key, actor_id, resource_type, resource_id,
    title, message, action_url, image_url, metadata
  )
  VALUES (
    p_event_type,
    CASE
      WHEN p_event_type LIKE 'LIVESTREAM%' THEN 'livestreams'
      WHEN p_event_type LIKE 'CHAT_ROOM_INCOMING_CALL%' OR p_event_type LIKE 'CHAT_ROOM_MISSED_CALL%' THEN 'calls'
      WHEN p_event_type LIKE 'CHAT%' OR p_event_type LIKE 'ROOM%' OR p_event_type LIKE 'PRAYER%' THEN 'live_chat'
      WHEN p_event_type LIKE 'ORDER%' THEN 'orders'
      WHEN p_event_type IN ('PRODUCT_PUBLISHED', 'SPECIAL_OFFER_CREATED', 'FLASH_SALE_STARTED', 'PRODUCT_COMBO_CREATED', 'STORE_ANNOUNCEMENT_PUBLISHED') THEN 'store_promotions'
      WHEN p_event_type LIKE 'PRODUCT%' THEN 'marketplace'
      WHEN p_event_type LIKE 'STORE_%' THEN 'store_promotions'
      WHEN p_event_type LIKE 'ACCOUNT%' THEN 'account'
      ELSE 'system'
    END,
    p_idempotency_key, p_actor_id, p_resource_type, p_resource_id,
    p_title, p_message, p_action_url, p_image_url, COALESCE(p_metadata, '{}'::jsonb)
  )
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING id INTO v_event_id;

  IF v_event_id IS NULL THEN
    SELECT e.id INTO v_event_id
    FROM public.notification_events e
    WHERE e.idempotency_key = p_idempotency_key;
  ELSE
    v_inserted := true;
  END IF;
  IF v_event_id IS NULL THEN
    RAISE EXCEPTION 'Notification event could not be created or loaded.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_deliveries) AS d(recipient_id uuid, channel text)
    WHERE d.recipient_id IS NULL
       OR d.channel NOT IN ('in_app', 'android_push', 'web_push', 'whatsapp', 'facebook_page', 'messenger')
  ) THEN
    RAISE EXCEPTION 'Each notification delivery needs a recipient and supported channel.';
  END IF;

  INSERT INTO public.notification_queue (
    event_id, recipient_id, channel, payload, scheduled_at, next_attempt_at
  )
  SELECT
    v_event_id,
    d.recipient_id,
    d.channel,
    COALESCE(d.payload, jsonb_build_object(
      'title', p_title,
      'body', p_message,
      'url', p_action_url,
      'image', p_image_url
    )),
    COALESCE(d.scheduled_at, now()),
    COALESCE(d.scheduled_at, now())
  FROM jsonb_to_recordset(p_deliveries) AS d(
    recipient_id uuid,
    channel text,
    payload jsonb,
    scheduled_at timestamptz
  )
  ON CONFLICT ON CONSTRAINT notification_queue_event_id_recipient_id_channel_key DO NOTHING;

  RETURN QUERY SELECT v_event_id, v_inserted;
END;
$$;

NOTIFY pgrst, 'reload schema';
