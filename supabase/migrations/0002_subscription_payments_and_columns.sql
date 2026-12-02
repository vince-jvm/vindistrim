-- Align app_subscriptions with fields used by the frontend upgrade flow
alter table if exists public.app_subscriptions
  add column if not exists payment_method text,
  add column if not exists payment_network text,
  add column if not exists phone_number text,
  add column if not exists payment_reference text,
  add column if not exists current_period_start timestamptz,
  add column if not exists current_period_end timestamptz;

create index if not exists idx_app_subscriptions_user_id on public.app_subscriptions(user_id);

-- Track each payment attempt so mobile-money requests can be audited and retried
create table if not exists public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  subscription_id uuid references public.app_subscriptions(id) on delete set null,
  plan text not null,
  amount numeric(12,2) not null,
  currency text not null default 'ZMW',
  payment_method text not null,
  payment_network text,
  phone_number text,
  provider_reference text,
  status text not null default 'pending',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_subscription_payments_user_id on public.subscription_payments(user_id);
create index if not exists idx_subscription_payments_status on public.subscription_payments(status);
create index if not exists idx_subscription_payments_subscription_id on public.subscription_payments(subscription_id);

drop trigger if exists trg_subscription_payments_updated_at on public.subscription_payments;
create trigger trg_subscription_payments_updated_at
before update on public.subscription_payments
for each row execute function public.set_updated_at();
