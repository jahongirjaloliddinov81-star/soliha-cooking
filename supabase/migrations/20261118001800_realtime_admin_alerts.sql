-- Live admin notifications: new custom-cake requests, reservations and contact
-- messages are pushed to the dashboard immediately (Realtime respects RLS, so
-- only staff allowed to read these rows receive them).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.custom_cake_requests, public.reservations, public.contact_messages;
  end if;
end;
$$;
