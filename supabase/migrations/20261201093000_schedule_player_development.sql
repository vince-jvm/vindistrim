CREATE TABLE IF NOT EXISTS public.player_development_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player_name text NOT NULL CHECK (length(trim(player_name)) > 0),
  development_focus text NOT NULL CHECK (length(trim(development_focus)) > 0),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  duration_days integer NOT NULL CHECK (duration_days BETWEEN 1 AND 365),
  session_days smallint[] NOT NULL CHECK (
    cardinality(session_days) > 0
    AND session_days <@ ARRAY[0, 1, 2, 3, 4, 5, 6]::smallint[]
  ),
  session_time time NOT NULL,
  session_duration_minutes integer NOT NULL DEFAULT 60
    CHECK (session_duration_minutes BETWEEN 15 AND 240),
  time_zone text NOT NULL DEFAULT 'UTC',
  notes text,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on)
);

-- CREATE TABLE IF NOT EXISTS doesn't add columns to a legacy table.
ALTER TABLE public.player_development_plans
  ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS player_name text,
  ADD COLUMN IF NOT EXISTS development_focus text,
  ADD COLUMN IF NOT EXISTS starts_on date,
  ADD COLUMN IF NOT EXISTS ends_on date,
  ADD COLUMN IF NOT EXISTS duration_days integer,
  ADD COLUMN IF NOT EXISTS session_days smallint[],
  ADD COLUMN IF NOT EXISTS session_time time,
  ADD COLUMN IF NOT EXISTS session_duration_minutes integer DEFAULT 60,
  ADD COLUMN IF NOT EXISTS time_zone text DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.player_development_plans
    WHERE owner_id IS NULL
  ) THEN
    ALTER TABLE public.player_development_plans
      ALTER COLUMN owner_id SET NOT NULL;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_player_development_plans_owner_status
  ON public.player_development_plans (owner_id, status, starts_on);

ALTER TABLE public.player_development_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owners can read player development plans" ON public.player_development_plans;
CREATE POLICY "owners can read player development plans"
  ON public.player_development_plans FOR SELECT TO authenticated
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "owners can create player development plans" ON public.player_development_plans;
CREATE POLICY "owners can create player development plans"
  ON public.player_development_plans FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "owners can update player development plans" ON public.player_development_plans;
CREATE POLICY "owners can update player development plans"
  ON public.player_development_plans FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON public.player_development_plans TO authenticated;

NOTIFY pgrst, 'reload schema';
