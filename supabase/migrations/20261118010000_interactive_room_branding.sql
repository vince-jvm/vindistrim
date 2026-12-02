ALTER TABLE public.interactive_service_rooms
  ADD COLUMN IF NOT EXISTS brand_name text,
  ADD COLUMN IF NOT EXISTS brand_logo text,
  ADD COLUMN IF NOT EXISTS brand_color text NOT NULL DEFAULT '#4f9b9a';
