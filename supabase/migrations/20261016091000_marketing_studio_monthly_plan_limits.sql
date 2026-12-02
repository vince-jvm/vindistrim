create or replace function public.reserve_marketing_studio_usage(p_user_id uuid, p_project_id uuid, p_usage_kind text)
returns table(allowed boolean, usage_id uuid, remaining integer, message text)
language plpgsql security definer set search_path = public
as $$
declare
  v_limit integer;
  v_plan_limit integer;
  v_plan text;
  v_used integer;
  v_period timestamptz := date_trunc('month', now());
  v_usage_id uuid;
begin
  if p_usage_kind not in ('copy', 'image', 'video') then raise exception 'Invalid usage kind'; end if;
  if not exists (select 1 from public.marketing_studio_projects where id = p_project_id and user_id = p_user_id) then
    raise exception 'Project not found';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_user_id::text), hashtext(p_usage_kind));

  select subscription.plan into v_plan
  from public.app_subscriptions subscription
  where subscription.user_id = p_user_id
    and subscription.status = 'active'
    and (subscription.current_period_end is null or subscription.current_period_end > now())
  order by subscription.updated_at desc
  limit 1;

  v_plan_limit := case v_plan
    when 'starter' then case p_usage_kind when 'copy' then 100 when 'image' then 30 else 20 end
    when 'pro' then case p_usage_kind when 'copy' then 1000 when 'image' then 300 else 100 end
    when 'premium' then case p_usage_kind when 'copy' then 1000 when 'image' then 500 else 300 end
    when 'enterprise' then 2147483647
    else null
  end;

  select coalesce(
    case p_usage_kind
      when 'copy' then account_limits.daily_copy_limit
      when 'image' then account_limits.daily_image_limit
      else account_limits.monthly_video_limit
    end,
    v_plan_limit,
    case p_usage_kind
      when 'copy' then settings.daily_copy_limit
      when 'image' then settings.daily_image_limit
      else settings.monthly_video_limit
    end,
    0
  ) into v_limit
  from public.marketing_studio_settings settings
  left join public.marketing_studio_account_limits account_limits on account_limits.user_id = p_user_id
  where settings.singleton = true;
  v_limit := coalesce(v_limit, 0);

  select count(*)::integer into v_used from public.marketing_studio_usage
  where user_id = p_user_id and usage_kind = p_usage_kind and created_at >= v_period;

  if v_limit <= v_used then
    return query select false, null::uuid, greatest(v_limit - v_used, 0), 'Monthly usage limit reached.';
    return;
  end if;

  insert into public.marketing_studio_usage(user_id, project_id, usage_kind)
  values (p_user_id, p_project_id, p_usage_kind) returning id into v_usage_id;
  return query select true, v_usage_id, v_limit - v_used - 1, null::text;
end;
$$;
revoke all on function public.reserve_marketing_studio_usage(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_marketing_studio_usage(uuid, uuid, text) to service_role;

create or replace function public.admin_list_marketing_studio_account_limits()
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
    coalesce(active_subscription.plan, profile.subscription::text, 'free'),
    stores.store_names,
    limits.daily_copy_limit,
    limits.daily_image_limit,
    limits.monthly_video_limit,
    case coalesce(active_subscription.plan, profile.subscription::text, 'free')
      when 'starter' then 100 when 'pro' then 1000 when 'premium' then 1000 when 'enterprise' then 2147483647
      else coalesce(settings.daily_copy_limit, 0)
    end,
    case coalesce(active_subscription.plan, profile.subscription::text, 'free')
      when 'starter' then 30 when 'pro' then 300 when 'premium' then 500 when 'enterprise' then 2147483647
      else coalesce(settings.daily_image_limit, 0)
    end,
    case coalesce(active_subscription.plan, profile.subscription::text, 'free')
      when 'starter' then 20 when 'pro' then 100 when 'premium' then 300 when 'enterprise' then 2147483647
      else coalesce(settings.monthly_video_limit, 0)
    end,
    (select count(*)::integer from public.marketing_studio_usage usage
      where usage.user_id = account.id and usage.usage_kind = 'copy' and usage.created_at >= date_trunc('month', now())),
    (select count(*)::integer from public.marketing_studio_usage usage
      where usage.user_id = account.id and usage.usage_kind = 'image' and usage.created_at >= date_trunc('month', now())),
    (select count(*)::integer from public.marketing_studio_usage usage
      where usage.user_id = account.id and usage.usage_kind = 'video' and usage.created_at >= date_trunc('month', now()))
  from auth.users account
  left join public.users profile on profile.id = account.id
  left join lateral (
    select subscription.plan
    from public.app_subscriptions subscription
    where subscription.user_id = account.id
      and subscription.status = 'active'
      and (subscription.current_period_end is null or subscription.current_period_end > now())
    order by subscription.updated_at desc
    limit 1
  ) active_subscription on true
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