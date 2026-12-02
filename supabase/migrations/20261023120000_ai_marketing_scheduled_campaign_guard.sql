CREATE TABLE IF NOT EXISTS public.ai_marketing_scheduled_campaign_runs (
  run_date date PRIMARY KEY,
  claimed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_marketing_scheduled_campaign_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_marketing_scheduled_campaign_runs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_marketing_scheduled_campaign_runs TO service_role;

INSERT INTO public.ai_marketing_scheduled_campaign_runs (run_date)
SELECT (now() AT TIME ZONE 'UTC')::date
WHERE EXISTS (
  SELECT 1
  FROM public.ai_agent_actions
  WHERE action_name = 'scheduled_create'
    AND mode = 'autonomous'
    AND created_at >= (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')
)
ON CONFLICT (run_date) DO NOTHING;

CREATE OR REPLACE FUNCTION public.claim_ai_marketing_scheduled_campaign_run()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.ai_marketing_scheduled_campaign_runs (run_date)
  VALUES ((now() AT TIME ZONE 'UTC')::date)
  ON CONFLICT (run_date) DO NOTHING;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_ai_marketing_scheduled_campaign_run() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_ai_marketing_scheduled_campaign_run() TO service_role;

COMMENT ON TABLE public.ai_marketing_scheduled_campaign_runs IS
  'Atomic UTC-day guard that prevents overlapping or repeated autonomous marketing campaign generation and delivery.';
