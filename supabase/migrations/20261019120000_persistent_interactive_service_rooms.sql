alter table public.interactive_service_rooms
  add column if not exists is_permanent boolean not null default false;

create index if not exists idx_interactive_service_rooms_permanent
  on public.interactive_service_rooms (is_permanent, created_at desc)
  where is_permanent = true;
