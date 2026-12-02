create table if not exists public.subscription_refund_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  subscription_id uuid references public.app_subscriptions(id) on delete set null,
  plan text not null,
  reason text,
  status text not null default 'pending',
  review_notes text,
  requested_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists idx_subscription_refund_requests_user on public.subscription_refund_requests(user_id);
create index if not exists idx_subscription_refund_requests_status on public.subscription_refund_requests(status);
