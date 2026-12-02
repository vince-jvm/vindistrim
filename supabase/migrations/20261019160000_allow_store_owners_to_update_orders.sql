DROP POLICY IF EXISTS ecom_orders_store_owner_update ON public.ecom_orders;

CREATE POLICY ecom_orders_store_owner_update ON public.ecom_orders
  FOR UPDATE TO authenticated
  USING (
    store_id IN (
      SELECT id FROM public.stores WHERE user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.ecom_order_items oi
      JOIN public.ecom_products p ON p.id = oi.product_id
      WHERE oi.order_id = ecom_orders.id
        AND p.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE id = auth.uid()
        AND (is_admin::text IN ('true', 't', '1') OR role IN ('admin', 'super_admin', 'super'))
    )
  )
  WITH CHECK (
    store_id IN (
      SELECT id FROM public.stores WHERE user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.ecom_order_items oi
      JOIN public.ecom_products p ON p.id = oi.product_id
      WHERE oi.order_id = ecom_orders.id
        AND p.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE id = auth.uid()
        AND (is_admin::text IN ('true', 't', '1') OR role IN ('admin', 'super_admin', 'super'))
    )
  );