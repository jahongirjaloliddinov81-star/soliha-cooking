-- =============================================================================
-- 0500 CAFÉ OPERATIONS — tables, reservations (no double booking),
-- custom cake requests with reference images and quotations.
-- =============================================================================

create type public.reservation_status as enum (
  'pending', 'confirmed', 'rejected', 'cancelled', 'arrived', 'completed', 'no_show'
);
create type public.custom_cake_status as enum (
  'new', 'under_review', 'waiting_customer', 'quoted', 'accepted',
  'in_production', 'ready', 'delivered', 'rejected', 'cancelled'
);

-- ---------------------------------------------------------------------------
-- Café tables
-- ---------------------------------------------------------------------------
create table public.cafe_tables (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  label       text not null check (length(label) between 1 and 40),
  capacity    integer not null check (capacity between 1 and 50),
  area        text,                       -- e.g. "Zal", "Terrasa"
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (business_id, label)
);

-- ---------------------------------------------------------------------------
-- Reservations
-- ---------------------------------------------------------------------------
create table public.reservations (
  id                 uuid primary key default gen_random_uuid(),
  business_id        uuid not null references public.businesses (id) on delete cascade,
  reservation_number text not null,
  tracking_token     uuid not null default gen_random_uuid() unique,
  user_id            uuid references public.profiles (id) on delete set null,
  customer_id        uuid references public.customers (id) on delete set null,
  table_id           uuid references public.cafe_tables (id) on delete set null,
  customer_name      text not null check (length(customer_name) between 1 and 120),
  customer_phone     text not null check (customer_phone ~ '^\+[0-9]{9,15}$'),
  guests             integer not null check (guests between 1 and 200),
  starts_at          timestamptz not null,
  ends_at            timestamptz not null,
  period             tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  status             public.reservation_status not null default 'pending',
  special_requests   text check (special_requests is null or length(special_requests) <= 1000),
  locale             public.locale_code not null default 'uz',
  is_demo            boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (business_id, reservation_number),
  check (ends_at > starts_at),
  -- No double booking of a table while the reservation is live
  constraint reservations_no_overlap exclude using gist (
    table_id with =, period with &&
  ) where (table_id is not null and status in ('pending', 'confirmed', 'arrived'))
);
create index reservations_business_start_idx on public.reservations (business_id, starts_at);
create index reservations_user_idx on public.reservations (user_id);
create index reservations_customer_idx on public.reservations (customer_id);
create trigger reservations_updated_at before update on public.reservations
  for each row execute function private.set_updated_at();
create trigger reservations_audit after update or delete on public.reservations
  for each row execute function private.audit_row_change();

-- Table must belong to the same business and be large enough
create or replace function private.check_reservation_table()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_cap integer;
begin
  if new.table_id is not null then
    select capacity into v_cap from public.cafe_tables
     where id = new.table_id and business_id = new.business_id and is_active;
    if v_cap is null then
      raise exception 'Table not found for this business' using errcode = '23514';
    end if;
    if v_cap < new.guests then
      raise exception 'Table capacity (%) is less than number of guests (%)', v_cap, new.guests
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger reservations_check_table before insert or update of table_id, guests, business_id
  on public.reservations for each row execute function private.check_reservation_table();

-- ---------------------------------------------------------------------------
-- Custom cake requests
-- ---------------------------------------------------------------------------
create table public.custom_cake_requests (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references public.businesses (id) on delete cascade,
  request_number    text not null,
  tracking_token    uuid not null default gen_random_uuid() unique,
  user_id           uuid references public.profiles (id) on delete set null,
  customer_id       uuid references public.customers (id) on delete set null,
  customer_name     text not null check (length(customer_name) between 1 and 120),
  customer_phone    text not null check (customer_phone ~ '^\+[0-9]{9,15}$'),
  locale            public.locale_code not null default 'uz',
  -- Cake specification (free text where options are open-ended)
  cake_type         text,
  shape             text,
  size              text,
  weight_grams      integer check (weight_grams is null or weight_grams between 100 and 100000),
  portions          integer check (portions is null or portions between 1 and 1000),
  flavor            text,
  filling           text,
  cream_type        text,
  decoration_style  text,
  main_colors       text,
  inscription       text check (inscription is null or length(inscription) <= 200),
  event_type        text,
  required_at       timestamptz not null,
  fulfillment       public.fulfillment_type not null default 'pickup',
  delivery_zone_id  uuid references public.delivery_zones (id) on delete set null,
  address_line      text,
  address_directions text,
  instructions      text check (instructions is null or length(instructions) <= 3000),
  -- Workflow
  status            public.custom_cake_status not null default 'new',
  quoted_price      bigint check (quoted_price is null or quoted_price > 0),
  quoted_prep_minutes integer check (quoted_prep_minutes is null or quoted_prep_minutes >= 0),
  quote_note        text,
  quoted_at         timestamptz,
  quoted_by         uuid references public.profiles (id) on delete set null,
  customer_responded_at timestamptz,
  order_id          uuid unique references public.orders (id) on delete set null,
  is_demo           boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (business_id, request_number),
  check (fulfillment = 'pickup' or address_line is not null),
  check (status <> 'quoted' or quoted_price is not null)
);
create index custom_cakes_business_status_idx on public.custom_cake_requests (business_id, status, created_at desc);
create index custom_cakes_user_idx on public.custom_cake_requests (user_id);
create index custom_cakes_customer_idx on public.custom_cake_requests (customer_id);
create index custom_cakes_zone_idx on public.custom_cake_requests (delivery_zone_id);
create trigger custom_cakes_updated_at before update on public.custom_cake_requests
  for each row execute function private.set_updated_at();
create trigger custom_cakes_audit after update or delete on public.custom_cake_requests
  for each row execute function private.audit_row_change();

alter table public.orders
  add constraint orders_custom_cake_fk foreign key (custom_cake_request_id)
  references public.custom_cake_requests (id) on delete set null;
create index orders_custom_cake_idx on public.orders (custom_cake_request_id);

-- Reference images live in the PRIVATE storage bucket "custom-cake-references".
create table public.custom_cake_images (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid not null references public.custom_cake_requests (id) on delete cascade,
  storage_path text not null,
  mime_type    text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif')),
  size_bytes   integer not null check (size_bytes between 1 and 10485760),
  created_at   timestamptz not null default now()
);
create index custom_cake_images_request_idx on public.custom_cake_images (request_id);

create table public.custom_cake_status_history (
  id          bigint generated always as identity primary key,
  request_id  uuid not null references public.custom_cake_requests (id) on delete cascade,
  from_status public.custom_cake_status,
  to_status   public.custom_cake_status not null,
  changed_by  uuid references public.profiles (id) on delete set null,
  note        text,
  created_at  timestamptz not null default now()
);
create index custom_cake_history_request_idx on public.custom_cake_status_history (request_id, created_at);

create or replace function private.log_custom_cake_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.custom_cake_status_history (request_id, from_status, to_status, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status, (select auth.uid()));
  end if;
  return null;
end;
$$;
create trigger custom_cakes_status_log after insert or update of status on public.custom_cake_requests
  for each row execute function private.log_custom_cake_status();

-- Customer response to a quotation (works for guests via tracking token)
create or replace function public.respond_to_cake_quote(p_token uuid, p_accept boolean)
returns public.custom_cake_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.custom_cake_requests%rowtype;
  v_new public.custom_cake_status;
begin
  select * into v_req from public.custom_cake_requests where tracking_token = p_token for update;
  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if v_req.status <> 'quoted' then
    raise exception 'There is no open quotation for this request' using errcode = '22023';
  end if;
  v_new := case when p_accept then 'accepted'::public.custom_cake_status
                else 'cancelled'::public.custom_cake_status end;
  update public.custom_cake_requests
     set status = v_new, customer_responded_at = now()
   where id = v_req.id;
  return v_new;
end;
$$;
grant execute on function public.respond_to_cake_quote(uuid, boolean) to anon, authenticated;

-- RLS -------------------------------------------------------------------------
alter table public.cafe_tables                enable row level security;
alter table public.reservations               enable row level security;
alter table public.custom_cake_requests       enable row level security;
alter table public.custom_cake_images         enable row level security;
alter table public.custom_cake_status_history enable row level security;

create policy tables_public_read on public.cafe_tables
  for select to anon, authenticated using (is_active);
create policy tables_manager_write on public.cafe_tables
  for all to authenticated
  using ((select private.is_manager(business_id)))
  with check ((select private.is_manager(business_id)));

-- Reservations / custom cakes are created by server actions (validation,
-- rate limiting, Telegram notification), not by direct client inserts.
create policy reservations_own_read on public.reservations
  for select to authenticated using (user_id = (select auth.uid()));
create policy reservations_staff_manage on public.reservations
  for all to authenticated
  using ((select private.can_manage_orders(business_id)))
  with check ((select private.can_manage_orders(business_id)));

create policy custom_cakes_own_read on public.custom_cake_requests
  for select to authenticated using (user_id = (select auth.uid()));
create policy custom_cakes_staff_manage on public.custom_cake_requests
  for all to authenticated
  using ((select private.can_manage_orders(business_id)))
  with check ((select private.can_manage_orders(business_id)));

create or replace function private.custom_cake_business(p_request uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select business_id from public.custom_cake_requests where id = p_request;
$$;
grant execute on function private.custom_cake_business(uuid) to authenticated, service_role;

create policy custom_cake_images_staff on public.custom_cake_images
  for all to authenticated
  using ((select private.can_manage_orders(private.custom_cake_business(request_id))))
  with check ((select private.can_manage_orders(private.custom_cake_business(request_id))));
create policy custom_cake_images_own_read on public.custom_cake_images
  for select to authenticated
  using (exists (select 1 from public.custom_cake_requests r
                 where r.id = request_id and r.user_id = (select auth.uid())));

create policy custom_cake_history_read on public.custom_cake_status_history
  for select to authenticated
  using (exists (select 1 from public.custom_cake_requests r
                 where r.id = request_id
                   and (r.user_id = (select auth.uid())
                        or private.can_manage_orders(r.business_id))));
