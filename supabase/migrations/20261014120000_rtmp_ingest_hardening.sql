-- Associate registered RTMP keys with their authenticated creator.
alter table public.rtmp_streams
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

update public.rtmp_streams r
set user_id = s.user_id
from public.streams s
where r.stream_id = s.id and r.user_id is null;

create index if not exists rtmp_streams_user_status_idx on public.rtmp_streams(user_id, status, updated_at desc);

drop policy if exists "Users can read own rtmp_streams" on public.rtmp_streams;
drop policy if exists "RTMP owners can read own streams" on public.rtmp_streams;
create policy "RTMP owners can read own streams" on public.rtmp_streams
  for select to authenticated using (user_id = auth.uid());

grant select on public.rtmp_streams to authenticated;
revoke insert, update, delete on public.rtmp_streams from anon, authenticated;

comment on column public.rtmp_streams.user_id is 'Authenticated owner of the generated RTMP stream key.';