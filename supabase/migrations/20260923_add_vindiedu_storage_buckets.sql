-- Create storage buckets used by Vindi-Edu
-- Run this in the Supabase SQL editor or apply it as a migration.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg','image/png','image/webp','image/gif']),
  ('documents', 'documents', true, 52428800, ARRAY['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain','application/zip','application/x-zip-compressed','image/jpeg','image/png','image/webp']),
  ('school-assets', 'school-assets', true, 10485760, ARRAY['image/jpeg','image/png','image/webp','image/gif','application/pdf']),
  ('assignment-documents', 'assignment-documents', true, 52428800, ARRAY['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain','application/zip','application/x-zip-compressed','image/jpeg','image/png','image/webp']),
  ('vindi-social', 'vindi-social', true, 10485760, ARRAY['image/jpeg','image/png','image/webp','image/gif','video/mp4','application/pdf'])
on conflict (id) do nothing;

-- Optional helper policies for public read access and authenticated uploads.
drop policy if exists "Public Read Access" on storage.objects;
drop policy if exists "Authenticated Upload" on storage.objects;
drop policy if exists "Authenticated Update" on storage.objects;
drop policy if exists "Authenticated Delete" on storage.objects;

create policy "Public Read Access"
on storage.objects
for select
using (bucket_id in ('avatars','documents','school-assets','assignment-documents','vindi-social'));

create policy "Authenticated Upload"
on storage.objects
for insert
to authenticated
with check (bucket_id in ('avatars','documents','school-assets','assignment-documents','vindi-social'));

create policy "Authenticated Update"
on storage.objects
for update
to authenticated
using (bucket_id in ('avatars','documents','school-assets','assignment-documents','vindi-social'))
with check (bucket_id in ('avatars','documents','school-assets','assignment-documents','vindi-social'));

create policy "Authenticated Delete"
on storage.objects
for delete
to authenticated
using (bucket_id in ('avatars','documents','school-assets','assignment-documents','vindi-social'));
