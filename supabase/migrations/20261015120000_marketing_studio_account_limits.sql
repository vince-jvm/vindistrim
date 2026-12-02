create table if not exists public.marketing_studio_account_limits (
  user_id uuid primary key references public.users(id) on delete cascade,
  daily_copy_limit integer check (daily_copy_limit is null or daily_copy_limit >= 0),
  daily_image_limit integer check (daily_image_limit is null or daily_image_limit >= 0),
  monthly_video_limit integer check (monthly_video_limit is null or monthly_video_limit >= 0),
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.marketing_studio_account_limits enable row level security;
revoke all on public.marketing_studio_account_limits from public, anon, authenticated;
grant all on public.marketing_studio_account_limits to service_role;

create or replace function public.admin_list_marketing_studio_account_limits()
returns table (
  user_id uuid,
  name text,
  email text,
  role text,
  subscription text,
  daily_copy_limit integer,
  daily_image_limit integer,
  monthly_video_limit integer,
  default_daily_copy_limit integer,
  default_daily_image_limit integer,
  default_monthly_video_limit integer,
  copy_used_today integer,
  images_used_today integer,
  videos_used_month integer
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.users u
    where u.id = auth.uid()
      and (coalesce(u.is_admin, false) or u.role in ('admin', 'super_admin', 'super'))
  ) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  return query
  select
    u.id,
    coalesce(nullif(u.name, ''), 'Unnamed user'),
    coalesce(u.email, ''),
    coalesce(u.role, 'user'),
    coalesce(u.subscription::text, 'free'),
    limits.daily_copy_limit,
    limits.daily_image_limit,
    limits.monthly_video_limit,
    coalesce(settings.daily_copy_limit, 0),
    coalesce(settings.daily_image_limit, 0),
    coalesce(settings.monthly_video_limit, 0),
    (select count(*)::integer from public.marketing_studio_usage usage
      where usage.user_id = u.id and usage.usage_kind = 'copy' and usage.created_at >= date_trunc('day', now())),
    (select count(*)::integer from public.marketing_studio_usage usage
      where usage.user_id = u.id and usage.usage_kind = 'image' and usage.created_at >= date_trunc('day', now())),
    (select count(*)::integer from public.marketing_studio_usage usage
      where usage.user_id = u.id and usage.usage_kind = 'video' and usage.created_at >= date_trunc('month', now()))
  from public.users u
  left join public.marketing_studio_account_limits limits on limits.user_id = u.id
  left join public.marketing_studio_settings settings on settings.singleton = true
  order by lower(coalesce(u.name, u.email, ''));
end;
$$;

create or replace function public.admin_set_marketing_studio_account_limits(
  p_user_id uuid,
  p_daily_copy_limit integer,
  p_daily_image_limit integer,
  p_monthly_video_limit integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.users u
    where u.id = auth.uid()
      and (coalesce(u.is_admin, false) or u.role in ('admin', 'super_admin', 'super'))
  ) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_user_id is null or not exists (select 1 from public.users u where u.id = p_user_id) then
    raise exception 'Account not found' using errcode = '22023';
  end if;
  if p_daily_copy_limit < 0 or p_daily_image_limit < 0 or p_monthly_video_limit < 0 then
    raise exception 'Usage limits cannot be negative' using errcode = '22023';
  end if;

  if p_daily_copy_limit is null and p_daily_image_limit is null and p_monthly_video_limit is null then
    delete from public.marketing_studio_account_limits where user_id = p_user_id;
    return;
  end if;

  insert into public.marketing_studio_account_limits (
    user_id, daily_copy_limit, daily_image_limit, monthly_video_limit, updated_by, updated_at
  ) values (
    p_user_id, p_daily_copy_limit, p_daily_image_limit, p_monthly_video_limit, auth.uid(), now()
  )
  on conflict (user_id) do update set
    daily_copy_limit = excluded.daily_copy_limit,
    daily_image_limit = excluded.daily_image_limit,
    monthly_video_limit = excluded.monthly_video_limit,
    updated_by = excluded.updated_by,
    updated_at = excluded.updated_at;
end;
$$;

revoke all on function public.admin_list_marketing_studio_account_limits() from public, anon;
revoke all on function public.admin_set_marketing_studio_account_limits(uuid, integer, integer, integer) from public, anon;
grant execute on function public.admin_list_marketing_studio_account_limits() to authenticated;
grant execute on function public.admin_set_marketing_studio_account_limits(uuid, integer, integer, integer) to authenticated;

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
  select coalesce(
    case p_usage_kind
      when 'copy' then limits.daily_copy_limit
      when 'image' then limits.daily_image_limit
      else limits.monthly_video_limit
    end,
    case p_usage_kind
      when 'copy' then settings.daily_copy_limit
      when 'image' then settings.daily_image_limit
      else settings.monthly_video_limit
    end,
    0
  ) into v_limit
  from public.marketing_studio_settings settings
  left join public.marketing_studio_account_limits limits on limits.user_id = p_user_id
  where settings.singleton = true;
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
