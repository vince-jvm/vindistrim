-- Site visitor analytics (anonymous + authenticated)
-- Tracks visits, page views, and on-site actions with geo metadata.

create table if not exists public.site_visitor_events (
  id uuid primary key default gen_random_uuid(),
  visitor_session_id text not null,
  user_id uuid null references public.users(id) on delete set null,
  event_type text not null check (event_type in ('session_start', 'page_view', 'user_action')),
  action_name text null,
  path text null,
  referrer text null,
  country text null,
  country_code text null,
  region text null,
  city text null,
  ip_address text null,
  user_agent text null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_site_visitor_events_created_at on public.site_visitor_events(created_at desc);
create index if not exists idx_site_visitor_events_session on public.site_visitor_events(visitor_session_id);
create index if not exists idx_site_visitor_events_country on public.site_visitor_events(country);
create index if not exists idx_site_visitor_events_event_type on public.site_visitor_events(event_type);
create index if not exists idx_site_visitor_events_user_id on public.site_visitor_events(user_id);

alter table public.site_visitor_events enable row level security;

-- Anyone visiting the site (anon or authenticated) can append telemetry events.
drop policy if exists "site visitor events insert" on public.site_visitor_events;
create policy "site visitor events insert"
on public.site_visitor_events
for insert
to anon, authenticated
with check (true);

-- Only authenticated admins can view analytics events.
drop policy if exists "admins can read visitor events" on public.site_visitor_events;
create policy "admins can read visitor events"
on public.site_visitor_events
for select
to authenticated
using (
  exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and (u.is_admin::text in ('true', 't', '1') or u.role = 'admin')
  )
);
