-- Track when each user was last active on the site
alter table public.users
  add column if not exists last_seen timestamptz;

-- Index to make range queries for activity stats fast
create index if not exists idx_users_last_seen on public.users(last_seen);
