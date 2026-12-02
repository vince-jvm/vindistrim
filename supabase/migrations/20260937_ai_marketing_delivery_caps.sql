-- Delivery is opt-in at the infrastructure boundary. Zero caps fail closed.
alter table public.ai_agent_settings
  add column if not exists daily_ad_spend_cap_bwp numeric not null default 10 check (daily_ad_spend_cap_bwp >= 0),
  add column if not exists monthly_ad_spend_cap_bwp numeric not null default 1000 check (monthly_ad_spend_cap_bwp >= 0),
  add column if not exists daily_email_recipient_cap integer not null default 1000 check (daily_email_recipient_cap >= 0);

update public.ai_agent_settings set daily_ad_spend_cap_bwp = 10,
  monthly_ad_spend_cap_bwp = 1000, daily_email_recipient_cap = 1000 where singleton = true
  and daily_ad_spend_cap_bwp = 0 and monthly_ad_spend_cap_bwp = 0 and daily_email_recipient_cap = 0;

alter table public.ai_agent_actions drop constraint if exists ai_agent_actions_status_check;
alter table public.ai_agent_actions add constraint ai_agent_actions_status_check
  check (status in ('pending', 'approved', 'processing', 'rejected', 'completed', 'failed'));

create table if not exists public.marketing_delivery_usage (
  id uuid primary key default gen_random_uuid(),
  action_id uuid not null unique references public.ai_agent_actions(id) on delete restrict,
  provider text not null check (provider in ('sendgrid', 'meta')),
  channel text not null check (channel in ('email', 'paid_ad')),
  reserved_spend_bwp numeric not null default 0 check (reserved_spend_bwp >= 0),
  reserved_recipients integer not null default 0 check (reserved_recipients >= 0),
  status text not null default 'reserved' check (status in ('reserved', 'sent', 'failed')),
  external_id text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check ((provider = 'sendgrid' and channel = 'email' and reserved_spend_bwp = 0) or
         (provider = 'meta' and channel = 'paid_ad' and reserved_recipients = 0))
);
create index if not exists marketing_delivery_usage_daily_idx on public.marketing_delivery_usage(created_at, channel, status);
alter table public.marketing_delivery_usage enable row level security;
revoke all on public.marketing_delivery_usage from anon, authenticated;
grant select, insert, update on public.marketing_delivery_usage to service_role;

-- Atomically reserve the full request against both caps before a provider call.
-- A failed provider call must mark the reservation failed to release the capacity.
create or replace function public.reserve_marketing_delivery(
  p_action_id uuid,
  p_provider text,
  p_channel text,
  p_spend_bwp numeric default 0,
  p_recipients integer default 0
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  cfg public.ai_agent_settings%rowtype;
  day_start timestamptz := date_trunc('day', now());
  month_start timestamptz := date_trunc('month', now());
  used_today_spend numeric;
  used_month_spend numeric;
  used_today_recipients bigint;
begin
  if p_spend_bwp < 0 or p_recipients < 0 then raise exception 'Requested delivery values must be non-negative'; end if;
  if not ((p_provider = 'meta' and p_channel = 'paid_ad' and p_recipients = 0) or
          (p_provider = 'sendgrid' and p_channel = 'email' and p_spend_bwp = 0)) then
    raise exception 'Provider and delivery channel do not match';
  end if;
  select * into cfg from public.ai_agent_settings where singleton = true for update;
  if not found then raise exception 'Marketing delivery caps are not configured'; end if;
  if p_channel = 'paid_ad' then
    if cfg.daily_ad_spend_cap_bwp <= 0 or cfg.monthly_ad_spend_cap_bwp <= 0 then raise exception 'Ad spend caps must be set above zero before launch'; end if;
    select coalesce(sum(reserved_spend_bwp), 0) into used_today_spend from public.marketing_delivery_usage
      where channel = 'paid_ad' and status in ('reserved', 'sent') and created_at >= day_start;
    select coalesce(sum(reserved_spend_bwp), 0) into used_month_spend from public.marketing_delivery_usage
      where channel = 'paid_ad' and status in ('reserved', 'sent') and created_at >= month_start;
    if p_spend_bwp <= 0 or used_today_spend + p_spend_bwp > cfg.daily_ad_spend_cap_bwp or used_month_spend + p_spend_bwp > cfg.monthly_ad_spend_cap_bwp then
      raise exception 'Requested ad spend exceeds the configured daily or monthly cap';
    end if;
  else
    if cfg.daily_email_recipient_cap <= 0 then raise exception 'Email recipient cap must be set above zero before sending'; end if;
    select coalesce(sum(reserved_recipients), 0) into used_today_recipients from public.marketing_delivery_usage
      where channel = 'email' and status in ('reserved', 'sent') and created_at >= day_start;
    if p_recipients <= 0 or used_today_recipients + p_recipients > cfg.daily_email_recipient_cap then
      raise exception 'Requested email audience exceeds the configured daily recipient cap';
    end if;
  end if;
  insert into public.marketing_delivery_usage(action_id, provider, channel, reserved_spend_bwp, reserved_recipients)
    values (p_action_id, p_provider, p_channel, p_spend_bwp, p_recipients);
  return jsonb_build_object('reserved', true, 'daily_remaining', case when p_channel = 'email' then cfg.daily_email_recipient_cap - used_today_recipients - p_recipients else cfg.daily_ad_spend_cap_bwp - used_today_spend - p_spend_bwp end);
end;
$$;
revoke all on function public.reserve_marketing_delivery(uuid, text, text, numeric, integer) from public, anon, authenticated;
grant execute on function public.reserve_marketing_delivery(uuid, text, text, numeric, integer) to service_role;

comment on table public.marketing_delivery_usage is 'Service-role delivery reservations and usage ledger; protects configured email and ad spend caps.';
comment on function public.reserve_marketing_delivery(uuid, text, text, numeric, integer) is 'Atomically reserves a delivery request against daily and monthly caps. Zero caps fail closed.';
