ALTER TABLE public.interactive_service_rooms
  ADD COLUMN IF NOT EXISTS donations_enabled boolean NOT NULL DEFAULT false;
