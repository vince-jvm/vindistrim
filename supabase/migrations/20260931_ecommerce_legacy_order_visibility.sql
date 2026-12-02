-- Allow store owners to see and manage orders created before store_id was populated.
-- New checkout writes store_id directly; the product ownership fallback preserves older orders.

DROP POLICY IF EXISTS ecom_orders_customer_select ON public.ecom_orders;
CREATE POLICY ecom_orders_customer_select ON public.ecom_orders
  FOR SELECT TO authenticated
  USING (
    customer_id IN (
      SELECT id FROM public.ecom_customers
      WHERE user_id = auth.uid()
        OR lower(email) = lower((SELECT email FROM public.users WHERE id = auth.uid()))
    )
    OR store_id IN (SELECT id FROM public.stores WHERE user_id = auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.ecom_order_items oi
      JOIN public.ecom_products p ON p.id = oi.product_id
      WHERE oi.order_id = ecom_orders.id
        AND p.owner_id = auth.uid()
    )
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
      SELECT 1
      FROM public.ecom_order_items oi
      JOIN public.ecom_products p ON p.id = oi.product_id
      WHERE oi.order_id = ecom_orders.id
        AND p.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND (is_admin = true OR role IN ('admin', 'super_admin', 'super'))
    )
  )
  WITH CHECK (
    store_id IN (SELECT id FROM public.stores WHERE user_id = auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.ecom_order_items oi
      JOIN public.ecom_products p ON p.id = oi.product_id
      WHERE oi.order_id = ecom_orders.id
        AND p.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND (is_admin = true OR role IN ('admin', 'super_admin', 'super'))
    )
  );
