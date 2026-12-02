ALTER TABLE public.donations
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'ZMW',
  ADD COLUMN IF NOT EXISTS method text NOT NULL DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS reference text,
  ADD COLUMN IF NOT EXISTS message text,
  ADD COLUMN IF NOT EXISTS donor_email text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS received_at timestamptz,
  ADD COLUMN IF NOT EXISTS received_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

UPDATE public.donations
SET status = 'pending'
WHERE status IS NULL;

ALTER TABLE public.donations
  ALTER COLUMN status SET DEFAULT 'pending',
  ALTER COLUMN status SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'donations_status_check'
      AND conrelid = 'public.donations'::regclass
  ) THEN
    ALTER TABLE public.donations
      ADD CONSTRAINT donations_status_check CHECK (status IN ('pending', 'received'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_donations_status_created_at
  ON public.donations (status, created_at DESC);

ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS donations_admin_select ON public.donations;
CREATE POLICY donations_admin_select
  ON public.donations
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.id = auth.uid()
        AND (
          u.is_admin::text IN ('true', 't', '1')
          OR u.role IN ('admin', 'super_admin', 'super')
        )
    )
  );

DROP POLICY IF EXISTS donations_owner_select ON public.donations;
CREATE POLICY donations_owner_select
  ON public.donations
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS donations_submit_pending ON public.donations;
CREATE POLICY donations_submit_pending
  ON public.donations
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    (user_id IS NULL OR user_id = auth.uid())
    AND status = 'pending'
    AND received_at IS NULL
    AND received_by IS NULL
  );

DROP POLICY IF EXISTS donations_admin_update ON public.donations;
CREATE POLICY donations_admin_update
  ON public.donations
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.id = auth.uid()
        AND (
          u.is_admin::text IN ('true', 't', '1')
          OR u.role IN ('admin', 'super_admin', 'super')
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.id = auth.uid()
        AND (
          u.is_admin::text IN ('true', 't', '1')
          OR u.role IN ('admin', 'super_admin', 'super')
        )
    )
    AND (
      (status = 'pending' AND received_at IS NULL AND received_by IS NULL)
      OR (status = 'received' AND received_at IS NOT NULL AND received_by = auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.get_public_donation_summary()
RETURNS TABLE (monthly_total numeric, donor_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    COALESCE(SUM(d.amount), 0::numeric),
    COUNT(DISTINCT NULLIF(BTRIM(d.donor_name), ''))
  FROM public.donations d
  WHERE d.status = 'received'
    AND d.created_at >= date_trunc('month', now());
$$;

REVOKE ALL ON FUNCTION public.get_public_donation_summary() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_donation_summary() TO anon, authenticated;
