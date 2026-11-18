-- =============================================================================
-- 0400 COMMERCE — customers, addresses, carts, delivery zones, discounts,
-- orders, items, status history, payments, delivery assignments, kitchen tickets.
--
-- Order lifecycle (enforced in public.set_order_status, never by direct UPDATE):
--   received → pending_confirmation → confirmed → preparing → ready
--     → (delivery) handed_to_courier → on_the_way → delivered
--     → (pickup)   picked_up
--   any non-final → cancelled (managers only)
-- =============================================================================

create type public.order_status as enum (
  'received', 'pending_confirmation', 'confirmed', 'preparing', 'ready',
  'handed_to_courier', 'on_the_way', 'delivered', 'picked_up', 'cancelled'
);
create type public.fulfillment_type as enum ('delivery', 'pickup');
create type public.payment_method   as enum ('cash', 'card_on_delivery', 'online');
create type public.payment_status   as enum ('unpaid', 'pending', 'paid', 'failed', 'refunded');
create type public.discount_type    as enum ('percent', 'fixed');
create type public.customer_status  as enum ('active', 'blocked');
create type public.delivery_status  as enum ('assigned', 'picked_up', 'on_the_way', 'delivered', 'failed');
create type public.order_source     as enum ('web', 'admin', 'custom_cake', 'phone', 'telegram');

-- ---------------------------------------------------------------------------
-- Customers (per business). A guest becomes a customer by phone number; a
-- registered user is linked through user_id.
-- ---------------------------------------------------------------------------
create table public.customers (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses (id) on delete cascade,
  user_id       uuid references public.profiles (id) on delete set null,
  full_name     text not null check (length(full_name) between 1 and 120),
  phone         text not null check (phone ~ '^\+[0-9]{9,15}$'),
  email         text,
  status        public.customer_status not null default 'active',
  orders_count  integer not null default 0,
  total_spent   bigint not null default 0,
  last_order_at timestamptz,
  is_demo       boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (business_id, phone),
  unique (business_id, user_id)
);
create index customers_user_idx on public.customers (user_id);
create index customers_name_trgm on public.customers using gin (full_name extensions.gin_trgm_ops);
create trigger customers_updated_at before update on public.customers
  for each row execute function private.set_updated_at();

-- Saved delivery addresses (registered users)
create table public.addresses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  label       text check (label is null or length(label) <= 40),
  address_line text not null check (length(address_line) between 3 and 300),
  district    text,
  latitude    numeric(9, 6),
  longitude   numeric(9, 6),
  directions  text check (directions is null or length(directions) <= 500),
  is_default  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index addresses_user_idx on public.addresses (user_id);
create unique index addresses_one_default on public.addresses (user_id) where is_default;
create trigger addresses_updated_at before update on public.addresses
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Delivery zones (delivery is only offered inside configured zones)
-- ---------------------------------------------------------------------------
create table public.delivery_zones (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  name             jsonb not null check (private.is_i18n_text(name, true)),
  description      jsonb check (private.is_i18n_text(description, false)),
  fee              bigint not null check (fee >= 0),
  min_order_amount bigint check (min_order_amount is null or min_order_amount >= 0),
  free_delivery_threshold bigint check (free_delivery_threshold is null or free_delivery_threshold >= 0),
  eta_minutes      integer not null default 60 check (eta_minutes between 5 and 1440),
  sort_order       integer not null default 0,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index delivery_zones_business_idx on public.delivery_zones (business_id, sort_order) where is_active;
create trigger delivery_zones_updated_at before update on public.delivery_zones
  for each row execute function private.set_updated_at();
create trigger delivery_zones_audit after insert or update or delete on public.delivery_zones
  for each row execute function private.audit_row_change();

-- ---------------------------------------------------------------------------
-- Discount codes
-- ---------------------------------------------------------------------------
create table public.discount_codes (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  code             text not null check (code ~ '^[A-Z0-9_-]{3,32}$'),
  description      jsonb check (private.is_i18n_text(description, false)),
  type             public.discount_type not null,
  value            bigint not null check (value > 0),
  max_discount_amount bigint check (max_discount_amount is null or max_discount_amount > 0),
  min_order_amount bigint not null default 0 check (min_order_amount >= 0),
  max_uses         integer check (max_uses is null or max_uses > 0),
  max_uses_per_customer integer check (max_uses_per_customer is null or max_uses_per_customer > 0),
  uses_count       integer not null default 0,
  starts_at        timestamptz,
  ends_at          timestamptz,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (business_id, code),
  check (type <> 'percent' or value <= 100),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create trigger discount_codes_updated_at before update on public.discount_codes
  for each row execute function private.set_updated_at();
create trigger discount_codes_audit after insert or update or delete on public.discount_codes
  for each row execute function private.audit_row_change();

-- ---------------------------------------------------------------------------
-- Carts (registered users; anonymous carts live in the browser and are
-- merged on login). Prices are ALWAYS recomputed on the server at checkout.
-- ---------------------------------------------------------------------------
create table public.carts (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  updated_at  timestamptz not null default now(),
  unique (business_id, user_id)
);

create table public.cart_items (
  id          uuid primary key default gen_random_uuid(),
  cart_id     uuid not null references public.carts (id) on delete cascade,
  product_id  uuid not null references public.products (id) on delete cascade,
  variant_id  uuid references public.product_variants (id) on delete cascade,
  quantity    integer not null check (quantity between 1 and 99),
  created_at  timestamptz not null default now(),
  unique nulls not distinct (cart_id, product_id, variant_id)
);
create index cart_items_product_idx on public.cart_items (product_id);
create index cart_items_variant_idx on public.cart_items (variant_id);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create table public.orders (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses (id) on delete restrict,
  order_number    text not null,
  -- Unguessable token for guest order tracking links (/track/<token>)
  tracking_token  uuid not null default gen_random_uuid() unique,
  customer_id     uuid not null references public.customers (id) on delete restrict,
  user_id         uuid references public.profiles (id) on delete set null,
  source          public.order_source not null default 'web',
  locale          public.locale_code not null default 'uz',
  -- Contact snapshot
  customer_name   text not null check (length(customer_name) between 1 and 120),
  customer_phone  text not null check (customer_phone ~ '^\+[0-9]{9,15}$'),
  customer_email  text,
  -- Fulfillment
  fulfillment     public.fulfillment_type not null,
  delivery_zone_id uuid references public.delivery_zones (id) on delete set null,
  address_line    text,
  district        text,
  latitude        numeric(9, 6),
  longitude       numeric(9, 6),
  address_directions text,
  scheduled_for   timestamptz,          -- requested delivery / pickup time (null = ASAP)
  estimated_ready_at timestamptz,
  -- Money (whole UZS)
  subtotal        bigint not null check (subtotal >= 0),
  discount_amount bigint not null default 0 check (discount_amount >= 0),
  delivery_fee    bigint not null default 0 check (delivery_fee >= 0),
  tax_amount      bigint not null default 0 check (tax_amount >= 0),
  total           bigint not null check (total >= 0),
  discount_code_id uuid references public.discount_codes (id) on delete set null,
  payment_method  public.payment_method not null,
  payment_status  public.payment_status not null default 'unpaid',
  -- Status
  status          public.order_status not null default 'received',
  customer_note   text check (customer_note is null or length(customer_note) <= 1000),
  cancel_reason   text,
  custom_cake_request_id uuid,          -- FK added in 0500
  confirmed_at    timestamptz,
  preparing_at    timestamptz,
  ready_at        timestamptz,
  completed_at    timestamptz,
  cancelled_at    timestamptz,
  is_demo         boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (business_id, order_number),
  check (fulfillment = 'pickup' or (address_line is not null and length(address_line) >= 3)),
  check (total = subtotal - discount_amount + delivery_fee + tax_amount),
  check (discount_amount <= subtotal)
);
create index orders_business_created_idx on public.orders (business_id, created_at desc);
create index orders_business_status_idx on public.orders (business_id, status, created_at desc);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_zone_idx on public.orders (delivery_zone_id);
create index orders_discount_idx on public.orders (discount_code_id);
create index orders_scheduled_idx on public.orders (business_id, scheduled_for)
  where status not in ('delivered', 'picked_up', 'cancelled');
create trigger orders_updated_at before update on public.orders
  for each row execute function private.set_updated_at();

create table public.order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders (id) on delete cascade,
  product_id    uuid references public.products (id) on delete set null,
  variant_id    uuid references public.product_variants (id) on delete set null,
  -- Snapshots so history survives product edits
  product_name  jsonb not null check (private.is_i18n_text(product_name, true)),
  variant_name  jsonb check (private.is_i18n_text(variant_name, false)),
  weight_grams  integer,
  unit_price    bigint not null check (unit_price >= 0),
  quantity      integer not null check (quantity between 1 and 99),
  line_total    bigint not null check (line_total >= 0),
  note          text check (note is null or length(note) <= 500),
  created_at    timestamptz not null default now(),
  check (line_total = unit_price * quantity)
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);
create index order_items_variant_idx on public.order_items (variant_id);

create table public.order_status_history (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete cascade,
  from_status public.order_status,
  to_status   public.order_status not null,
  changed_by  uuid references public.profiles (id) on delete set null,
  channel     text not null default 'web' check (channel in ('web', 'admin', 'kitchen', 'delivery', 'telegram', 'system')),
  note        text,
  created_at  timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history (order_id, created_at);

create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete cascade,
  method       public.payment_method not null,
  amount       bigint not null check (amount >= 0),
  status       public.payment_status not null default 'pending',
  provider     text,              -- e.g. 'payme', 'click' when integrated
  provider_ref text,
  recorded_by  uuid references public.profiles (id) on delete set null,
  paid_at      timestamptz,
  created_at   timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index payments_order_idx on public.payments (order_id);

create table public.delivery_assignments (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null unique references public.orders (id) on delete cascade,
  courier_id   uuid not null references public.profiles (id) on delete restrict,
  status       public.delivery_status not null default 'assigned',
  assigned_by  uuid references public.profiles (id) on delete set null,
  assigned_at  timestamptz not null default now(),
  picked_up_at timestamptz,
  delivered_at timestamptz,
  note         text
);
create index delivery_assignments_courier_idx on public.delivery_assignments (courier_id, status);

-- ---------------------------------------------------------------------------
-- Kitchen tickets: a privacy-safe projection of orders for kitchen staff
-- (no phone, no address, no money). Kept in sync by triggers; Realtime-friendly.
-- ---------------------------------------------------------------------------
create table public.kitchen_tickets (
  order_id        uuid primary key references public.orders (id) on delete cascade,
  business_id     uuid not null references public.businesses (id) on delete cascade,
  order_number    text not null,
  customer_name   text not null,          -- first name only
  fulfillment     public.fulfillment_type not null,
  status          public.order_status not null,
  items           jsonb not null default '[]'::jsonb,
  customer_note   text,
  is_custom_cake  boolean not null default false,
  due_at          timestamptz,
  order_created_at timestamptz not null,
  updated_at      timestamptz not null default now()
);
create index kitchen_tickets_business_due_idx on public.kitchen_tickets (business_id, status, due_at);

create or replace function private.sync_kitchen_ticket(p_order uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.kitchen_tickets as k (
    order_id, business_id, order_number, customer_name, fulfillment, status,
    items, customer_note, is_custom_cake, due_at, order_created_at, updated_at)
  select o.id, o.business_id, o.order_number,
         split_part(o.customer_name, ' ', 1),
         o.fulfillment, o.status,
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'name', i.product_name, 'variant', i.variant_name,
                    'weight_grams', i.weight_grams, 'quantity', i.quantity, 'note', i.note)
                  order by i.created_at)
           from public.order_items i where i.order_id = o.id), '[]'::jsonb),
         o.customer_note,
         o.custom_cake_request_id is not null,
         coalesce(o.scheduled_for, o.estimated_ready_at),
         o.created_at, now()
    from public.orders o
   where o.id = p_order
  on conflict (order_id) do update set
    status = excluded.status, items = excluded.items, customer_note = excluded.customer_note,
    due_at = excluded.due_at, is_custom_cake = excluded.is_custom_cake,
    customer_name = excluded.customer_name, updated_at = now();
end;
$$;

create or replace function private.orders_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sync_kitchen_ticket(new.id);
  return null;
end;
$$;
create trigger orders_kitchen_sync after insert or update on public.orders
  for each row execute function private.orders_after_write();

create or replace function private.order_items_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sync_kitchen_ticket(coalesce(new.order_id, old.order_id));
  return null;
end;
$$;
create trigger order_items_kitchen_sync after insert or update or delete on public.order_items
  for each row execute function private.order_items_after_write();

-- ---------------------------------------------------------------------------
-- Status changes: only through set_order_status (guard trigger blocks direct
-- UPDATEs of the status column, so history and permissions can't be bypassed).
-- ---------------------------------------------------------------------------
create or replace function private.guard_order_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     and coalesce(current_setting('app.order_status_rpc', true), '') <> 'on' then
    raise exception 'Order status must be changed with set_order_status()' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger orders_guard_status before update of status on public.orders
  for each row execute function private.guard_order_status();

create or replace function public.set_order_status(
  p_order_id uuid,
  p_status   public.order_status,
  p_note     text default null,
  p_channel  text default 'admin'
)
returns public.order_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order    public.orders%rowtype;
  v_uid      uuid := (select auth.uid());
  v_manager  boolean;
  v_kitchen  boolean;
  v_courier  boolean;
  v_allowed  boolean := false;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if v_order.status = p_status then
    return v_order.status;  -- idempotent (e.g. double-tap in Telegram)
  end if;

  if v_order.status in ('delivered', 'picked_up', 'cancelled') then
    raise exception 'Order is already closed' using errcode = '22023';
  end if;

  -- The service role (server-side Telegram webhook, already authorised there)
  -- has no auth.uid(); it is treated as a manager.
  if v_uid is null and current_user in ('service_role', 'postgres') then
    v_manager := true;
  else
    v_manager := private.can_manage_orders(v_order.business_id);
  end if;
  v_kitchen := private.has_role(v_order.business_id, array['kitchen']::public.app_role[]);
  v_courier := private.has_role(v_order.business_id, array['delivery']::public.app_role[])
               and exists (select 1 from public.delivery_assignments a
                           where a.order_id = v_order.id and a.courier_id = v_uid);

  if v_manager then
    v_allowed := true;
  elsif v_kitchen then
    v_allowed := (v_order.status, p_status) in (
      ('confirmed'::public.order_status, 'preparing'::public.order_status),
      ('preparing'::public.order_status, 'ready'::public.order_status));
  elsif v_courier then
    v_allowed := v_order.fulfillment = 'delivery' and (v_order.status, p_status) in (
      ('ready'::public.order_status, 'handed_to_courier'::public.order_status),
      ('handed_to_courier'::public.order_status, 'on_the_way'::public.order_status),
      ('on_the_way'::public.order_status, 'delivered'::public.order_status));
  end if;

  if not v_allowed then
    raise exception 'Not allowed to change this order to %', p_status using errcode = '42501';
  end if;

  if p_status in ('handed_to_courier', 'on_the_way', 'delivered') and v_order.fulfillment <> 'delivery' then
    raise exception 'Delivery statuses are only valid for delivery orders' using errcode = '22023';
  end if;
  if p_status = 'picked_up' and v_order.fulfillment <> 'pickup' then
    raise exception 'picked_up is only valid for pickup orders' using errcode = '22023';
  end if;

  perform set_config('app.order_status_rpc', 'on', true);
  update public.orders set
    status       = p_status,
    confirmed_at = case when p_status = 'confirmed' then now() else confirmed_at end,
    preparing_at = case when p_status = 'preparing' then now() else preparing_at end,
    ready_at     = case when p_status = 'ready' then now() else ready_at end,
    completed_at = case when p_status in ('delivered', 'picked_up') then now() else completed_at end,
    cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
    cancel_reason = case when p_status = 'cancelled' then coalesce(p_note, cancel_reason) else cancel_reason end
  where id = p_order_id;
  perform set_config('app.order_status_rpc', 'off', true);

  insert into public.order_status_history (order_id, from_status, to_status, changed_by, channel, note)
  values (p_order_id, v_order.status, p_status, v_uid,
          case when p_channel in ('web','admin','kitchen','delivery','telegram','system') then p_channel else 'admin' end,
          p_note);

  -- Keep courier assignment in step with delivery progress
  if p_status in ('handed_to_courier', 'on_the_way', 'delivered') then
    update public.delivery_assignments set
      status = case p_status
                 when 'handed_to_courier' then 'picked_up'::public.delivery_status
                 when 'on_the_way' then 'on_the_way'::public.delivery_status
                 else 'delivered'::public.delivery_status end,
      picked_up_at = case when p_status = 'handed_to_courier' then now() else picked_up_at end,
      delivered_at = case when p_status = 'delivered' then now() else delivered_at end
    where order_id = p_order_id;
  end if;

  return p_status;
end;
$$;
revoke execute on function public.set_order_status(uuid, public.order_status, text, text) from public, anon;
grant execute on function public.set_order_status(uuid, public.order_status, text, text) to authenticated, service_role;

-- Guest order tracking by unguessable token (no internal data returned)
create or replace function public.track_order(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'order_number', o.order_number,
    'status', o.status,
    'fulfillment', o.fulfillment,
    'scheduled_for', o.scheduled_for,
    'estimated_ready_at', o.estimated_ready_at,
    'subtotal', o.subtotal, 'discount_amount', o.discount_amount,
    'delivery_fee', o.delivery_fee, 'total', o.total,
    'payment_method', o.payment_method,
    'created_at', o.created_at,
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                 'name', i.product_name, 'variant', i.variant_name,
                 'quantity', i.quantity, 'unit_price', i.unit_price, 'line_total', i.line_total)
               order by i.created_at)
              from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('status', h.to_status, 'at', h.created_at)
               order by h.created_at)
              from public.order_status_history h where h.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o
  where o.tracking_token = p_token;
$$;
grant execute on function public.track_order(uuid) to anon, authenticated;

-- RLS -------------------------------------------------------------------------
alter table public.customers            enable row level security;
alter table public.addresses            enable row level security;
alter table public.delivery_zones       enable row level security;
alter table public.discount_codes       enable row level security;
alter table public.carts                enable row level security;
alter table public.cart_items           enable row level security;
alter table public.orders               enable row level security;
alter table public.order_items          enable row level security;
alter table public.order_status_history enable row level security;
alter table public.payments             enable row level security;
alter table public.delivery_assignments enable row level security;
alter table public.kitchen_tickets      enable row level security;

-- Customers
create policy customers_self_read on public.customers
  for select to authenticated using (user_id = (select auth.uid()));
create policy customers_staff_manage on public.customers
  for all to authenticated
  using ((select private.can_manage_orders(business_id)))
  with check ((select private.can_manage_orders(business_id)));

-- Addresses
create policy addresses_own on public.addresses
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Delivery zones
create policy zones_public_read on public.delivery_zones
  for select to anon, authenticated using (is_active);
create policy zones_staff_read on public.delivery_zones
  for select to authenticated using ((select private.is_staff(business_id)));
create policy zones_manager_write on public.delivery_zones
  for all to authenticated
  using ((select private.is_manager(business_id)))
  with check ((select private.is_manager(business_id)));

-- Discount codes: never listed publicly (validated server-side at checkout)
create policy discounts_manager_all on public.discount_codes
  for all to authenticated
  using ((select private.is_manager(business_id)))
  with check ((select private.is_manager(business_id)));
create policy discounts_ordermgr_read on public.discount_codes
  for select to authenticated using ((select private.can_manage_orders(business_id)));

-- Carts
create policy carts_own on public.carts
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy cart_items_own on public.cart_items
  for all to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())));

-- Orders: inserts happen only through the server-side place_order flow.
create policy orders_customer_read on public.orders
  for select to authenticated using (user_id = (select auth.uid()));
create policy orders_manager_read on public.orders
  for select to authenticated using ((select private.can_manage_orders(business_id)));
create policy orders_manager_update on public.orders
  for update to authenticated
  using ((select private.can_manage_orders(business_id)))
  with check ((select private.can_manage_orders(business_id)));
create policy orders_courier_read on public.orders
  for select to authenticated
  using (exists (select 1 from public.delivery_assignments a
                 where a.order_id = orders.id and a.courier_id = (select auth.uid())));

create or replace function private.order_business(p_order uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select business_id from public.orders where id = p_order;
$$;
create or replace function private.can_read_order(p_order uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order
      and (o.user_id = (select auth.uid())
           or private.can_manage_orders(o.business_id)
           or exists (select 1 from public.delivery_assignments a
                      where a.order_id = o.id and a.courier_id = (select auth.uid())))
  );
$$;
grant execute on function private.order_business(uuid) to authenticated, service_role;
grant execute on function private.can_read_order(uuid) to authenticated, service_role;

create policy order_items_read on public.order_items
  for select to authenticated using ((select private.can_read_order(order_id)));
create policy order_history_read on public.order_status_history
  for select to authenticated using ((select private.can_read_order(order_id)));

create policy payments_manager_all on public.payments
  for all to authenticated
  using ((select private.can_manage_orders(private.order_business(order_id))))
  with check ((select private.can_manage_orders(private.order_business(order_id))));
create policy payments_customer_read on public.payments
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));

create policy assignments_manager_all on public.delivery_assignments
  for all to authenticated
  using ((select private.can_manage_orders(private.order_business(order_id))))
  with check ((select private.can_manage_orders(private.order_business(order_id))));
create policy assignments_courier_read on public.delivery_assignments
  for select to authenticated using (courier_id = (select auth.uid()));

create policy kitchen_tickets_read on public.kitchen_tickets
  for select to authenticated
  using ((select private.has_role(business_id,
          array['super_admin','admin','order_manager','kitchen']::public.app_role[])));
