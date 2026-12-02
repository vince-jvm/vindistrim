create table if not exists public.music_maker_tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key uuid not null,
  title text not null check (char_length(title) between 1 and 120),
  method text not null check (method in ('description', 'lyrics', 'instrumental')),
  genre text not null check (char_length(genre) between 1 and 100),
  mood text not null check (char_length(mood) between 1 and 60),
  purpose text not null check (char_length(purpose) between 1 and 100),
  language text not null check (char_length(language) between 1 and 60),
  duration_seconds integer not null check (duration_seconds in (30, 60, 90)),
  description text not null default '' check (char_length(description) <= 4000),
  lyrics text not null default '' check (char_length(lyrics) <= 6000),
  brand_name text not null default '' check (char_length(brand_name) <= 100),
  mention_brand boolean not null default false,
  provider text not null default 'ace-step-1.5',
  provider_model text not null default 'acestep-v15-turbo',
  provider_job_id text,
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'failed')),
  storage_path text unique,
  mime_type text,
  duration_ms integer,
  file_size bigint check (file_size is null or file_size >= 0),
  error_message text,
  license_metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(license_metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create index if not exists music_maker_tracks_user_created_idx
  on public.music_maker_tracks(user_id, created_at desc);
create index if not exists music_maker_tracks_active_idx
  on public.music_maker_tracks(status, created_at)
  where status in ('queued', 'processing');

create table if not exists public.music_maker_generation_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create index if not exists music_maker_generation_usage_user_created_idx
  on public.music_maker_generation_usage(user_id, created_at desc);

alter table public.music_maker_tracks enable row level security;
alter table public.music_maker_generation_usage enable row level security;
revoke all on public.music_maker_tracks from public, anon, authenticated;
grant all on public.music_maker_tracks to service_role;
revoke all on public.music_maker_generation_usage from public, anon, authenticated;
grant all on public.music_maker_generation_usage to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('music-maker', 'music-maker', false, 52428800, array['audio/mpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = 52428800,
      allowed_mime_types = array['audio/mpeg'];

create or replace function public.reserve_music_maker_generation(
  p_user_id uuid,
  p_idempotency_key uuid,
  p_track jsonb
)
returns table(allowed boolean, track_id uuid, created boolean, message text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_track_id uuid;
  v_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select id into v_track_id
    from public.music_maker_tracks
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    return query select true, v_track_id, false, null::text;
    return;
  end if;

  if exists (
    select 1 from public.music_maker_generation_usage
    where user_id = p_user_id and idempotency_key = p_idempotency_key
  ) then
    return query select false, null::uuid, false, 'This request key has already been used.';
    return;
  end if;

  select count(*)::integer into v_count
    from public.music_maker_generation_usage
    where user_id = p_user_id
      and created_at >= (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC');
  if v_count >= 5 then
    return query select false, null::uuid, false, 'Daily music generation limit reached (5 per administrator).';
    return;
  end if;

  insert into public.music_maker_generation_usage(user_id, idempotency_key)
    values (p_user_id, p_idempotency_key);

  insert into public.music_maker_tracks (
    user_id, idempotency_key, title, method, genre, mood, purpose, language,
    duration_seconds, description, lyrics, brand_name, mention_brand
  )
  values (
    p_user_id, p_idempotency_key, p_track->>'title', p_track->>'method',
    p_track->>'genre', p_track->>'mood', p_track->>'purpose', p_track->>'language',
    (p_track->>'duration_seconds')::integer, coalesce(p_track->>'description', ''),
    coalesce(p_track->>'lyrics', ''), coalesce(p_track->>'brand_name', ''),
    coalesce((p_track->>'mention_brand')::boolean, false)
  )
  returning id into v_track_id;

  return query select true, v_track_id, true, null::text;
end;
$$;

revoke all on function public.reserve_music_maker_generation(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.reserve_music_maker_generation(uuid, uuid, jsonb)
  to service_role;
