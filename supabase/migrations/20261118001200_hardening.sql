-- =============================================================================
-- 1200 HARDENING — Supabase security advisor follow-ups.
-- =============================================================================
-- Pin search_path on the error helper.
alter function private.err(text) set search_path = '';

-- Supabase's auto-RLS event-trigger helper (created by the platform, not by our
-- migrations) must not be reachable through the REST API.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end $$;
