alter table public.marketing_studio_account_limits
  drop constraint if exists marketing_studio_account_limits_user_id_fkey;
alter table public.marketing_studio_account_limits
  add constraint marketing_studio_account_limits_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

drop function if exists public.admin_list_marketing_studio_account_limits();
create function public.admin_list_marketing_studio_account_limits()
returns table (
  user_id uuid,
  name text,
  email text,
  role text,
  subscription text,
  store_names text,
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
set search_path = public, auth
as $$
begin
  if not exists (
    select 1 from public.users admin_user
    where admin_user.id = auth.uid()
      and (lower(coalesce(admin_user.is_admin::text, '')) in ('true', 't', '1')
        or admin_user.role in ('admin', 'super_admin', 'super'))
  ) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  return query
  select
    account.id,
    coalesce(nullif(profile.name, ''), nullif(account.raw_user_meta_data->>'full_name', ''), nullif(account.raw_user_meta_data->>'name', ''), account.email, 'Unnamed user'),
    coalesce(account.email::text, profile.email::text, ''::text),
    coalesce(profile.role, 'user'),
    coalesce(profile.subscription::text, 'free'),
    stores.store_names,
    limits.daily_copy_limit,
    limits.daily_image_limit,
    limits.monthly_video_limit,
    coalesce(settings.daily_copy_limit, 0),
    coalesce(settings.daily_image_limit, 0),
    coalesce(settings.monthly_video_limit, 0),
    (select count(*)::integer from public.marketing_studio_usage usage
      where usage.user_id = account.id and usage.usage_kind = 'copy' and usage.created_at >= date_trunc('day', now())),
    (select count(*)::integer from public.marketing_studio_usage usage
      where usage.user_id = account.id and usage.usage_kind = 'image' and usage.created_at >= date_trunc('day', now())),
    (select count(*)::integer from public.marketing_studio_usage usage
      where usage.user_id = account.id and usage.usage_kind = 'video' and usage.created_at >= date_trunc('month', now()))
  from auth.users account
  left join public.users profile on profile.id = account.id
  left join public.marketing_studio_account_limits limits on limits.user_id = account.id
  left join public.marketing_studio_settings settings on settings.singleton = true
  left join lateral (
    select string_agg(distinct store.name, ', ' order by store.name) as store_names
    from public.stores store
    where store.user_id = account.id
  ) stores on true
  order by lower(coalesce(profile.name, account.email, ''));
end;
$$;

revoke all on function public.admin_list_marketing_studio_account_limits() from public, anon;
grant execute on function public.admin_list_marketing_studio_account_limits() to authenticated;

create or replace function public.admin_set_marketing_studio_account_limits(
  p_user_id uuid,
  p_daily_copy_limit integer,
  p_daily_image_limit integer,
  p_monthly_video_limit integer
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not exists (
    select 1 from public.users admin_user
    where admin_user.id = auth.uid()
      and (lower(coalesce(admin_user.is_admin::text, '')) in ('true', 't', '1')
        or admin_user.role in ('admin', 'super_admin', 'super'))
  ) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_user_id is null or not exists (select 1 from auth.users account where account.id = p_user_id) then
    raise exception 'Registered account not found' using errcode = '22023';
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

revoke all on function public.admin_set_marketing_studio_account_limits(uuid, integer, integer, integer) from public, anon;
grant execute on function public.admin_set_marketing_studio_account_limits(uuid, integer, integer, integer) to authenticated;
