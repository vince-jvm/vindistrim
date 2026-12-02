-- Auto-create a public.users profile row the moment auth.users gets a new entry.
-- Runs as SECURITY DEFINER so it bypasses any RLS policies and anon-key
-- permission restrictions on the public.users table.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, name, email, role, subscription)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data->>'role', 'viewer'),
    'free'
  )
  on conflict (id) do update
    set
      email       = excluded.email,
      name        = coalesce(excluded.name, public.users.name),
      updated_at  = now();
  return new;
end;
$$;

-- Drop the trigger first so re-running the migration is idempotent
drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Ensure the function owner is postgres (superuser) so SECURITY DEFINER works
alter function public.handle_new_user() owner to postgres;

-- RLS: enable row-level security so authenticated users manage only their row,
-- but keep it permissive enough for the service role and anon reads needed elsewhere.
alter table public.users enable row level security;

-- Service role bypasses RLS automatically; we only need policies for
-- anon + authenticated roles.

-- Allow any authenticated user to read all profiles (needed for channel pages, etc.)
drop policy if exists "users_select_all" on public.users;
create policy "users_select_all"
  on public.users for select
  using (true);

-- Allow authenticated users to upsert/update only their own row
drop policy if exists "users_insert_own" on public.users;
create policy "users_insert_own"
  on public.users for insert
  with check (auth.uid() = id);

drop policy if exists "users_update_own" on public.users;
create policy "users_update_own"
  on public.users for update
  using (auth.uid() = id);

-- Allow the service role (edge functions) to do everything
drop policy if exists "users_all_service_role" on public.users;
create policy "users_all_service_role"
  on public.users for all
  using (auth.role() = 'service_role');
