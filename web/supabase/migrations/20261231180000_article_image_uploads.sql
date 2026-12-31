insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('article-images', 'article-images', true, 3145728, array['image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Article images are public"
  on storage.objects for select to anon, authenticated using (bucket_id = 'article-images');

create policy "Users upload their own article images"
  on storage.objects for insert to authenticated with check (
    bucket_id = 'article-images' and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users delete their own article images"
  on storage.objects for delete to authenticated using (
    bucket_id = 'article-images' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
