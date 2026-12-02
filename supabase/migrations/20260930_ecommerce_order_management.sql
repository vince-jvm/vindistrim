-- Ensure checkout, customer order history, and store order management share one contract.

ALTER TABLE public.ecom_customers
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.ecom_orders
  ADD COLUMN IF NOT EXISTS store_id UUID REFERENCES public.stores(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS store_name TEXT,
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS payment_confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_confirmed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS banking_details_snapshot JSONB;

ALTER TABLE public.ecom_order_items
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD';

CREATE INDEX IF NOT EXISTS idx_ecom_customers_user_id ON public.ecom_customers(user_id);
CREATE INDEX IF NOT EXISTS idx_ecom_orders_store_id ON public.ecom_orders(store_id);
CREATE INDEX IF NOT EXISTS idx_ecom_orders_customer_id_status ON public.ecom_orders(customer_id, status);

ALTER TABLE public.ecom_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ecom_orders_customer_select ON public.ecom_orders;
CREATE POLICY ecom_orders_customer_select ON public.ecom_orders
  FOR SELECT TO authenticated
  USING (
    customer_id IN (
      SELECT id FROM public.ecom_customers
      WHERE user_id = auth.uid() OR lower(email) = lower((SELECT email FROM public.users WHERE id = auth.uid()))
    )
    OR store_id IN (SELECT id FROM public.stores WHERE user_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND (is_admin = true OR role IN ('admin', 'super_admin', 'super'))
    )
  );

DROP POLICY IF EXISTS ecom_orders_store_owner_update ON public.ecom_orders;
CREATE POLICY ecom_orders_store_owner_update ON public.ecom_orders
  FOR UPDATE TO authenticated
  USING (
    store_id IN (SELECT id FROM public.stores WHERE user_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND (is_admin = true OR role IN ('admin', 'super_admin', 'super'))
    )
  )
  WITH CHECK (
    store_id IN (SELECT id FROM public.stores WHERE user_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND (is_admin = true OR role IN ('admin', 'super_admin', 'super'))
    )
  );

DROP POLICY IF EXISTS ecom_orders_customer_insert ON public.ecom_orders;
CREATE POLICY ecom_orders_customer_insert ON public.ecom_orders
  FOR INSERT TO authenticated
  WITH CHECK (
    customer_id IN (
      SELECT id FROM public.ecom_customers
      WHERE user_id = auth.uid() OR lower(email) = lower((SELECT email FROM public.users WHERE id = auth.uid()))
    )
    OR EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND (is_admin = true OR role IN ('admin', 'super_admin', 'super'))
    )
  );

DROP POLICY IF EXISTS ecom_orders_customer_receipt_update ON public.ecom_orders;
CREATE POLICY ecom_orders_customer_receipt_update ON public.ecom_orders
  FOR UPDATE TO authenticated
  USING (
    status = 'shipped'
    AND customer_id IN (
      SELECT id FROM public.ecom_customers
      WHERE user_id = auth.uid() OR lower(email) = lower((SELECT email FROM public.users WHERE id = auth.uid()))
    )
  )
  WITH CHECK (
    status = 'delivered'
    AND customer_id IN (
      SELECT id FROM public.ecom_customers
      WHERE user_id = auth.uid() OR lower(email) = lower((SELECT email FROM public.users WHERE id = auth.uid()))
    )
  );