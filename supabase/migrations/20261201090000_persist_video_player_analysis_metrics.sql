ALTER TABLE public.match_analytics
  ALTER COLUMN home_team_id DROP NOT NULL,
  ALTER COLUMN away_team_id DROP NOT NULL;

ALTER TABLE public.player_metrics
  ADD COLUMN IF NOT EXISTS tactical_score real,
  ADD COLUMN IF NOT EXISTS mental_score real,
  ADD COLUMN IF NOT EXISTS technical_score real,
  ADD COLUMN IF NOT EXISTS physical_score real,
  ADD COLUMN IF NOT EXISTS dna_score real,
  ADD COLUMN IF NOT EXISTS profile_stats jsonb;

DROP POLICY IF EXISTS "stream owners can insert match analytics" ON public.match_analytics;
CREATE POLICY "stream owners can insert match analytics"
  ON public.match_analytics FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.streams s
      WHERE s.id = match_id AND s.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = match_id AND v.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "stream owners can update match analytics" ON public.match_analytics;
CREATE POLICY "stream owners can update match analytics"
  ON public.match_analytics FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.streams s
      WHERE s.id = match_id AND s.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = match_id AND v.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.streams s
      WHERE s.id = match_id AND s.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = match_id AND v.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "stream owners can read player metrics" ON public.player_metrics;
CREATE POLICY "stream owners can read player metrics"
  ON public.player_metrics FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.streams s
      WHERE s.id = match_id AND s.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = match_id AND v.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "stream owners can insert player metrics" ON public.player_metrics;
CREATE POLICY "stream owners can insert player metrics"
  ON public.player_metrics FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.streams s
      WHERE s.id = match_id AND s.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = match_id AND v.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "stream owners can update player metrics" ON public.player_metrics;
CREATE POLICY "stream owners can update player metrics"
  ON public.player_metrics FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.streams s
      WHERE s.id = match_id AND s.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = match_id AND v.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.streams s
      WHERE s.id = match_id AND s.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = match_id AND v.user_id = auth.uid()
    )
  );

GRANT SELECT, INSERT, UPDATE ON public.match_analytics, public.player_metrics TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'match_analytics'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.match_analytics;
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
