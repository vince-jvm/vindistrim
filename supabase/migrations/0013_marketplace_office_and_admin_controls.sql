-- Marketplace owner office + admin account controls support

alter table public.ecom_products
  add column if not exists owner_id uuid references public.users(id) on delete set null,
  add column if not exists store_id uuid references public.stores(id) on delete set null;

create index if not exists idx_ecom_products_owner_id on public.ecom_products(owner_id);
create index if not exists idx_ecom_products_store_id on public.ecom_products(store_id);

create table if not exists public.marketplace_withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  store_id uuid references public.stores(id) on delete set null,
  amount_usd numeric(12,2) not null check (amount_usd >= 20),
  status text not null default 'pending',
  payout_method text,
  payout_details jsonb default '{}'::jsonb,
  admin_notes text,
  reviewed_by uuid references public.users(id) on delete set null,
  reviewed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint marketplace_withdrawals_status_chk check (status in ('pending','approved','rejected','paid'))
);

create index if not exists idx_marketplace_withdrawals_user_id on public.marketplace_withdrawals(user_id);
create index if not exists idx_marketplace_withdrawals_status on public.marketplace_withdrawals(status);

-- Ensure updated_at trigger for marketplace withdrawals
DO $$
BEGIN
  EXECUTE 'drop trigger if exists trg_marketplace_withdrawals_updated_at on public.marketplace_withdrawals';
  EXECUTE 'create trigger trg_marketplace_withdrawals_updated_at before update on public.marketplace_withdrawals for each row execute function public.set_updated_at()';
EXCEPTION
  WHEN others THEN
    -- no-op; keep migration resilient if function/trigger already managed elsewhere
    NULL;
END $$;
