ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS country TEXT;

NOTIFY pgrst, 'reload schema';
