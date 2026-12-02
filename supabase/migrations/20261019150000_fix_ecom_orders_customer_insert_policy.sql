DROP POLICY IF EXISTS ecom_orders_customer_insert ON public.ecom_orders;

CREATE POLICY ecom_orders_customer_insert ON public.ecom_orders
  FOR INSERT TO authenticated
  WITH CHECK (
    customer_id IN (
      SELECT id
      FROM public.ecom_customers
      WHERE user_id = auth.uid()
         OR lower(email) = lower((SELECT email FROM public.users WHERE id = auth.uid()))
    )
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE id = auth.uid()
        AND (is_admin::text IN ('true', 't', '1') OR role IN ('admin', 'super_admin', 'super'))
    )
  );
