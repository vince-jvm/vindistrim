create table if not exists public.marketing_competitors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  website_url text not null check (website_url ~ '^https://'),
  is_active boolean not null default true,
  last_researched_at timestamptz,
  latest_research jsonb not null default '{}'::jsonb check (jsonb_typeof(latest_research) = 'object'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists marketing_competitors_website_lower_idx
  on public.marketing_competitors (lower(website_url));
create index if not exists marketing_competitors_active_updated_idx
  on public.marketing_competitors (is_active, updated_at desc);

alter table public.marketing_competitors enable row level security;
revoke all on public.marketing_competitors from public, anon, authenticated;
grant all on public.marketing_competitors to service_role;

drop policy if exists "AI marketing admins only" on public.marketing_competitors;
create policy "AI marketing admins only" on public.marketing_competitors
  for all to authenticated
  using (exists (
    select 1 from public.users
    where id = auth.uid() and (is_admin::text in ('true', 't') or role in ('admin', 'super_admin', 'super'))
  ))
  with check (exists (
    select 1 from public.users
    where id = auth.uid() and (is_admin::text in ('true', 't') or role in ('admin', 'super_admin', 'super'))
  ));

comment on table public.marketing_competitors is 'Admin-managed competitor websites and latest research from permitted public pages only.';