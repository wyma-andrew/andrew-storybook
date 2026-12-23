insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-references', 'studio-references', false, 4000000, array['image/jpeg']);

create policy "Studio reference owner read" on storage.objects for select to authenticated
using (bucket_id = 'studio-references' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Studio reference owner upload" on storage.objects for insert to authenticated
with check (bucket_id = 'studio-references' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Studio reference owner delete" on storage.objects for delete to authenticated
using (bucket_id = 'studio-references' and (storage.foldername(name))[1] = auth.uid()::text);
