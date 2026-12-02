-- User-owned Marketing Studio projects, assets, and server-enforced usage controls.
create table if not exists public.marketing_studio_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  project_type text not null check (project_type in ('ad', 'video', 'copy')),
  status text not null default 'draft' check (status in ('draft', 'generating', 'completed', 'failed')),
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketing_studio_assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.marketing_studio_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  asset_kind text not null check (asset_kind in ('product_image', 'business_logo', 'generated_image', 'video', 'music_track')),
  storage_path text not null unique,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create table if not exists public.marketing_studio_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.marketing_studio_projects(id) on delete set null,
  usage_kind text not null check (usage_kind in ('copy', 'image', 'video')),
  status text not null default 'reserved' check (status in ('reserved', 'completed', 'failed')),
  provider text,
  provider_usage jsonb not null default '{}'::jsonb check (jsonb_typeof(provider_usage) = 'object'),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- Limits start disabled (zero) and are configured by operators; no client value is trusted.
create table if not exists public.marketing_studio_settings (
  singleton boolean primary key default true check (singleton),
  daily_copy_limit integer not null default 0 check (daily_copy_limit >= 0),
  daily_image_limit integer not null default 0 check (daily_image_limit >= 0),
  monthly_video_limit integer not null default 0 check (monthly_video_limit >= 0),
  updated_at timestamptz not null default now()
);
insert into public.marketing_studio_settings(singleton) values (true) on conflict (singleton) do nothing;

create index if not exists marketing_studio_projects_owner_updated_idx on public.marketing_studio_projects(user_id, updated_at desc);
create index if not exists marketing_studio_assets_project_idx on public.marketing_studio_assets(project_id, created_at desc);
create index if not exists marketing_studio_usage_owner_kind_date_idx on public.marketing_studio_usage(user_id, usage_kind, created_at desc);

alter table public.marketing_studio_projects enable row level security;
alter table public.marketing_studio_assets enable row level security;
alter table public.marketing_studio_usage enable row level security;
alter table public.marketing_studio_settings enable row level security;

drop policy if exists "Users manage own marketing studio projects" on public.marketing_studio_projects;
create policy "Users manage own marketing studio projects" on public.marketing_studio_projects
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Users manage own marketing studio assets" on public.marketing_studio_assets;
create policy "Users manage own marketing studio assets" on public.marketing_studio_assets
  for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (
    select 1 from public.marketing_studio_projects p where p.id = project_id and p.user_id = auth.uid()
  ));

drop policy if exists "Users view own marketing studio usage" on public.marketing_studio_usage;
create policy "Users view own marketing studio usage" on public.marketing_studio_usage
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "Authenticated users read marketing studio limits" on public.marketing_studio_settings;
create policy "Authenticated users read marketing studio limits" on public.marketing_studio_settings
  for select to authenticated using (true);

grant select, insert, update, delete on public.marketing_studio_projects, public.marketing_studio_assets to authenticated;
grant select on public.marketing_studio_usage, public.marketing_studio_settings to authenticated;
grant all on public.marketing_studio_projects, public.marketing_studio_assets, public.marketing_studio_usage, public.marketing_studio_settings to service_role;
revoke insert, update, delete on public.marketing_studio_usage, public.marketing_studio_settings from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marketing-studio', 'marketing-studio', false, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/aac', 'audio/mp4'])
on conflict (id) do update set public = false, file_size_limit = 26214400,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/aac', 'audio/mp4'];

drop policy if exists "Users upload own marketing studio assets" on storage.objects;
create policy "Users upload own marketing studio assets" on storage.objects for insert to authenticated
  with check (bucket_id = 'marketing-studio' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users read own marketing studio assets" on storage.objects;
create policy "Users read own marketing studio assets" on storage.objects for select to authenticated
  using (bucket_id = 'marketing-studio' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users update own marketing studio assets" on storage.objects;
create policy "Users update own marketing studio assets" on storage.objects for update to authenticated
  using (bucket_id = 'marketing-studio' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'marketing-studio' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users delete own marketing studio assets" on storage.objects;
create policy "Users delete own marketing studio assets" on storage.objects for delete to authenticated
  using (bucket_id = 'marketing-studio' and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.reserve_marketing_studio_usage(p_user_id uuid, p_project_id uuid, p_usage_kind text)
returns table(allowed boolean, usage_id uuid, remaining integer, message text)
language plpgsql security definer set search_path = public
as $$
declare
  v_limit integer;
  v_used integer;
  v_period timestamptz;
  v_usage_id uuid;
begin
  if p_usage_kind not in ('copy', 'image', 'video') then raise exception 'Invalid usage kind'; end if;
  if not exists (select 1 from public.marketing_studio_projects where id = p_project_id and user_id = p_user_id) then
    raise exception 'Project not found';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_user_id::text), hashtext(p_usage_kind));
  select case p_usage_kind when 'copy' then daily_copy_limit when 'image' then daily_image_limit else monthly_video_limit end
    into v_limit from public.marketing_studio_settings where singleton = true;
  v_limit := coalesce(v_limit, 0);
  v_period := case when p_usage_kind = 'video' then date_trunc('month', now()) else date_trunc('day', now()) end;
  select count(*)::integer into v_used from public.marketing_studio_usage
    where user_id = p_user_id and usage_kind = p_usage_kind and created_at >= v_period;
  if v_limit <= v_used then
    return query select false, null::uuid, greatest(v_limit - v_used, 0), 'Usage limit reached or not configured';
    return;
  end if;
  insert into public.marketing_studio_usage(user_id, project_id, usage_kind)
    values (p_user_id, p_project_id, p_usage_kind) returning id into v_usage_id;
  return query select true, v_usage_id, v_limit - v_used - 1, null::text;
end;
$$;
revoke all on function public.reserve_marketing_studio_usage(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_marketing_studio_usage(uuid, uuid, text) to service_role;