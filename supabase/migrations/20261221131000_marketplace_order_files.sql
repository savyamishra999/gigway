begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('marketplace-order-files','marketplace-order-files',false,9999999,
  array['application/pdf','application/zip','image/jpeg','image/png','image/webp','text/plain']);
create policy marketplace_order_files_private on storage.objects
  as restrictive for all to anon,authenticated
  using (bucket_id <> 'marketplace-order-files') with check (bucket_id <> 'marketplace-order-files');
commit;
