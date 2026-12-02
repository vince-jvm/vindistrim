-- Public bucket for branded ad creatives; writes are service-role only (Edge Functions).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marketing-ads', 'marketing-ads', true, 104857600, array['image/png', 'video/mp4'])
on conflict (id) do update set public = true, file_size_limit = 104857600, allowed_mime_types = array['image/png', 'video/mp4'];
