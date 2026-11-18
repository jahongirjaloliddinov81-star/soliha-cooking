-- =============================================================================
-- SOLIHA COOKING PLATFORM — 0100 FOUNDATION
-- Extensions, enums, private helper schema, tenancy (businesses), profiles,
-- staff roles, audit log, counters.
--
-- Conventions
--   * Every business-owned row carries business_id (multi-tenant: Soliha now,
--     Rohat or others later without schema changes).
--   * Translatable text is jsonb: {"uz": "...", "ru": "..."}; "uz" is required.
--   * Money is bigint in whole UZS (so'm). No floating point money.
--   * Timestamps are timestamptz; business time zone is stored per business.
--   * RLS is enabled on every table. Helper functions live in schema "private",
--     which is NOT exposed through the Supabase Data API.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum (
  'super_admin', 'admin', 'order_manager', 'kitchen', 'delivery'
);

create type public.locale_code as enum ('uz', 'ru');

create type public.note_entity as enum (
  'order', 'customer', 'custom_cake_request', 'reservation'
);

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------

-- Validates a translated text value: object with non-empty "uz", optional "ru".
create or replace function private.is_i18n_text(v jsonb, required boolean default true)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when v is null then not required
    else jsonb_typeof(v) = 'object'
      and (not required or coalesce(length(trim(v->>'uz')), 0) > 0)
      and (v - 'uz' - 'ru') = '{}'::jsonb
  end;
$$;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Businesses (tenants)
-- ---------------------------------------------------------------------------
create table public.businesses (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name          text not null check (length(name) between 2 and 120),
  -- Short code used in human-readable numbers, e.g. SC-00125
  number_prefix text not null unique check (number_prefix ~ '^[A-Z]{2,4}$'),
  timezone      text not null default 'Asia/Tashkent',
  currency      text not null default 'UZS' check (currency ~ '^[A-Z]{3}$'),
  default_locale public.locale_code not null default 'uz',
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger businesses_updated_at before update on public.businesses
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  full_name        text check (full_name is null or length(full_name) between 1 and 120),
  phone            text check (phone is null or phone ~ '^\+[0-9]{9,15}$'),
  email            text,
  avatar_url       text,
  preferred_locale public.locale_code not null default 'uz',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index profiles_phone_idx on public.profiles (phone);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- Create a profile automatically for every new auth user.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_locale text := coalesce(new.raw_user_meta_data->>'locale', 'uz');
begin
  insert into public.profiles (id, full_name, phone, email, preferred_locale)
  values (
    new.id,
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'phone'), ''),
    new.email,
    case when v_locale in ('uz', 'ru') then v_locale::public.locale_code else 'uz' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Staff & roles
-- One row per (business, user). A user may be staff in several businesses.
-- ---------------------------------------------------------------------------
create table public.staff_members (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        public.app_role not null,
  display_name text,
  phone       text check (phone is null or phone ~ '^\+[0-9]{9,15}$'),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (business_id, user_id)
);
create index staff_members_user_idx on public.staff_members (user_id) where is_active;
create index staff_members_business_role_idx on public.staff_members (business_id, role) where is_active;
create trigger staff_members_updated_at before update on public.staff_members
  for each row execute function private.set_updated_at();

-- Role check used by RLS policies. SECURITY DEFINER so it can read
-- staff_members without recursive RLS; it only ever checks the CALLER.
create or replace function private.has_role(p_business uuid, p_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_members s
    where s.business_id = p_business
      and s.user_id = (select auth.uid())
      and s.is_active
      and s.role = any (p_roles)
  );
$$;

create or replace function private.is_staff(p_business uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_members s
    where s.business_id = p_business
      and s.user_id = (select auth.uid())
      and s.is_active
  );
$$;

-- Shorthand role groups (keep permission matrix in ONE place).
create or replace function private.is_manager(p_business uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_role(p_business, array['super_admin','admin']::public.app_role[]);
$$;

create or replace function private.can_manage_orders(p_business uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_role(p_business, array['super_admin','admin','order_manager']::public.app_role[]);
$$;

revoke execute on all functions in schema private from public;
grant execute on function private.has_role(uuid, public.app_role[]) to anon, authenticated, service_role;
grant execute on function private.is_staff(uuid) to anon, authenticated, service_role;
grant execute on function private.is_manager(uuid) to anon, authenticated, service_role;
grant execute on function private.can_manage_orders(uuid) to anon, authenticated, service_role;
grant execute on function private.is_i18n_text(jsonb, boolean) to anon, authenticated, service_role;

-- Public RPC so the app can ask "what are my roles?" (only returns caller's own).
create or replace function public.my_staff_roles()
returns table (business_id uuid, role public.app_role)
language sql
stable
security definer
set search_path = ''
as $$
  select s.business_id, s.role
  from public.staff_members s
  where s.user_id = (select auth.uid()) and s.is_active;
$$;
revoke execute on function public.my_staff_roles() from public, anon;
grant execute on function public.my_staff_roles() to authenticated;

-- ---------------------------------------------------------------------------
-- Human-readable sequential numbers per business (SC-00125, SC-K-00007 ...)
-- ---------------------------------------------------------------------------
create table private.business_counters (
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind        text not null,
  value       bigint not null default 0,
  primary key (business_id, kind)
);

create or replace function private.next_number(p_business uuid, p_kind text, p_infix text default '')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_value  bigint;
  v_prefix text;
begin
  insert into private.business_counters (business_id, kind, value)
  values (p_business, p_kind, 1)
  on conflict (business_id, kind)
  do update set value = private.business_counters.value + 1
  returning value into v_value;

  select number_prefix into v_prefix from public.businesses where id = p_business;
  return v_prefix || '-' || p_infix || lpad(v_value::text, 5, '0');
end;
$$;

-- ---------------------------------------------------------------------------
-- Audit log (append-only; written by triggers / server code)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  business_id uuid references public.businesses (id) on delete cascade,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,          -- e.g. 'product.update'
  entity_type text not null,
  entity_id   text,
  changes     jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_business_created_idx on public.audit_logs (business_id, created_at desc);

create or replace function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid;
  v_id text;
  v_changes jsonb;
begin
  if tg_op = 'DELETE' then
    v_business := (to_jsonb(old)->>'business_id')::uuid;
    v_id := to_jsonb(old)->>'id';
    v_changes := jsonb_build_object('old', to_jsonb(old));
  elsif tg_op = 'UPDATE' then
    v_business := (to_jsonb(new)->>'business_id')::uuid;
    v_id := to_jsonb(new)->>'id';
    select jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value))
      into v_changes
      from jsonb_each(to_jsonb(new)) n
      join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value and n.key <> 'updated_at';
    if v_changes is null then return new; end if;
  else
    v_business := (to_jsonb(new)->>'business_id')::uuid;
    v_id := to_jsonb(new)->>'id';
    v_changes := jsonb_build_object('new', to_jsonb(new));
  end if;

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, changes)
  values (v_business, (select auth.uid()), lower(tg_op), tg_table_name, v_id, v_changes);
  return coalesce(new, old);
end;
$$;

create trigger staff_members_audit after insert or update or delete on public.staff_members
  for each row execute function private.audit_row_change();

-- ---------------------------------------------------------------------------
-- Internal (staff-only) notes for any entity — kept out of customer-readable rows
-- ---------------------------------------------------------------------------
create table public.internal_notes (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  entity_type public.note_entity not null,
  entity_id   uuid not null,
  author_id   uuid references public.profiles (id) on delete set null,
  body        text not null check (length(body) between 1 and 4000),
  created_at  timestamptz not null default now()
);
create index internal_notes_entity_idx on public.internal_notes (business_id, entity_type, entity_id, created_at);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.businesses     enable row level security;
alter table public.profiles       enable row level security;
alter table public.staff_members  enable row level security;
alter table public.audit_logs     enable row level security;
alter table public.internal_notes enable row level security;
alter table private.business_counters enable row level security;

create policy businesses_public_read on public.businesses
  for select to anon, authenticated using (is_active);
create policy businesses_manager_update on public.businesses
  for update to authenticated
  using ((select private.has_role(id, array['super_admin']::public.app_role[])))
  with check ((select private.has_role(id, array['super_admin']::public.app_role[])));

create policy profiles_self_read on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_self_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Staff reading customer profiles happens through the customers table, not here.

create policy staff_self_read on public.staff_members
  for select to authenticated using (user_id = (select auth.uid()));
create policy staff_manager_read on public.staff_members
  for select to authenticated using ((select private.is_manager(business_id)));
-- Only super admins grant/revoke roles (prevents an admin promoting themselves).
create policy staff_superadmin_write on public.staff_members
  for all to authenticated
  using ((select private.has_role(business_id, array['super_admin']::public.app_role[])))
  with check ((select private.has_role(business_id, array['super_admin']::public.app_role[])));

create policy audit_manager_read on public.audit_logs
  for select to authenticated using ((select private.is_manager(business_id)));

create policy notes_staff_read on public.internal_notes
  for select to authenticated using ((select private.can_manage_orders(business_id)));
create policy notes_staff_insert on public.internal_notes
  for insert to authenticated
  with check ((select private.can_manage_orders(business_id)) and author_id = (select auth.uid()));
