ALTER TABLE public.billing_line_items
  ALTER COLUMN id SET DEFAULT gen_random_uuid();
