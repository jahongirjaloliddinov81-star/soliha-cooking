-- =============================================================================
-- 0700 STORAGE — buckets and access rules.
-- Object paths always start with the business id: <business_id>/<...>/<file>
--   product-images, gallery, brand      → public read, managers write
--   custom-cake-references              → PRIVATE; written by the server after
--                                          validation, read via short-lived
--                                          signed URLs for authorised staff
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 8388608,
     array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('gallery', 'gallery', true, 8388608,
     array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('brand', 'brand', true, 4194304,
     array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
  ('custom-cake-references', 'custom-cake-references', false, 10485760,
     array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;

create or replace function private.path_business(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;
grant execute on function private.path_business(text) to authenticated, service_role;

create policy "public buckets: managers insert" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('product-images', 'gallery', 'brand')
              and (select private.is_manager(private.path_business(name))));

create policy "public buckets: managers update" on storage.objects
  for update to authenticated
  using (bucket_id in ('product-images', 'gallery', 'brand')
         and (select private.is_manager(private.path_business(name))));

create policy "public buckets: managers delete" on storage.objects
  for delete to authenticated
  using (bucket_id in ('product-images', 'gallery', 'brand')
         and (select private.is_manager(private.path_business(name))));

create policy "cake references: staff read" on storage.objects
  for select to authenticated
  using (bucket_id = 'custom-cake-references'
         and (select private.can_manage_orders(private.path_business(name))));
