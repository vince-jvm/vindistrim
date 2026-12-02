-- Persist the admin-selected operating mode and pause state for AI Marketing.
create table if not exists public.ai_agent_settings (
  singleton boolean primary key default true check (singleton),
  mode text not null default 'copilot' check (mode in ('copilot', 'semi_autonomous', 'autonomous')),
  status text not null default 'active' check (status in ('active', 'paused')),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.ai_agent_settings(singleton) values (true) on conflict (singleton) do nothing;
alter table public.ai_agent_settings enable row level security;
grant select, insert, update on public.ai_agent_settings to authenticated;
drop policy if exists "AI marketing admins only" on public.ai_agent_settings;
create policy "AI marketing admins only" on public.ai_agent_settings for all to authenticated
  using (exists (
    select 1 from public.users
    where id = auth.uid() and (is_admin::text in ('true', 't') or role in ('admin', 'super_admin', 'super'))
  ))
  with check (exists (
    select 1 from public.users
    where id = auth.uid() and (is_admin::text in ('true', 't') or role in ('admin', 'super_admin', 'super'))
  ));

comment on table public.ai_agent_settings is 'Admin-selected AI marketing mode and workspace pause control.';
