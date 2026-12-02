-- RTMP Camera Streaming Support
-- Tracks active RTMP ingest connections from cameras (Veo, 4K cameras, encoders)
-- and associates stream keys with live streams.

-- Add RTMP fields to streams table
alter table public.streams
  add column if not exists rtmp_stream_key text,
  add column if not exists rtmp_ingest_url text;

create index if not exists idx_streams_rtmp_stream_key on public.streams(rtmp_stream_key);

-- Table to track real-time RTMP ingest connections
-- Populated by the ingest server webhook (connect/disconnect events)
create table if not exists public.rtmp_streams (
  id uuid primary key default gen_random_uuid(),
  stream_key text not null unique,
  stream_id uuid references public.streams(id) on delete set null,
  status text not null default 'waiting', -- 'waiting' | 'connected' | 'disconnected'
  encoder_name text,
  resolution text,
  video_codec text,
  audio_codec text,
  bitrate integer,
  frame_rate numeric(6,3),
  client_address text,
  connected_at timestamptz,
  disconnected_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_rtmp_streams_stream_key on public.rtmp_streams(stream_key);
create index if not exists idx_rtmp_streams_status on public.rtmp_streams(status);
create index if not exists idx_rtmp_streams_stream_id on public.rtmp_streams(stream_id);

drop trigger if exists trg_rtmp_streams_updated_at on public.rtmp_streams;
create trigger trg_rtmp_streams_updated_at
before update on public.rtmp_streams
for each row execute function public.set_updated_at();

-- RLS: service role can always manage rtmp_streams
alter table public.rtmp_streams enable row level security;

create policy "Service role full access to rtmp_streams"
  on public.rtmp_streams
  as permissive for all
  to service_role
  using (true)
  with check (true);

-- Authenticated users can read their own rtmp_streams (via stream_id → streams.user_id)
create policy "Users can read own rtmp_streams"
  on public.rtmp_streams
  as permissive for select
  to authenticated
  using (
    stream_id in (
      select id from public.streams where user_id = auth.uid()
    )
  );
