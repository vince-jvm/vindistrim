-- VindiStream AI Seller Hunter
-- Extends the existing marketplace without duplicating merchant, store, product or order records.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.seller_prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name text NOT NULL,
  category text,
  country text NOT NULL DEFAULT 'Zambia',
  location text,
  address text,
  description text,
  website_url text,
  social_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  email text,
  phone text,
  whatsapp text,
  status text NOT NULL DEFAULT 'DISCOVERED'
    CHECK (status IN ('DISCOVERED','QUALIFIED','CONTACT_READY','CONTACTED','INTERESTED','REGISTERED','STORE_ACTIVATED','PRODUCTS_UPLOADED','FIRST_SALE','NOT_INTERESTED','OPTED_OUT')),
  opportunity_score integer NOT NULL DEFAULT 0 CHECK (opportunity_score BETWEEN 0 AND 100),
  score_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  score_overridden boolean NOT NULL DEFAULT false,
  score_override_reason text,
  referral_token text UNIQUE,
  merchant_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  store_id uuid REFERENCES public.stores(id) ON DELETE SET NULL,
  campaign_id uuid,
  assigned_to uuid REFERENCES public.users(id) ON DELETE SET NULL,
  last_contact_at timestamptz,
  next_follow_up_at timestamptz,
  duplicate_key text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.prospect_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.seller_prospects(id) ON DELETE CASCADE,
  source_type text NOT NULL,
  source_url text,
  source_name text,
  verified boolean NOT NULL DEFAULT false,
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  discovered_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.prospect_research (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.seller_prospects(id) ON DELETE CASCADE,
  verified_facts jsonb NOT NULL DEFAULT '{}'::jsonb,
  ai_recommendations jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  model text,
  prompt_version text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.seller_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  location text,
  category text,
  target_audience text,
  communication_channel text NOT NULL DEFAULT 'whatsapp',
  message_template text,
  status text NOT NULL DEFAULT 'draft',
  follow_up_days integer[] NOT NULL DEFAULT ARRAY[0,3,7,14],
  assigned_team jsonb NOT NULL DEFAULT '[]'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'seller_prospects_campaign_fk'
      AND conrelid = 'public.seller_prospects'::regclass
  ) THEN
    ALTER TABLE public.seller_prospects
      ADD CONSTRAINT seller_prospects_campaign_fk
      FOREIGN KEY (campaign_id) REFERENCES public.seller_campaigns(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.campaign_prospects (
  campaign_id uuid NOT NULL REFERENCES public.seller_campaigns(id) ON DELETE CASCADE,
  prospect_id uuid NOT NULL REFERENCES public.seller_prospects(id) ON DELETE CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign_id, prospect_id)
);

CREATE TABLE IF NOT EXISTS public.outreach_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.seller_prospects(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.seller_campaigns(id) ON DELETE SET NULL,
  channel text NOT NULL,
  subject text,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  scheduled_at timestamptz,
  provider text,
  provider_message_id text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.outreach_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.seller_prospects(id) ON DELETE CASCADE,
  channel text NOT NULL,
  lawful_basis text NOT NULL,
  consented boolean NOT NULL,
  evidence text,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.outreach_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.seller_prospects(id) ON DELETE CASCADE,
  message_id uuid REFERENCES public.outreach_messages(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  provider text,
  provider_event_id text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.seller_acquisition_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.seller_prospects(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.seller_campaigns(id) ON DELETE SET NULL,
  assigned_to uuid REFERENCES public.users(id) ON DELETE SET NULL,
  task_type text NOT NULL,
  title text NOT NULL,
  description text,
  due_at timestamptz,
  status text NOT NULL DEFAULT 'open',
  completed_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.discovery_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'queued',
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  search_params jsonb NOT NULL DEFAULT '{}'::jsonb,
  providers jsonb NOT NULL DEFAULT '[]'::jsonb,
  prospect_count integer NOT NULL DEFAULT 0,
  saved_count integer NOT NULL DEFAULT 0,
  duplicate_count integer NOT NULL DEFAULT 0,
  error text,
  idempotency_key text UNIQUE,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  function_name text NOT NULL,
  model text,
  input_tokens integer,
  output_tokens integer,
  estimated_cost_usd numeric(12,6),
  prospect_id uuid REFERENCES public.seller_prospects(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.seller_campaigns(id) ON DELETE SET NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'success',
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.seller_acquisition_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid REFERENCES public.seller_prospects(id) ON DELETE SET NULL,
  merchant_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  store_id uuid REFERENCES public.stores(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.seller_campaigns(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_seller_prospects_status ON public.seller_prospects(status);
CREATE INDEX IF NOT EXISTS idx_seller_prospects_category_location ON public.seller_prospects(category, location);
CREATE INDEX IF NOT EXISTS idx_seller_prospects_score ON public.seller_prospects(opportunity_score DESC);
CREATE INDEX IF NOT EXISTS idx_seller_prospects_assigned ON public.seller_prospects(assigned_to);
CREATE INDEX IF NOT EXISTS idx_seller_prospects_duplicate ON public.seller_prospects(duplicate_key);
CREATE INDEX IF NOT EXISTS idx_seller_prospects_referral ON public.seller_prospects(referral_token);
CREATE INDEX IF NOT EXISTS idx_prospect_sources_prospect ON public.prospect_sources(prospect_id);
CREATE INDEX IF NOT EXISTS idx_prospect_research_prospect ON public.prospect_research(prospect_id);
CREATE INDEX IF NOT EXISTS idx_campaign_prospects_prospect ON public.campaign_prospects(prospect_id);
CREATE INDEX IF NOT EXISTS idx_outreach_messages_prospect ON public.outreach_messages(prospect_id);
CREATE INDEX IF NOT EXISTS idx_outreach_events_message ON public.outreach_events(message_id);
CREATE INDEX IF NOT EXISTS idx_acquisition_tasks_assigned_due ON public.seller_acquisition_tasks(assigned_to, due_at);
CREATE INDEX IF NOT EXISTS idx_discovery_jobs_status ON public.discovery_jobs(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_created ON public.ai_usage_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_acquisition_events_type ON public.seller_acquisition_events(event_type, occurred_at DESC);

CREATE OR REPLACE FUNCTION public.is_seller_acquisition_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid()
      AND (
        is_admin::text IN ('true', 't', '1')
        OR role IN ('admin', 'super_admin', 'super', 'marketing_admin', 'marketing_representative')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.generate_seller_referral_token()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.referral_token IS NULL OR length(NEW.referral_token) < 24 THEN
    NEW.referral_token := replace(replace(replace(encode(gen_random_bytes(18), 'base64'), '+', ''), '/', ''), '=', '');
  END IF;
  NEW.duplicate_key := lower(regexp_replace(
    coalesce(NEW.business_name, '') || '|' || coalesce(NEW.location, '') || '|' || coalesce(NEW.phone, ''),
    '[^a-z0-9|]+', '', 'g'
  ));
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_seller_prospect_referral ON public.seller_prospects;
CREATE TRIGGER set_seller_prospect_referral
  BEFORE INSERT OR UPDATE ON public.seller_prospects
  FOR EACH ROW EXECUTE FUNCTION public.generate_seller_referral_token();

CREATE OR REPLACE FUNCTION public.set_seller_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_seller_campaign_updated_at ON public.seller_campaigns;
CREATE TRIGGER set_seller_campaign_updated_at
  BEFORE UPDATE ON public.seller_campaigns
  FOR EACH ROW EXECUTE FUNCTION public.set_seller_updated_at();

ALTER TABLE public.seller_prospects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prospect_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prospect_research ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_prospects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outreach_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outreach_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outreach_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_acquisition_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discovery_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_acquisition_events ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'seller_prospects','prospect_sources','prospect_research','seller_campaigns',
    'campaign_prospects','outreach_messages','outreach_consents','outreach_events',
    'seller_acquisition_tasks','discovery_jobs','ai_usage_logs','seller_acquisition_events'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Seller acquisition staff only" ON public.%I', table_name);
    EXECUTE format($policy$
      CREATE POLICY "Seller acquisition staff only" ON public.%I
      FOR ALL TO authenticated
      USING (public.is_seller_acquisition_staff())
      WITH CHECK (public.is_seller_acquisition_staff())
    $policy$, table_name);
  END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.seller_prospects,
  public.prospect_sources,
  public.prospect_research,
  public.seller_campaigns,
  public.campaign_prospects,
  public.outreach_messages,
  public.outreach_consents,
  public.outreach_events,
  public.seller_acquisition_tasks,
  public.discovery_jobs,
  public.ai_usage_logs,
  public.seller_acquisition_events
TO authenticated;
