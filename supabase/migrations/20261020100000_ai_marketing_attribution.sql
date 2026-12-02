ALTER TABLE public.site_visitor_events
  DROP CONSTRAINT IF EXISTS site_visitor_events_event_type_check;

ALTER TABLE public.site_visitor_events
  ADD CONSTRAINT site_visitor_events_event_type_check
  CHECK (event_type IN ('session_start', 'page_view', 'user_action', 'conversion'));

ALTER TABLE public.ecom_orders
  ADD COLUMN IF NOT EXISTS marketing_attribution JSONB NOT NULL DEFAULT '{}'::jsonb
  CHECK (jsonb_typeof(marketing_attribution) = 'object');

CREATE INDEX IF NOT EXISTS idx_site_visitor_events_conversion_created
  ON public.site_visitor_events(created_at DESC)
  WHERE event_type = 'conversion';

CREATE INDEX IF NOT EXISTS idx_ecom_orders_marketing_sales
  ON public.ecom_orders(created_at DESC, status);
