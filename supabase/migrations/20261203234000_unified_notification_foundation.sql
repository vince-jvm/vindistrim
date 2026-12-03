ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS body text,
  ADD COLUMN IF NOT EXISTS event_type text,
  ADD COLUMN IF NOT EXISTS resource_type text,
  ADD COLUMN IF NOT EXISTS resource_id text,
  ADD COLUMN IF NOT EXISTS action_url text,
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS dismissed_at timestamptz;

UPDATE public.notifications
SET body = COALESCE(body, message)
WHERE body IS NULL AND message IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own notifications" ON public.notifications;
CREATE POLICY "Users can view their own notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can mark notifications as read" ON public.notifications;
DROP POLICY IF EXISTS "Users can update own notification state" ON public.notifications;
CREATE POLICY "Users can update own notification state"
  ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete own notifications" ON public.notifications;
CREATE POLICY "Users can delete own notifications"
  ON public.notifications FOR DELETE TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "System can insert notifications" ON public.notifications;
REVOKE INSERT, UPDATE, DELETE ON public.notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.notifications TO authenticated;
GRANT UPDATE (is_read, dismissed_at) ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

CREATE TABLE IF NOT EXISTS public.notification_channel_preferences (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_category text NOT NULL CHECK (event_category IN (
    'livestreams', 'live_chat', 'calls', 'marketplace', 'store_promotions',
    'orders', 'account', 'system'
  )),
  channel text NOT NULL CHECK (channel IN (
    'in_app', 'android_push', 'web_push', 'whatsapp', 'facebook_page', 'messenger'
  )),
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, event_category, channel)
);

ALTER TABLE public.notification_channel_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own notification channel preferences"
  ON public.notification_channel_preferences FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_channel_preferences TO authenticated;
GRANT ALL ON public.notification_channel_preferences TO service_role;

CREATE TABLE IF NOT EXISTS public.notification_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (length(event_type) BETWEEN 1 AND 100),
  event_category text NOT NULL CHECK (event_category IN (
    'livestreams', 'live_chat', 'calls', 'marketplace', 'store_promotions',
    'orders', 'account', 'system'
  )),
  idempotency_key text NOT NULL UNIQUE CHECK (length(idempotency_key) BETWEEN 1 AND 200),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resource_type text,
  resource_id text,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 255),
  message text NOT NULL CHECK (length(message) <= 4000),
  action_url text,
  image_url text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notification_events_status_created
  ON public.notification_events (status, created_at);

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS event_id uuid REFERENCES public.notification_events(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_event_user
  ON public.notifications (event_id, user_id);

CREATE TABLE IF NOT EXISTS public.notification_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.notification_events(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN (
    'in_app', 'android_push', 'web_push', 'whatsapp', 'facebook_page', 'messenger'
  )),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'sent', 'failed', 'cancelled')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 8),
  scheduled_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  processing_started_at timestamptz,
  processed_at timestamptz,
  provider_message_id text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, recipient_id, channel)
);

CREATE INDEX IF NOT EXISTS idx_notification_queue_due
  ON public.notification_queue (next_attempt_at, scheduled_at)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_notification_queue_recipient
  ON public.notification_queue (recipient_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_delivery_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id uuid NOT NULL REFERENCES public.notification_queue(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN (
    'in_app', 'android_push', 'web_push', 'whatsapp', 'facebook_page', 'messenger'
  )),
  attempt integer NOT NULL CHECK (attempt BETWEEN 1 AND 8),
  status text NOT NULL CHECK (status IN ('sent', 'failed', 'skipped')),
  provider_message_id text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (queue_id, attempt)
);

ALTER TABLE public.notification_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_delivery_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_events, public.notification_queue,
  public.notification_delivery_logs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.notification_events, public.notification_queue,
  public.notification_delivery_logs TO service_role;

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

  INSERT INTO public.notification_queue (event_id, recipient_id, channel, payload, scheduled_at, next_attempt_at)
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
  ON CONFLICT (event_id, recipient_id, channel) DO NOTHING;

  RETURN QUERY SELECT v_event_id, v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_notification_event(
  text, text, uuid, text, text, text, text, text, text, jsonb, jsonb
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_notification_event(
  text, text, uuid, text, text, text, text, text, text, jsonb, jsonb
) TO service_role;

CREATE OR REPLACE FUNCTION public.claim_notification_deliveries(
  p_limit integer DEFAULT 100,
  p_recipient_id uuid DEFAULT NULL,
  p_event_id uuid DEFAULT NULL
)
RETURNS SETOF public.notification_queue
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.notification_queue
  SET status = CASE WHEN attempts >= 8 THEN 'failed' ELSE 'pending' END,
      processing_started_at = NULL,
      processed_at = CASE WHEN attempts >= 8 THEN now() ELSE NULL END,
      next_attempt_at = CASE WHEN attempts >= 8 THEN next_attempt_at ELSE now() END,
      last_error = CASE
        WHEN attempts >= 8 THEN COALESCE(last_error, 'Delivery worker stopped before recording the final attempt.')
        ELSE last_error
      END,
      updated_at = now()
  WHERE status = 'processing'
    AND (
      processing_started_at IS NULL
      OR processing_started_at < now() - interval '5 minutes'
    );

  RETURN QUERY
  WITH due AS (
    SELECT q.id
    FROM public.notification_queue q
    WHERE q.status = 'pending'
      AND q.scheduled_at <= now()
      AND q.next_attempt_at <= now()
      AND q.attempts < 8
      AND (p_recipient_id IS NULL OR q.recipient_id = p_recipient_id)
      AND (p_event_id IS NULL OR q.event_id = p_event_id)
    ORDER BY q.next_attempt_at, q.created_at
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 500)
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.notification_queue q
  SET status = 'processing',
      attempts = q.attempts + 1,
      processing_started_at = now(),
      updated_at = now()
  FROM due
  WHERE q.id = due.id
  RETURNING q.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_notification_deliveries(integer, uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_notification_deliveries(integer, uuid, uuid)
  TO service_role;

CREATE TABLE IF NOT EXISTS public.store_marketing_settings (
  store_id uuid PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
  marketing_enabled boolean NOT NULL DEFAULT false,
  default_channels text[] NOT NULL DEFAULT ARRAY['in_app']::text[]
    CHECK (default_channels <@ ARRAY['in_app', 'android_push', 'web_push', 'whatsapp', 'facebook_page', 'messenger']::text[]),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.store_customer_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subscribed boolean NOT NULL DEFAULT true,
  new_arrivals boolean NOT NULL DEFAULT false,
  special_offers boolean NOT NULL DEFAULT false,
  flash_sales boolean NOT NULL DEFAULT false,
  combos boolean NOT NULL DEFAULT false,
  back_in_stock boolean NOT NULL DEFAULT false,
  price_drops boolean NOT NULL DEFAULT false,
  announcements boolean NOT NULL DEFAULT false,
  consent_at timestamptz NOT NULL DEFAULT now(),
  opted_out_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_store_customer_subscriptions_user
  ON public.store_customer_subscriptions (user_id, subscribed);
CREATE INDEX IF NOT EXISTS idx_store_customer_subscriptions_store
  ON public.store_customer_subscriptions (store_id, subscribed);

CREATE TABLE IF NOT EXISTS public.product_notification_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.ecom_products(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  back_in_stock boolean NOT NULL DEFAULT false,
  price_drops boolean NOT NULL DEFAULT false,
  consent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_product_notification_subscriptions_product
  ON public.product_notification_subscriptions (product_id);

CREATE TABLE IF NOT EXISTS public.store_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  campaign_name text NOT NULL CHECK (length(campaign_name) BETWEEN 1 AND 160),
  campaign_type text NOT NULL CHECK (campaign_type IN (
    'new_product', 'special_offer', 'flash_sale', 'combo',
    'back_in_stock', 'price_drop', 'announcement'
  )),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 255),
  message text NOT NULL CHECK (length(message) BETWEEN 1 AND 4000),
  resource_type text,
  resource_id uuid,
  discount_details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(discount_details) = 'object'),
  audience_settings jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(audience_settings) = 'object'),
  selected_channels text[] NOT NULL DEFAULT ARRAY['in_app']::text[]
    CHECK (selected_channels <@ ARRAY['in_app', 'android_push', 'web_push', 'whatsapp', 'facebook_page', 'messenger']::text[]),
  scheduled_at timestamptz,
  starts_at timestamptz,
  ends_at timestamptz,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'processing', 'active', 'completed', 'paused', 'failed', 'cancelled')),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_store_campaigns_due
  ON public.store_campaigns (scheduled_at)
  WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS idx_store_campaigns_store_created
  ON public.store_campaigns (store_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.store_campaign_analytics (
  campaign_id uuid NOT NULL REFERENCES public.store_campaigns(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN (
    'in_app', 'android_push', 'web_push', 'whatsapp', 'facebook_page', 'messenger'
  )),
  attempted bigint NOT NULL DEFAULT 0 CHECK (attempted >= 0),
  delivered bigint NOT NULL DEFAULT 0 CHECK (delivered >= 0),
  failed bigint NOT NULL DEFAULT 0 CHECK (failed >= 0),
  clicks bigint NOT NULL DEFAULT 0 CHECK (clicks >= 0),
  product_visits bigint NOT NULL DEFAULT 0 CHECK (product_visits >= 0),
  add_to_cart bigint NOT NULL DEFAULT 0 CHECK (add_to_cart >= 0),
  attributed_orders bigint NOT NULL DEFAULT 0 CHECK (attributed_orders >= 0),
  attributed_revenue numeric(14,2) NOT NULL DEFAULT 0 CHECK (attributed_revenue >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign_id, channel)
);

CREATE TABLE IF NOT EXISTS public.store_campaign_clicks (
  campaign_id uuid NOT NULL REFERENCES public.store_campaigns(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  clicked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.whatsapp_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  phone_number text NOT NULL,
  consent_status text NOT NULL DEFAULT 'pending'
    CHECK (consent_status IN ('pending', 'active', 'opted_out')),
  consent_source text NOT NULL CHECK (length(consent_source) BETWEEN 1 AND 100),
  categories text[] NOT NULL DEFAULT ARRAY[]::text[]
    CHECK (categories <@ ARRAY['livestreams', 'live_chat', 'marketplace', 'store_promotions', 'orders', 'account']::text[]),
  consent_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  opted_out_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.store_marketing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_customer_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_notification_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_campaign_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_campaign_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_consents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Store owners manage marketing settings"
  ON public.store_marketing_settings FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_id AND s.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_id AND s.user_id = auth.uid()));

CREATE POLICY "Customers manage own store marketing subscriptions"
  ON public.store_customer_subscriptions FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "Store owners view store marketing subscribers"
  ON public.store_customer_subscriptions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_id AND s.user_id = auth.uid()));

CREATE POLICY "Customers manage own product notification subscriptions"
  ON public.product_notification_subscriptions FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Store owners manage own campaigns"
  ON public.store_campaigns FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_id AND s.user_id = auth.uid()))
  WITH CHECK (
    created_by = auth.uid()
    AND EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_id AND s.user_id = auth.uid())
  );
CREATE POLICY "Store owners view own campaign analytics"
  ON public.store_campaign_analytics FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.store_campaigns c
    JOIN public.stores s ON s.id = c.store_id
    WHERE c.id = campaign_id AND s.user_id = auth.uid()
  ));

CREATE POLICY "Users manage own WhatsApp consent"
  ON public.whatsapp_consents FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND consent_status <> 'active'
  );

REVOKE ALL ON public.store_marketing_settings, public.store_customer_subscriptions,
  public.product_notification_subscriptions, public.store_campaigns,
  public.store_campaign_analytics, public.store_campaign_clicks, public.whatsapp_consents
  FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_marketing_settings,
  public.store_customer_subscriptions, public.product_notification_subscriptions,
  public.store_campaigns, public.whatsapp_consents TO authenticated;
GRANT SELECT ON public.store_campaign_analytics TO authenticated;
GRANT ALL ON public.store_marketing_settings, public.store_customer_subscriptions,
  public.product_notification_subscriptions, public.store_campaigns,
  public.store_campaign_analytics, public.store_campaign_clicks, public.whatsapp_consents TO service_role;

REVOKE INSERT ON public.store_customer_subscriptions FROM authenticated;
GRANT INSERT (
  store_id, user_id, subscribed, new_arrivals, special_offers, flash_sales,
  combos, back_in_stock, price_drops, announcements
) ON public.store_customer_subscriptions TO authenticated;
REVOKE UPDATE ON public.store_customer_subscriptions FROM authenticated;
GRANT UPDATE (
  subscribed, new_arrivals, special_offers, flash_sales, combos,
  back_in_stock, price_drops, announcements, opted_out_at, updated_at
) ON public.store_customer_subscriptions TO authenticated;

REVOKE INSERT ON public.whatsapp_consents FROM authenticated;
GRANT INSERT (user_id, phone_number, consent_status, consent_source, categories)
  ON public.whatsapp_consents TO authenticated;
REVOKE UPDATE ON public.whatsapp_consents FROM authenticated;
GRANT UPDATE (phone_number, consent_status, consent_source, categories, opted_out_at, updated_at)
  ON public.whatsapp_consents TO authenticated;

CREATE OR REPLACE FUNCTION public.enqueue_user_notification_event(
  p_event_type text,
  p_idempotency_key text,
  p_actor_id uuid,
  p_resource_type text,
  p_resource_id text,
  p_recipient_id uuid,
  p_title text,
  p_message text,
  p_action_url text,
  p_image_url text,
  p_metadata jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deliveries jsonb;
  v_event_id uuid;
BEGIN
  IF p_recipient_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_agg(jsonb_build_object(
    'recipient_id', p_recipient_id,
    'channel', channel_name,
    'payload', jsonb_build_object(
      'title', p_title,
      'body', p_message,
      'url', p_action_url,
      'image', p_image_url
    )
  ))
  INTO v_deliveries
  FROM unnest(ARRAY['in_app', 'android_push', 'web_push']::text[]) AS channels(channel_name);

  SELECT queued.event_id
  INTO v_event_id
  FROM public.enqueue_notification_event(
    p_event_type,
    p_idempotency_key,
    p_actor_id,
    p_resource_type,
    p_resource_id,
    p_title,
    p_message,
    p_action_url,
    p_image_url,
    COALESCE(p_metadata, '{}'::jsonb),
    COALESCE(v_deliveries, '[]'::jsonb)
  ) AS queued;

  RETURN v_event_id;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_user_notification_event(
  text, text, uuid, text, text, uuid, text, text, text, text, jsonb
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_user_notification_event(
  text, text, uuid, text, text, uuid, text, text, text, text, jsonb
) TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_stream_status_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_type text;
  v_title text;
  v_message text;
  v_deliveries jsonb;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;
  IF COALESCE(NEW.status, '') NOT IN ('live', 'ended') OR (TG_OP = 'INSERT' AND NEW.status <> 'live')
     OR NEW.channel_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_event_type := CASE WHEN NEW.status = 'live' THEN 'LIVESTREAM_STARTED' ELSE 'LIVESTREAM_ENDED' END;
  v_title := left(
    CASE WHEN NEW.status = 'live' THEN 'Live now: ' ELSE 'Livestream ended: ' END || NEW.title,
    255
  );
  v_message := CASE
    WHEN NEW.status = 'live' THEN 'A channel you follow is live now. Join the stream.'
    ELSE 'A channel you follow has ended its livestream.'
  END;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'recipient_id', subscription.user_id,
    'channel', delivery_channel.channel_name,
    'payload', jsonb_build_object(
      'title', v_title,
      'body', v_message,
      'url', '/?view=viewer&stream=' || NEW.id::text,
      'image', NEW.thumbnail_url
    )
  )), '[]'::jsonb)
  INTO v_deliveries
  FROM public.channel_subscriptions subscription
  CROSS JOIN unnest(ARRAY['in_app', 'android_push', 'web_push']::text[]) AS delivery_channel(channel_name)
  WHERE subscription.channel_id = NEW.channel_id
    AND subscription.notify_live IS TRUE
    AND subscription.user_id IS DISTINCT FROM NEW.user_id;

  IF jsonb_array_length(v_deliveries) > 0 THEN
    PERFORM public.enqueue_notification_event(
      v_event_type,
      'stream:' || NEW.id::text || ':' || NEW.status || ':' || clock_timestamp()::text,
      NEW.user_id,
      'livestream',
      NEW.id::text,
      v_title,
      v_message,
      '/?view=viewer&stream=' || NEW.id::text,
      NEW.thumbnail_url,
      jsonb_build_object('stream_id', NEW.id, 'channel_id', NEW.channel_id, 'status', NEW.status),
      v_deliveries
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_stream_status_notification()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_stream_status_notification() TO service_role;

DROP TRIGGER IF EXISTS enqueue_stream_status_notification ON public.streams;
CREATE TRIGGER enqueue_stream_status_notification
  AFTER INSERT OR UPDATE OF status ON public.streams
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_stream_status_notification();

DROP POLICY IF EXISTS ecom_orders_customer_insert ON public.ecom_orders;
CREATE POLICY ecom_orders_customer_insert ON public.ecom_orders
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      status = 'pending'
      AND payment_confirmed_at IS NULL
      AND payment_confirmed_by IS NULL
      AND customer_id IN (
        SELECT id FROM public.ecom_customers
        WHERE user_id = auth.uid()
          OR lower(email) = lower((SELECT email FROM public.users WHERE id = auth.uid()))
      )
    )
    OR EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND (is_admin = true OR role IN ('admin', 'super_admin', 'super'))
    )
  );

CREATE OR REPLACE FUNCTION public.enqueue_marketplace_order_notification(
  p_order_id uuid,
  p_recipient_id uuid,
  p_actor_id uuid,
  p_recipient_role text,
  p_event_type text,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_ref text := upper(left(p_order_id::text, 8));
  v_title text;
  v_message text;
  v_action_url text;
BEGIN
  IF p_recipient_id IS NULL THEN
    RETURN;
  END IF;

  IF p_event_type = 'ORDER_PLACED' THEN
    v_title := CASE WHEN p_recipient_role = 'store_owner' THEN 'New marketplace order' ELSE 'Order received' END;
    v_message := CASE
      WHEN p_recipient_role = 'store_owner' AND p_status = 'paid'
        THEN 'Order #' || v_order_ref || ' was placed and payment is confirmed.'
      WHEN p_recipient_role = 'store_owner'
        THEN 'Order #' || v_order_ref || ' was placed. Payment is pending confirmation.'
      WHEN p_status = 'paid'
        THEN 'Order #' || v_order_ref || ' was received and payment is confirmed.'
      ELSE 'Order #' || v_order_ref || ' was received and is awaiting payment confirmation.'
    END;
  ELSIF p_event_type = 'ORDER_PAYMENT_CONFIRMED' THEN
    v_title := 'Payment confirmed';
    v_message := 'Payment for order #' || v_order_ref || ' has been confirmed.';
  ELSE
    v_title := 'Order status updated';
    v_message := 'Order #' || v_order_ref || ' is now ' || left(COALESCE(p_status, 'updated'), 40) || '.';
  END IF;

  v_action_url := CASE
    WHEN p_recipient_role = 'store_owner' THEN '/?view=store-office'
    ELSE '/?view=my-orders'
  END;

  PERFORM public.enqueue_user_notification_event(
    p_event_type,
    'order:' || p_order_id::text || ':' || p_event_type || ':' || p_recipient_role || ':' || clock_timestamp()::text,
    p_actor_id,
    'order',
    p_order_id::text,
    p_recipient_id,
    v_title,
    v_message,
    v_action_url,
    NULL,
    jsonb_build_object('order_id', p_order_id, 'status', p_status, 'recipient_role', p_recipient_role)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_marketplace_order_notification(
  uuid, uuid, uuid, text, text, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_marketplace_order_notification(
  uuid, uuid, uuid, text, text, text
) TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_marketplace_order_status_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store_owner_id uuid;
  v_customer_user_id uuid;
  v_event_type text;
  v_notification_status text;
  v_payment_confirmed boolean := false;
BEGIN
  SELECT store.user_id
  INTO v_store_owner_id
  FROM public.stores store
  WHERE store.id = NEW.store_id;

  SELECT customer.user_id
  INTO v_customer_user_id
  FROM public.ecom_customers customer
  WHERE customer.id = NEW.customer_id;

  IF TG_OP = 'INSERT' THEN
    v_notification_status := CASE
      WHEN NEW.payment_confirmed_at IS NOT NULL THEN NEW.status
      WHEN NEW.status IN ('paid', 'shipped', 'delivered') THEN 'pending'
      ELSE NEW.status
    END;
    v_event_type := 'ORDER_PLACED';
    PERFORM public.enqueue_marketplace_order_notification(
      NEW.id, v_customer_user_id, auth.uid(), 'customer', v_event_type, v_notification_status
    );
    IF v_store_owner_id IS DISTINCT FROM v_customer_user_id THEN
      PERFORM public.enqueue_marketplace_order_notification(
        NEW.id, v_store_owner_id, auth.uid(), 'store_owner', v_event_type, v_notification_status
      );
    END IF;
    v_payment_confirmed := NEW.payment_confirmed_at IS NOT NULL;
  ELSE
    v_notification_status := CASE
      WHEN NEW.payment_confirmed_at IS NOT NULL THEN NEW.status
      WHEN NEW.status IN ('paid', 'shipped', 'delivered') THEN 'pending'
      ELSE NEW.status
    END;
    v_payment_confirmed :=
      NEW.payment_confirmed_at IS NOT NULL AND OLD.payment_confirmed_at IS NULL;

    IF v_payment_confirmed THEN
      v_event_type := 'ORDER_PAYMENT_CONFIRMED';
    ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
      v_event_type := 'ORDER_STATUS_CHANGED';
    ELSE
      RETURN NEW;
    END IF;

    PERFORM public.enqueue_marketplace_order_notification(
      NEW.id, v_customer_user_id, auth.uid(), 'customer', v_event_type, v_notification_status
    );
    IF v_store_owner_id IS DISTINCT FROM v_customer_user_id THEN
      PERFORM public.enqueue_marketplace_order_notification(
        NEW.id, v_store_owner_id, auth.uid(), 'store_owner', v_event_type, v_notification_status
      );
    END IF;
  END IF;

  IF TG_OP = 'INSERT' AND v_payment_confirmed THEN
    PERFORM public.enqueue_marketplace_order_notification(
      NEW.id, v_customer_user_id, auth.uid(), 'customer', 'ORDER_PAYMENT_CONFIRMED', v_notification_status
    );
    IF v_store_owner_id IS DISTINCT FROM v_customer_user_id THEN
      PERFORM public.enqueue_marketplace_order_notification(
        NEW.id, v_store_owner_id, auth.uid(), 'store_owner', 'ORDER_PAYMENT_CONFIRMED', v_notification_status
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_marketplace_order_status_notifications()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_marketplace_order_status_notifications() TO service_role;

DROP TRIGGER IF EXISTS enqueue_marketplace_order_status_notifications ON public.ecom_orders;
CREATE TRIGGER enqueue_marketplace_order_status_notifications
  AFTER INSERT OR UPDATE OF status, payment_confirmed_at ON public.ecom_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_marketplace_order_status_notifications();

CREATE OR REPLACE FUNCTION public.enqueue_product_alert_event(
  p_product_id uuid,
  p_event_type text,
  p_idempotency_key text,
  p_variant_id uuid DEFAULT NULL,
  p_variant_title text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_product record;
  v_title text;
  v_message text;
  v_action_url text;
  v_deliveries jsonb;
BEGIN
  SELECT product.id, product.name, product.handle, product.status, product.store_id,
         product.owner_id, product.images
  INTO v_product
  FROM public.ecom_products product
  WHERE product.id = p_product_id;

  IF NOT FOUND OR v_product.status <> 'active' THEN
    RETURN;
  END IF;

  v_title := CASE p_event_type
    WHEN 'PRODUCT_PUBLISHED' THEN 'New arrival'
    WHEN 'PRODUCT_BACK_IN_STOCK' THEN 'Back in stock'
    WHEN 'PRODUCT_PRICE_REDUCED' THEN 'Price reduced'
    ELSE 'Marketplace update'
  END;
  v_message := CASE p_event_type
    WHEN 'PRODUCT_PUBLISHED' THEN 'A store you follow added ' || v_product.name || '.'
    WHEN 'PRODUCT_BACK_IN_STOCK' THEN v_product.name
      || CASE WHEN p_variant_title IS NULL THEN '' ELSE ' (' || p_variant_title || ')' END
      || ' is back in stock.'
    WHEN 'PRODUCT_PRICE_REDUCED' THEN 'The price of ' || v_product.name
      || CASE WHEN p_variant_title IS NULL THEN '' ELSE ' (' || p_variant_title || ')' END
      || ' has been reduced.'
    ELSE 'There is an update for ' || v_product.name || '.'
  END;
  v_action_url := '/?view=estore&product=' || COALESCE(v_product.handle, v_product.id::text);

  WITH recipients AS (
    SELECT subscription.user_id AS recipient_id, channels.channel_name AS channel
    FROM public.product_notification_subscriptions subscription
    CROSS JOIN unnest(ARRAY['in_app', 'android_push', 'web_push']::text[]) AS channels(channel_name)
    WHERE subscription.product_id = p_product_id
      AND (
        (p_event_type = 'PRODUCT_BACK_IN_STOCK' AND subscription.back_in_stock)
        OR (p_event_type = 'PRODUCT_PRICE_REDUCED' AND subscription.price_drops)
      )
    UNION
    SELECT subscription.user_id AS recipient_id, channels.channel_name AS channel
    FROM public.store_customer_subscriptions subscription
    LEFT JOIN public.store_marketing_settings settings ON settings.store_id = subscription.store_id
    CROSS JOIN LATERAL unnest(COALESCE(settings.default_channels, ARRAY['in_app']::text[])) AS channels(channel_name)
    WHERE subscription.store_id = v_product.store_id
      AND subscription.subscribed
      AND (
        (p_event_type = 'PRODUCT_PUBLISHED' AND settings.marketing_enabled AND subscription.new_arrivals)
        OR (p_event_type = 'PRODUCT_BACK_IN_STOCK' AND subscription.back_in_stock)
        OR (p_event_type = 'PRODUCT_PRICE_REDUCED' AND subscription.price_drops)
      )
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'recipient_id', recipients.recipient_id,
    'channel', recipients.channel,
    'payload', jsonb_build_object(
      'title', v_title,
      'body', v_message,
      'url', v_action_url,
      'image', v_product.images ->> 0
    )
  )), '[]'::jsonb)
  INTO v_deliveries
  FROM recipients;

  IF jsonb_array_length(v_deliveries) = 0 THEN
    RETURN;
  END IF;

  PERFORM public.enqueue_notification_event(
    p_event_type,
    p_idempotency_key,
    v_product.owner_id,
    'product',
    p_product_id::text,
    v_title,
    v_message,
    v_action_url,
    v_product.images ->> 0,
    jsonb_build_object(
      'product_id', p_product_id,
      'store_id', v_product.store_id,
      'variant_id', p_variant_id,
      'campaign_type', p_event_type
    ),
    v_deliveries
  );
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_product_alert_event(uuid, text, text, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_product_alert_event(uuid, text, text, uuid, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_product_change_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'active' THEN
      PERFORM public.enqueue_product_alert_event(
        NEW.id,
        'PRODUCT_PUBLISHED',
        'product:new-arrival:' || NEW.id::text || ':' || clock_timestamp()::text
      );
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status IS DISTINCT FROM 'active' AND NEW.status = 'active' THEN
    PERFORM public.enqueue_product_alert_event(
      NEW.id,
      'PRODUCT_PUBLISHED',
      'product:new-arrival:' || NEW.id::text || ':' || clock_timestamp()::text
    );
  END IF;

  IF NEW.status = 'active' AND NOT NEW.has_variants
     AND COALESCE(OLD.inventory_qty, 0) <= 0 AND COALESCE(NEW.inventory_qty, 0) > 0 THEN
    PERFORM public.enqueue_product_alert_event(
      NEW.id,
      'PRODUCT_BACK_IN_STOCK',
      'product:back-in-stock:' || NEW.id::text || ':' || clock_timestamp()::text
    );
  END IF;

  IF NEW.status = 'active' AND NEW.price < OLD.price THEN
    PERFORM public.enqueue_product_alert_event(
      NEW.id,
      'PRODUCT_PRICE_REDUCED',
      'product:price-drop:' || NEW.id::text || ':' || clock_timestamp()::text
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_product_change_notifications()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_product_change_notifications() TO service_role;

DROP TRIGGER IF EXISTS enqueue_product_change_notifications ON public.ecom_products;
CREATE TRIGGER enqueue_product_change_notifications
  AFTER INSERT OR UPDATE OF status, inventory_qty, price ON public.ecom_products
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_product_change_notifications();

CREATE OR REPLACE FUNCTION public.enqueue_product_variant_change_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_product_status text;
BEGIN
  SELECT product.status INTO v_product_status
  FROM public.ecom_products product
  WHERE product.id = NEW.product_id;

  IF v_product_status <> 'active' THEN
    RETURN NEW;
  END IF;

  IF COALESCE(OLD.inventory_qty, 0) <= 0 AND COALESCE(NEW.inventory_qty, 0) > 0 THEN
    PERFORM public.enqueue_product_alert_event(
      NEW.product_id,
      'PRODUCT_BACK_IN_STOCK',
      'product-variant:back-in-stock:' || NEW.id::text || ':' || clock_timestamp()::text,
      NEW.id,
      NEW.title
    );
  END IF;

  IF NEW.price < OLD.price THEN
    PERFORM public.enqueue_product_alert_event(
      NEW.product_id,
      'PRODUCT_PRICE_REDUCED',
      'product-variant:price-drop:' || NEW.id::text || ':' || clock_timestamp()::text,
      NEW.id,
      NEW.title
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_product_variant_change_notifications()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_product_variant_change_notifications() TO service_role;

DROP TRIGGER IF EXISTS enqueue_product_variant_change_notifications ON public.ecom_product_variants;
CREATE TRIGGER enqueue_product_variant_change_notifications
  AFTER UPDATE OF inventory_qty, price ON public.ecom_product_variants
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_product_variant_change_notifications();

CREATE OR REPLACE FUNCTION public.claim_due_store_campaigns(p_limit integer DEFAULT 10)
RETURNS SETOF public.store_campaigns
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.store_campaigns
  SET status = 'scheduled',
      updated_at = now()
  WHERE status = 'processing'
    AND updated_at < now() - interval '5 minutes';

  RETURN QUERY
  WITH due AS (
    SELECT campaign.id
    FROM public.store_campaigns campaign
    WHERE campaign.status = 'scheduled'
      AND campaign.scheduled_at <= now()
    ORDER BY campaign.scheduled_at, campaign.created_at
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 10), 1), 50)
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.store_campaigns campaign
  SET status = 'processing',
      updated_at = now()
  FROM due
  WHERE campaign.id = due.id
  RETURNING campaign.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_due_store_campaigns(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_store_campaigns(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.record_store_campaign_delivery(
  p_campaign_id uuid,
  p_channel text,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_status NOT IN ('sent', 'failed', 'skipped') THEN
    RAISE EXCEPTION 'Unsupported campaign delivery status.';
  END IF;

  INSERT INTO public.store_campaign_analytics AS analytics (
    campaign_id, channel, attempted, delivered, failed
  )
  VALUES (
    p_campaign_id,
    p_channel,
    1,
    CASE WHEN p_status = 'sent' THEN 1 ELSE 0 END,
    CASE WHEN p_status = 'failed' THEN 1 ELSE 0 END
  )
  ON CONFLICT (campaign_id, channel) DO UPDATE
  SET attempted = analytics.attempted + 1,
      delivered = analytics.delivered
        + CASE WHEN p_status = 'sent' THEN 1 ELSE 0 END,
      failed = analytics.failed
        + CASE WHEN p_status = 'failed' THEN 1 ELSE 0 END,
      updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.record_store_campaign_delivery(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_store_campaign_delivery(uuid, text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.record_store_campaign_click(p_event_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_campaign_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication is required.';
  END IF;

  SELECT NULLIF(event.metadata ->> 'campaign_id', '')::uuid
  INTO v_campaign_id
  FROM public.notification_events event
  JOIN public.notifications notification ON notification.event_id = event.id
  WHERE event.id = p_event_id
    AND notification.user_id = auth.uid()
  LIMIT 1;

  IF v_campaign_id IS NULL THEN
    RETURN false;
  END IF;

  INSERT INTO public.store_campaign_clicks (campaign_id, user_id)
  VALUES (v_campaign_id, auth.uid())
  ON CONFLICT (campaign_id, user_id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.store_campaign_analytics AS analytics (campaign_id, channel, clicks)
  VALUES (v_campaign_id, 'in_app', 1)
  ON CONFLICT (campaign_id, channel) DO UPDATE
  SET clicks = analytics.clicks + 1,
      updated_at = now();

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.record_store_campaign_click(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_store_campaign_click(uuid)
  TO authenticated;
