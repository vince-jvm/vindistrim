-- Persistent view analytics for streams/videos/channels
alter table if exists public.streams
  add column if not exists total_views bigint not null default 0;

alter table if exists public.tv_channels
  add column if not exists total_views bigint not null default 0;

create table if not exists public.view_events (
  id uuid primary key default gen_random_uuid(),
  resource_type text not null check (resource_type in ('stream', 'video')),
  stream_id uuid references public.streams(id) on delete cascade,
  video_id uuid references public.channel_videos(id) on delete cascade,
  channel_id uuid references public.tv_channels(id) on delete set null,
  viewer_session_id text not null,
  source text,
  embedded boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_view_events_created_at on public.view_events(created_at);
create index if not exists idx_view_events_channel_id on public.view_events(channel_id);
create index if not exists idx_view_events_stream_id on public.view_events(stream_id);
create index if not exists idx_view_events_video_id on public.view_events(video_id);

create or replace function public.increment_stream_view(
  p_stream_id uuid,
  p_viewer_session_id text,
  p_source text default null,
  p_embedded boolean default false
)
returns void
language plpgsql
security definer
as $$
declare
  v_channel_id uuid;
begin
  select channel_id into v_channel_id from public.streams where id = p_stream_id;

  insert into public.view_events(resource_type, stream_id, channel_id, viewer_session_id, source, embedded)
  values ('stream', p_stream_id, v_channel_id, p_viewer_session_id, p_source, p_embedded);

  update public.streams
  set total_views = coalesce(total_views, 0) + 1
  where id = p_stream_id;

  if v_channel_id is not null then
    update public.tv_channels
    set total_views = coalesce(total_views, 0) + 1
    where id = v_channel_id;
  end if;
end;
$$;

create or replace function public.increment_video_view(
  p_video_id uuid,
  p_viewer_session_id text,
  p_source text default null,
  p_embedded boolean default false
)
returns void
language plpgsql
security definer
as $$
declare
  v_channel_id uuid;
begin
  select channel_id into v_channel_id from public.channel_videos where id = p_video_id;

  insert into public.view_events(resource_type, video_id, channel_id, viewer_session_id, source, embedded)
  values ('video', p_video_id, v_channel_id, p_viewer_session_id, p_source, p_embedded);

  update public.channel_videos
  set view_count = coalesce(view_count, 0) + 1
  where id = p_video_id;

  if v_channel_id is not null then
    update public.tv_channels
    set total_views = coalesce(total_views, 0) + 1
    where id = v_channel_id;
  end if;
end;
$$;

grant execute on function public.increment_stream_view(uuid, text, text, boolean) to anon, authenticated;
grant execute on function public.increment_video_view(uuid, text, text, boolean) to anon, authenticated;
