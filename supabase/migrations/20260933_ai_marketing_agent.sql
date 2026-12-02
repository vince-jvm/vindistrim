-- AI Marketing Agent: admin-only, auditable internal marketing workspace.
-- External publishing, messaging, paid ads, and spend are intentionally not modeled here.

create table if not exists public.marketing_goals (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  description text,
  target_metric text not null check (target_metric in ('reach', 'engagement', 'conversion', 'revenue', 'retention', 'custom')),
  target_value numeric,
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'archived')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid references public.marketing_goals(id) on delete set null,
  name text not null check (char_length(name) between 1 and 160),
  objective text,
  status text not null default 'draft' check (status in ('draft', 'active', 'paused', 'completed', 'archived')),
  start_at timestamptz,
  end_at timestamptz,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketing_content (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.marketing_campaigns(id) on delete set null,
  title text not null check (char_length(title) between 1 and 240),
  content_type text not null check (content_type in ('post', 'email', 'article', 'video_script', 'ad_copy', 'other')),
  body text not null,
  status text not null default 'draft' check (status in ('draft', 'review', 'approved', 'published', 'archived')),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketing_calendar (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.marketing_campaigns(id) on delete set null,
  content_id uuid references public.marketing_content(id) on delete set null,
  scheduled_for timestamptz not null,
  channel text not null default 'internal' check (channel in ('internal', 'site', 'social', 'email', 'whatsapp', 'ads')),
  status text not null default 'planned' check (status in ('planned', 'approved', 'completed', 'cancelled')),
  notes text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketing_leads (
  id uuid primary key default gen_random_uuid(),
  segment text not null default 'unassigned',
  source text,
  lifecycle_stage text not null default 'prospect' check (lifecycle_stage in ('prospect', 'engaged', 'qualified', 'customer', 'inactive')),
  consent_status text not null default 'unknown' check (consent_status in ('unknown', 'granted', 'withdrawn')),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketing_metrics (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.marketing_campaigns(id) on delete set null,
  metric_name text not null,
  metric_value numeric not null,
  measured_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create table if not exists public.ai_agent_actions (
  id uuid primary key default gen_random_uuid(),
  action_type text not null check (action_type in ('analyze', 'plan', 'create', 'execute', 'measure', 'optimize')),
  action_name text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'completed', 'failed')),
  mode text not null check (mode in ('copilot', 'semi_autonomous', 'autonomous')),
  reason text not null,
  result jsonb,
  campaign_id uuid references public.marketing_campaigns(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.ai_agent_approvals (
  id uuid primary key default gen_random_uuid(),
  action_id uuid not null references public.ai_agent_actions(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by uuid references auth.users(id) on delete set null,
  decided_by uuid references auth.users(id) on delete set null,
  decision_reason text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

-- Persist the admin-selected operating mode and the workspace pause state.
create table if not exists public.ai_agent_settings (
  singleton boolean primary key default true check (singleton),
  mode text not null default 'copilot' check (mode in ('copilot', 'semi_autonomous', 'autonomous')),
  status text not null default 'active' check (status in ('active', 'paused')),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.ai_agent_settings(singleton) values (true) on conflict (singleton) do nothing;

create index if not exists marketing_campaigns_goal_status_idx on public.marketing_campaigns(goal_id, status);
create index if not exists marketing_content_campaign_status_idx on public.marketing_content(campaign_id, status);
create index if not exists marketing_calendar_scheduled_idx on public.marketing_calendar(scheduled_for, status);
create index if not exists marketing_metrics_campaign_measured_idx on public.marketing_metrics(campaign_id, measured_at desc);
create index if not exists ai_agent_actions_created_idx on public.ai_agent_actions(created_at desc);
create index if not exists ai_agent_approvals_status_idx on public.ai_agent_approvals(status, created_at desc);

grant select, insert, update, delete on public.marketing_goals, public.marketing_campaigns, public.marketing_content,
  public.marketing_calendar, public.marketing_leads, public.marketing_metrics, public.ai_agent_actions, public.ai_agent_approvals to authenticated;
grant select, insert, update on public.ai_agent_settings to authenticated;

do $$
declare table_name text;
begin
  foreach table_name in array array['marketing_goals', 'marketing_campaigns', 'marketing_content', 'marketing_calendar', 'marketing_leads', 'marketing_metrics', 'ai_agent_actions', 'ai_agent_approvals', 'ai_agent_settings'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists "AI marketing admins only" on public.%I', table_name);
    execute format($policy$create policy "AI marketing admins only" on public.%I for all to authenticated
      using (exists (select 1 from public.users where id = auth.uid() and (is_admin::text in ('true', 't') or role in ('admin', 'super_admin', 'super'))))
      with check (exists (select 1 from public.users where id = auth.uid() and (is_admin::text in ('true', 't') or role in ('admin', 'super_admin', 'super'))))$policy$, table_name);
  end loop;
end $$;

comment on table public.ai_agent_actions is 'Immutable audit trail for controlled AI marketing actions; writes should use the secured Edge Function.';
comment on table public.ai_agent_approvals is 'Approval decisions for AI marketing actions; external execution is intentionally unavailable.';
comment on table public.ai_agent_settings is 'Admin-selected AI marketing mode and workspace pause control.';
