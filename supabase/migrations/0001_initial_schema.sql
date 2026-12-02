-- Streaming Sports AI bootstrap schema for a new Supabase project
-- Generated for project: https://ngtqohakobqgyezyxxyh.supabase.co

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- users/profile table
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  email text unique,
  role text default 'user',
  subscription text default 'free',
  avatar_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- core streaming
create table if not exists public.tv_channels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  name text not null,
  slug text not null unique,
  description text,
  logo_url text,
  banner_url text,
  sport_type text default 'soccer',
  is_active boolean default true,
  viewer_count integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.streams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  channel_id uuid references public.tv_channels(id) on delete set null,
  title text not null,
  description text,
  status text default 'live',
  sport_type text default 'football',
  camera_type text default 'webcam',
  viewer_count integer default 0,
  venue text,
  start_time timestamptz default now(),
  ended_at timestamptz,
  thumbnail_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.stream_overlays (
  stream_id uuid primary key references public.streams(id) on delete cascade,
  overlay_settings jsonb not null default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.stream_viewers (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid not null references public.streams(id) on delete cascade,
  viewer_id text not null,
  created_at timestamptz default now(),
  unique(stream_id, viewer_id)
);

create table if not exists public.scheduled_streams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  title text not null,
  description text,
  sport_type text default 'football',
  venue text,
  scheduled_start timestamptz not null,
  scheduled_end timestamptz,
  reminder_count integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.channel_streams (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.tv_channels(id) on delete cascade,
  stream_id uuid not null references public.streams(id) on delete cascade,
  is_primary boolean default false,
  created_at timestamptz default now(),
  unique(channel_id, stream_id)
);

create table if not exists public.channel_subscriptions (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.tv_channels(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  notify_live boolean default true,
  notify_videos boolean default true,
  notify_schedule boolean default true,
  created_at timestamptz default now(),
  unique(channel_id, user_id)
);

create table if not exists public.channel_videos (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid references public.tv_channels(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  title text not null,
  description text,
  video_url text,
  thumbnail_url text,
  category text,
  uploaded_by text,
  view_count integer default 0,
  is_featured boolean default false,
  duration integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.channel_playlists (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.tv_channels(id) on delete cascade,
  title text not null,
  description text,
  thumbnail_url text,
  is_public boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.channel_playlist_items (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.channel_playlists(id) on delete cascade,
  video_id uuid not null references public.channel_videos(id) on delete cascade,
  position integer default 0,
  created_at timestamptz default now(),
  unique(playlist_id, video_id)
);

create table if not exists public.channel_image_posts (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.tv_channels(id) on delete cascade,
  title text,
  description text,
  image_url text not null,
  event_date timestamptz,
  event_location text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ads
create table if not exists public.advertisements (
  id uuid primary key default gen_random_uuid(),
  sponsor_name text,
  ad_title text,
  ad_text text,
  image_url text,
  cta_url text,
  cta_text text,
  background_color text,
  trigger_events text[] default array[]::text[],
  duration integer default 15,
  priority integer default 0,
  is_active boolean default true,
  impressions integer default 0,
  clicks integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.ad_listings (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid references public.tv_channels(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  advertiser_name text,
  advertiser_email text,
  ad_title text not null,
  ad_description text,
  ad_image_url text,
  ad_link text,
  display_mode text default 'overlay',
  duration_seconds integer default 15,
  schedule_type text,
  schedule_times jsonb default '{}'::jsonb,
  start_date date,
  end_date date,
  placement text,
  status text default 'active',
  is_active boolean default true,
  price_per_day numeric(12,2) default 0,
  impressions integer default 0,
  clicks integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- chats
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid references public.streams(id) on delete cascade,
  sender_id uuid references public.users(id) on delete set null,
  nickname text,
  message text not null,
  is_deleted boolean default false,
  deleted_by uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.chat_bans (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid references public.streams(id) on delete cascade,
  banned_user_id uuid,
  banned_nickname text,
  banned_by uuid,
  reason text,
  expires_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists public.interactive_service_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text unique not null,
  title text,
  description text,
  host_id uuid references public.users(id) on delete set null,
  host_name text,
  host_email text,
  service_type text,
  scheduled_time timestamptz,
  join_link text,
  max_participants integer default 100,
  is_active boolean default true,
  participant_count integer default 0,
  waiting_room_enabled boolean default false,
  is_recording boolean default false,
  slow_mode_enabled boolean default false,
  slow_mode_interval integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.service_chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_code text not null,
  sender_id uuid references public.users(id) on delete set null,
  nickname text,
  message text not null,
  is_deleted boolean default false,
  deleted_by uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.service_chat_bans (
  id uuid primary key default gen_random_uuid(),
  room_code text not null,
  user_id uuid,
  banned_by uuid,
  reason text,
  created_at timestamptz default now()
);

-- community / notification
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  title text,
  body text,
  is_read boolean default false,
  created_at timestamptz default now()
);

create table if not exists public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.users(id) on delete cascade,
  stream_live boolean default true,
  scheduled_reminder boolean default true,
  prayer_reply boolean default true,
  order_status boolean default true,
  chat_mention boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  endpoint text unique not null,
  p256dh text,
  auth text,
  user_agent text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.prayer_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  name text,
  request_text text not null,
  is_urgent boolean default false,
  status text default 'pending',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  phone text,
  "group" text,
  role text,
  bio text,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.sermon_notes (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.users(id) on delete set null,
  title text,
  scripture_references text,
  key_points text,
  outline text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.personal_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  sermon_note_id uuid references public.sermon_notes(id) on delete cascade,
  content text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(user_id, sermon_note_id)
);

create table if not exists public.highlights (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid references public.streams(id) on delete cascade,
  title text,
  description text,
  start_seconds integer,
  end_seconds integer,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.stream_events (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid references public.streams(id) on delete cascade,
  event_type text,
  minute integer,
  team text,
  player_name text,
  confidence numeric(5,2),
  payload jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

create table if not exists public.recordings (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid references public.streams(id) on delete set null,
  user_id uuid references public.users(id) on delete set null,
  title text,
  description text,
  duration integer default 0,
  size_bytes bigint default 0,
  status text default 'ready',
  local_file_url text,
  gdrive_url text,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.clips (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid references public.streams(id) on delete set null,
  user_id uuid references public.users(id) on delete set null,
  title text,
  description text,
  video_url text,
  thumbnail_url text,
  start_seconds integer,
  end_seconds integer,
  likes integer default 0,
  views integer default 0,
  is_public boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- e-commerce
create table if not exists public.ecom_collections (
  id uuid primary key default gen_random_uuid(),
  name text,
  handle text unique,
  description text,
  is_visible boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.ecom_products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  handle text unique,
  description text,
  price numeric(12,2) default 0,
  sku text,
  inventory_qty integer default 0,
  product_type text,
  tags text[] default array[]::text[],
  images jsonb default '[]'::jsonb,
  status text default 'active',
  has_variants boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.ecom_product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.ecom_products(id) on delete cascade,
  title text,
  sku text,
  price numeric(12,2) default 0,
  inventory_qty integer default 0,
  option1 text,
  option2 text,
  option3 text,
  position integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.ecom_product_collections (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.ecom_products(id) on delete cascade,
  collection_id uuid not null references public.ecom_collections(id) on delete cascade,
  position integer default 0,
  created_at timestamptz default now(),
  unique(product_id, collection_id)
);

create table if not exists public.ecom_customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  email text,
  name text,
  phone text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.ecom_orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.ecom_customers(id) on delete set null,
  status text default 'pending',
  subtotal numeric(12,2) default 0,
  tax numeric(12,2) default 0,
  shipping numeric(12,2) default 0,
  total numeric(12,2) default 0,
  shipping_address jsonb default '{}'::jsonb,
  stripe_payment_intent_id text,
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.ecom_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.ecom_orders(id) on delete cascade,
  product_id uuid references public.ecom_products(id) on delete set null,
  variant_id uuid references public.ecom_product_variants(id) on delete set null,
  product_name text,
  variant_title text,
  sku text,
  quantity integer default 1,
  unit_price numeric(12,2) default 0,
  total numeric(12,2) default 0,
  created_at timestamptz default now()
);

-- subscriptions / settings / donations
create table if not exists public.app_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  plan text default 'free',
  status text default 'active',
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(user_id)
);

create table if not exists public.store_settings (
  key text primary key,
  value jsonb,
  updated_at timestamptz default now()
);

create table if not exists public.donations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  donor_name text,
  amount numeric(12,2) not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- indexes
create index if not exists idx_streams_status on public.streams(status);
create index if not exists idx_streams_channel_id on public.streams(channel_id);
create index if not exists idx_stream_viewers_stream_id on public.stream_viewers(stream_id);
create index if not exists idx_channel_videos_channel_id on public.channel_videos(channel_id);
create index if not exists idx_channel_subscriptions_channel_id on public.channel_subscriptions(channel_id);
create index if not exists idx_ad_listings_channel_id on public.ad_listings(channel_id);
create index if not exists idx_chat_messages_stream_id on public.chat_messages(stream_id);
create index if not exists idx_ecom_orders_customer_id on public.ecom_orders(customer_id);
create index if not exists idx_stream_events_stream_id on public.stream_events(stream_id);
create index if not exists idx_recordings_stream_id on public.recordings(stream_id);
create index if not exists idx_clips_stream_id on public.clips(stream_id);

-- updated_at triggers
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users','tv_channels','streams','stream_overlays','scheduled_streams','channel_playlists',
    'channel_videos','channel_image_posts','advertisements','ad_listings','chat_messages',
    'interactive_service_rooms','service_chat_messages','notification_preferences',
    'push_subscriptions','prayer_requests','members','sermon_notes','personal_notes',
    'highlights','recordings','clips','ecom_collections','ecom_products','ecom_product_variants',
    'ecom_customers','ecom_orders','app_subscriptions','donations'
  ] LOOP
    EXECUTE format('drop trigger if exists trg_%I_updated_at on public.%I', t, t);
    EXECUTE format('create trigger trg_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  END LOOP;
END $$;

-- broad grants for bootstrap/dev migration
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to anon, authenticated, service_role;
grant all privileges on all sequences in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

-- storage bucket used by the app
insert into storage.buckets (id, name, public)
values ('channel-videos', 'channel-videos', true)
on conflict (id) do nothing;

-- storage policies
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'Public read channel videos'
  ) then
    create policy "Public read channel videos"
      on storage.objects for select
      using (bucket_id = 'channel-videos');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'Authenticated upload channel videos'
  ) then
    create policy "Authenticated upload channel videos"
      on storage.objects for insert
      to authenticated
      with check (bucket_id = 'channel-videos');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'Authenticated update channel videos'
  ) then
    create policy "Authenticated update channel videos"
      on storage.objects for update
      to authenticated
      using (bucket_id = 'channel-videos')
      with check (bucket_id = 'channel-videos');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'Authenticated delete channel videos'
  ) then
    create policy "Authenticated delete channel videos"
      on storage.objects for delete
      to authenticated
      using (bucket_id = 'channel-videos');
  end if;
end $$;