-- Product metadata is used for storefront values such as currency.

ALTER TABLE public.ecom_products
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

NOTIFY pgrst, 'reload schema';