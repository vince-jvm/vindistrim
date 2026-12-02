-- Add admin subscription management fields to users table
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS subscription_approved_at timestamptz;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS subscription_ends_at timestamptz;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS subscription_approved_by uuid references public.users(id) on delete set null;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_admin boolean default false;

-- Stores table
CREATE TABLE IF NOT EXISTS public.stores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  name text not null,
  description text,
  logo_url text,
  is_active boolean default true,
  email text,
  phone text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Orders table
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  store_id uuid references public.stores(id) on delete set null,
  total_amount numeric(10, 2),
  status text default 'pending',
  payment_method text,
  payment_status text default 'pending',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Subscription requests/approvals table
CREATE TABLE IF NOT EXISTS public.subscription_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  requested_plan text not null,
  status text default 'pending',
  payment_method text,
  payment_proof text,
  approved_by uuid references public.users(id) on delete set null,
  approved_at timestamptz,
  subscription_duration_days integer default 30,
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Payments table
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  order_id uuid references public.orders(id),
  subscription_request_id uuid references public.subscription_requests(id),
  amount numeric(10, 2) not null,
  payment_method text not null,
  payment_id text,
  status text default 'pending',
  description text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Interactive service sessions with time/participant tracking
CREATE TABLE IF NOT EXISTS public.interactive_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null,
  user_id uuid not null references public.users(id) on delete cascade,
  start_time timestamptz default now(),
  end_time timestamptz,
  duration_minutes integer,
  participant_count integer default 0,
  max_participants integer,
  created_at timestamptz default now()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_users_is_admin ON public.users(is_admin);
CREATE INDEX IF NOT EXISTS idx_subscription_requests_status ON public.subscription_requests(status);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(status);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
