-- Vision boards with advanced features support

create extension if not exists pgcrypto;

create table if not exists public.vision_boards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null default 'general',
  layout text not null default 'freeform',
  theme text not null default 'from-amber-900/40 via-gray-950 to-orange-900/30',
  mood text not null default 'focus',

  is_private boolean not null default false,
  pin text not null default '',
  hidden_mode boolean not null default false,

  reminder_daily boolean not null default false,
  reminder_goal boolean not null default false,
  reminder_prompt boolean not null default false,
  reminder_smart boolean not null default false,

  points integer not null default 0,
  streak integer not null default 0,
  rewards jsonb not null default '[]'::jsonb,
  last_activity_date date,

  data jsonb not null default '{}'::jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vision_boards_user_id_idx on public.vision_boards(user_id);
create index if not exists vision_boards_created_at_idx on public.vision_boards(created_at desc);

alter table public.vision_boards enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'vision_boards' and policyname = 'vision_boards_select_own'
  ) then
    create policy vision_boards_select_own on public.vision_boards
      for select using (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'vision_boards' and policyname = 'vision_boards_insert_own'
  ) then
    create policy vision_boards_insert_own on public.vision_boards
      for insert with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'vision_boards' and policyname = 'vision_boards_update_own'
  ) then
    create policy vision_boards_update_own on public.vision_boards
      for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'vision_boards' and policyname = 'vision_boards_delete_own'
  ) then
    create policy vision_boards_delete_own on public.vision_boards
      for delete using (auth.uid() = user_id);
  end if;
end $$;

create or replace function public.set_vision_boards_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_vision_boards_updated_at on public.vision_boards;
create trigger trg_vision_boards_updated_at
before update on public.vision_boards
for each row
execute function public.set_vision_boards_updated_at();
