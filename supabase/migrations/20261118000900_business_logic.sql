-- =============================================================================
-- 0900 BUSINESS LOGIC
--   * place_order()                  — checkout (server-side pricing, one transaction)
--   * create_custom_cake_request()   — custom cake form
--   * create_reservation()           — table booking (hours, capacity, no double booking)
--   * convert_custom_cake_to_order() — accepted quote → normal production order
--   * notification triggers          — in-app + Telegram/SMS outbox on every status change
--   * kitchen RPCs                   — accept task, preparation note
--   * admin_dashboard_stats()        — real statistics for the dashboard
--   * purge_demo_data()              — remove all demonstration rows
-- Errors are raised with stable keys (e.g. 'ITEM_UNAVAILABLE') that the app
-- translates into Uzbek / Russian.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Extra columns
-- ---------------------------------------------------------------------------
alter table public.kitchen_tickets
  add column if not exists accepted_by uuid references public.profiles (id) on delete set null,
  add column if not exists accepted_at timestamptz,
  add column if not exists kitchen_note text check (kitchen_note is null or length(kitchen_note) <= 1000);
create index if not exists kitchen_tickets_accepted_by_idx on public.kitchen_tickets (accepted_by);

alter table public.customers
  add column if not exists internal_status_note text;

-- Order managers need to see the staff list (to assign couriers)
create policy staff_ordermgr_read on public.staff_members
  for select to authenticated using ((select private.can_manage_orders(business_id)));

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function private.err(p_key text)
returns void language plpgsql as $$
begin
  raise exception '%', p_key using errcode = 'P0001';
end;
$$;

-- Bilingual texts for order status notifications
create or replace function private.order_status_text(p_status public.order_status, p_number text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case p_status
    when 'received' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Sizning buyurtmangiz qabul qilindi!', 'ru', 'Ваш заказ принят!'),
      'body',  jsonb_build_object('uz', 'Buyurtma ' || p_number || ' qabul qilindi. Tez orada tasdiqlaymiz.',
                                  'ru', 'Заказ ' || p_number || ' принят. Скоро мы его подтвердим.'))
    when 'confirmed' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Buyurtmangiz tasdiqlandi', 'ru', 'Ваш заказ подтверждён'),
      'body',  jsonb_build_object('uz', 'Buyurtma ' || p_number || ' tasdiqlandi.', 'ru', 'Заказ ' || p_number || ' подтверждён.'))
    when 'preparing' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Buyurtmangiz tayyorlanmoqda', 'ru', 'Ваш заказ готовится'),
      'body',  jsonb_build_object('uz', 'Oshpazlarimiz ' || p_number || ' buyurtmangizni tayyorlashni boshladi.',
                                  'ru', 'Наши кондитеры начали готовить заказ ' || p_number || '.'))
    when 'ready' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Buyurtmangiz tayyor bo''ldi', 'ru', 'Ваш заказ готов'),
      'body',  jsonb_build_object('uz', 'Buyurtmangiz tayyor bo''ldi. Uni olib ketishingiz yoki yetkazib berishni kutishingiz mumkin.',
                                  'ru', 'Ваш заказ готов. Вы можете забрать его самостоятельно или дождаться доставки.'))
    when 'on_the_way' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Buyurtmangiz yo''lda', 'ru', 'Ваш заказ в пути'),
      'body',  jsonb_build_object('uz', 'Kuryer ' || p_number || ' buyurtmangizni olib kelmoqda.',
                                  'ru', 'Курьер везёт ваш заказ ' || p_number || '.'))
    when 'delivered' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Buyurtmangiz yetkazib berildi', 'ru', 'Ваш заказ доставлен'),
      'body',  jsonb_build_object('uz', 'Yoqimli ishtaha! Fikringizni qoldirishni unutmang.', 'ru', 'Приятного аппетита! Будем рады вашему отзыву.'))
    when 'picked_up' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Buyurtma topshirildi', 'ru', 'Заказ получен'),
      'body',  jsonb_build_object('uz', 'Yoqimli ishtaha! Fikringizni qoldirishni unutmang.', 'ru', 'Приятного аппетита! Будем рады вашему отзыву.'))
    when 'cancelled' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Buyurtma bekor qilindi', 'ru', 'Заказ отменён'),
      'body',  jsonb_build_object('uz', 'Buyurtma ' || p_number || ' bekor qilindi. Savollar bo''lsa, biz bilan bog''laning.',
                                  'ru', 'Заказ ' || p_number || ' отменён. Если есть вопросы, свяжитесь с нами.'))
    else null
  end;
$$;

-- Queue a message for every active Telegram admin chat subscribed to the event
create or replace function private.enqueue_telegram(p_business uuid, p_event text, p_entity text, p_entity_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce((select telegram_notifications_enabled from public.business_settings where business_id = p_business), false) then
    return;
  end if;
  insert into public.notification_outbox (business_id, event, channel, recipient, payload, dedupe_key)
  select p_business, p_event, 'telegram', c.chat_id::text,
         jsonb_build_object('entity', p_entity, 'id', p_entity_id, 'buttons', c.can_change_status),
         p_event || ':' || p_entity_id || ':' || c.chat_id
    from public.telegram_admin_chats c
   where c.business_id = p_business and c.is_active and p_event = any (c.events)
  on conflict (dedupe_key) do nothing;
end;
$$;

-- Queue an SMS (sent only if an SMS provider is configured; otherwise 'skipped')
create or replace function private.enqueue_sms(p_business uuid, p_event text, p_phone text, p_text jsonb, p_locale public.locale_code, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce((select sms_notifications_enabled from public.business_settings where business_id = p_business), false) then
    return;
  end if;
  insert into public.notification_outbox (business_id, event, channel, recipient, payload, dedupe_key)
  values (p_business, p_event, 'sms', p_phone,
          jsonb_build_object('text', coalesce(p_text->>(p_locale::text), p_text->>'uz')),
          'sms:' || p_key)
  on conflict (dedupe_key) do nothing;
end;
$$;

create or replace function private.notify_user(p_business uuid, p_user uuid, p_event text, p_text jsonb, p_link text, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null or p_text is null then return; end if;
  insert into public.notifications (business_id, user_id, event, title, body, link, data)
  values (p_business, p_user, p_event, p_text->'title', p_text->'body', p_link, coalesce(p_data, '{}'::jsonb));
end;
$$;

-- Upsert a customer by phone (per business). Returns customer id.
create or replace function private.upsert_customer(p_business uuid, p_user uuid, p_name text, p_phone text, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_user is not null then
    select id into v_id from public.customers where business_id = p_business and user_id = p_user;
  end if;
  if v_id is null then
    select id into v_id from public.customers where business_id = p_business and phone = p_phone;
  end if;
  if v_id is null then
    insert into public.customers (business_id, user_id, full_name, phone, email)
    values (p_business, p_user, p_name, p_phone, nullif(p_email, ''))
    returning id into v_id;
  else
    update public.customers set
      full_name = coalesce(nullif(p_name, ''), full_name),
      email = coalesce(nullif(p_email, ''), email),
      user_id = coalesce(user_id, p_user)
    where id = v_id;
  end if;
  if exists (select 1 from public.customers where id = v_id and status = 'blocked') then
    perform private.err('CUSTOMER_BLOCKED');
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- place_order — called ONLY by the server (service role) after validation
-- and rate limiting. Prices always come from the database.
-- ---------------------------------------------------------------------------
create or replace function public.place_order(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business   uuid := (p->>'business_id')::uuid;
  v_user       uuid := nullif(p->>'user_id', '')::uuid;
  v_s          public.business_settings%rowtype;
  v_fulfil     public.fulfillment_type := (p->>'fulfillment')::public.fulfillment_type;
  v_payment    public.payment_method := (p->>'payment_method')::public.payment_method;
  v_locale     public.locale_code := coalesce(nullif(p->>'locale', ''), 'uz')::public.locale_code;
  v_name       text := trim(p->'customer'->>'name');
  v_phone      text := trim(p->'customer'->>'phone');
  v_email      text := nullif(trim(p->'customer'->>'email'), '');
  v_customer   uuid;
  v_zone       public.delivery_zones%rowtype;
  v_item       jsonb;
  v_prod       public.products%rowtype;
  v_var        public.product_variants%rowtype;
  v_qty        integer;
  v_unit       bigint;
  v_subtotal   bigint := 0;
  v_discount   bigint := 0;
  v_fee        bigint := 0;
  v_tax        bigint := 0;
  v_total      bigint;
  v_code       public.discount_codes%rowtype;
  v_min        bigint;
  v_free       bigint;
  v_eta        integer;
  v_prep       integer := 0;
  v_sched      timestamptz := nullif(p->>'scheduled_for', '')::timestamptz;
  v_order_id   uuid := gen_random_uuid();
  v_number     text;
  v_token      uuid;
  v_lines      jsonb := '[]'::jsonb;
begin
  select * into v_s from public.business_settings where business_id = v_business;
  if not found then perform private.err('BUSINESS_NOT_FOUND'); end if;
  if not v_s.ordering_enabled then perform private.err('ORDERING_DISABLED'); end if;
  if v_fulfil = 'delivery' and not v_s.delivery_enabled then perform private.err('DELIVERY_DISABLED'); end if;
  if v_fulfil = 'pickup' and not v_s.pickup_enabled then perform private.err('PICKUP_DISABLED'); end if;
  if (v_payment = 'cash' and not v_s.payment_cash_enabled)
     or (v_payment = 'card_on_delivery' and not v_s.payment_card_on_delivery_enabled)
     or (v_payment = 'online' and not v_s.payment_online_enabled) then
    perform private.err('PAYMENT_METHOD_UNAVAILABLE');
  end if;
  if v_sched is not null and (v_sched < now() - interval '5 minutes' or v_sched > now() + interval '60 days') then
    perform private.err('INVALID_SCHEDULE');
  end if;

  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') = 0 then
    perform private.err('CART_EMPTY');
  end if;
  if jsonb_array_length(p->'items') > 40 then perform private.err('CART_TOO_LARGE'); end if;

  -- Price every line from the database
  for v_item in select * from jsonb_array_elements(p->'items') loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty is null or v_qty < 1 or v_qty > 99 then perform private.err('INVALID_QUANTITY'); end if;

    select * into v_prod from public.products
     where id = (v_item->>'product_id')::uuid and business_id = v_business
     for update;
    if not found or not v_prod.is_active or not v_prod.is_available or not v_prod.is_orderable_online then
      perform private.err('ITEM_UNAVAILABLE');
    end if;

    v_var := null;
    if nullif(v_item->>'variant_id', '') is not null then
      select * into v_var from public.product_variants
       where id = (v_item->>'variant_id')::uuid and product_id = v_prod.id;
      if not found or not v_var.is_available then perform private.err('ITEM_UNAVAILABLE'); end if;
      v_unit := coalesce(v_var.discount_price, v_var.price);
    else
      if exists (select 1 from public.product_variants where product_id = v_prod.id and is_available) then
        perform private.err('VARIANT_REQUIRED');
      end if;
      v_unit := coalesce(v_prod.discount_price, v_prod.price);
    end if;

    if v_prod.track_stock then
      if v_prod.stock_quantity < v_qty then perform private.err('OUT_OF_STOCK'); end if;
      update public.products set stock_quantity = stock_quantity - v_qty where id = v_prod.id;
    end if;

    v_subtotal := v_subtotal + v_unit * v_qty;
    v_prep := greatest(v_prep, coalesce(v_prod.prep_time_minutes, 0));
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_prod.id, 'variant_id', v_var.id, 'name', v_prod.name, 'variant', v_var.name,
      'weight', coalesce(v_var.weight_grams, v_prod.weight_grams), 'unit', v_unit, 'qty', v_qty,
      'note', nullif(left(trim(v_item->>'note'), 500), ''));
  end loop;

  -- Customer (also checks blocked status)
  v_customer := private.upsert_customer(v_business, v_user, v_name, v_phone, v_email);

  -- Discount code
  if nullif(trim(p->>'discount_code'), '') is not null then
    select * into v_code from public.discount_codes
     where business_id = v_business and code = upper(trim(p->>'discount_code'))
     for update;
    if not found or not v_code.is_active
       or (v_code.starts_at is not null and v_code.starts_at > now())
       or (v_code.ends_at is not null and v_code.ends_at <= now()) then
      perform private.err('DISCOUNT_INVALID');
    end if;
    if v_subtotal < v_code.min_order_amount then perform private.err('DISCOUNT_MIN_ORDER'); end if;
    if v_code.max_uses is not null and v_code.uses_count >= v_code.max_uses then
      perform private.err('DISCOUNT_USED_UP');
    end if;
    if v_code.max_uses_per_customer is not null and (
         select count(*) from public.orders
          where discount_code_id = v_code.id and customer_id = v_customer and status <> 'cancelled'
       ) >= v_code.max_uses_per_customer then
      perform private.err('DISCOUNT_USED_UP');
    end if;
    v_discount := case v_code.type
      when 'percent' then floor(v_subtotal * v_code.value / 100.0)::bigint
      else least(v_code.value, v_subtotal) end;
    if v_code.max_discount_amount is not null then
      v_discount := least(v_discount, v_code.max_discount_amount);
    end if;
    update public.discount_codes set uses_count = uses_count + 1 where id = v_code.id;
  end if;

  -- Delivery
  if v_fulfil = 'delivery' then
    if nullif(trim(p->>'address_line'), '') is null or length(trim(p->>'address_line')) < 3 then
      perform private.err('ADDRESS_REQUIRED');
    end if;
    select * into v_zone from public.delivery_zones
     where id = nullif(p->>'delivery_zone_id', '')::uuid and business_id = v_business and is_active;
    if not found then perform private.err('ZONE_REQUIRED'); end if;
    v_min  := coalesce(v_zone.min_order_amount, v_s.min_order_amount);
    v_free := coalesce(v_zone.free_delivery_threshold, v_s.free_delivery_threshold);
    v_fee  := case when v_free is not null and v_subtotal - v_discount >= v_free then 0 else v_zone.fee end;
    v_eta  := v_zone.eta_minutes;
  else
    v_min := v_s.min_order_amount;
    v_eta := 0;
  end if;
  if v_subtotal < v_min then perform private.err('MIN_ORDER_NOT_REACHED'); end if;

  if not v_s.prices_include_tax and v_s.tax_rate_percent > 0 then
    v_tax := round((v_subtotal - v_discount) * v_s.tax_rate_percent / 100.0)::bigint;
  end if;
  v_total := v_subtotal - v_discount + v_fee + v_tax;

  v_number := private.next_number(v_business, 'order');

  insert into public.orders (
    id, business_id, order_number, customer_id, user_id, source, locale,
    customer_name, customer_phone, customer_email, fulfillment, delivery_zone_id,
    address_line, district, latitude, longitude, address_directions,
    scheduled_for, estimated_ready_at, subtotal, discount_amount, delivery_fee, tax_amount, total,
    discount_code_id, payment_method, customer_note, is_demo)
  values (
    v_order_id, v_business, v_number, v_customer, v_user,
    coalesce(nullif(p->>'source', ''), 'web')::public.order_source, v_locale,
    v_name, v_phone, v_email, v_fulfil, case when v_fulfil = 'delivery' then v_zone.id end,
    case when v_fulfil = 'delivery' then trim(p->>'address_line') end,
    nullif(trim(p->>'district'), ''),
    nullif(p->>'latitude', '')::numeric, nullif(p->>'longitude', '')::numeric,
    nullif(left(trim(p->>'address_directions'), 500), ''),
    v_sched,
    coalesce(v_sched, now() + make_interval(mins => greatest(v_prep, v_s.default_prep_minutes) + v_eta)),
    v_subtotal, v_discount, v_fee, v_tax, v_total,
    v_code.id, v_payment, nullif(left(trim(p->>'note'), 1000), ''),
    coalesce((p->>'is_demo')::boolean, false))
  returning tracking_token into v_token;

  insert into public.order_items (order_id, product_id, variant_id, product_name, variant_name,
                                  weight_grams, unit_price, quantity, line_total, note)
  select v_order_id, (l->>'product_id')::uuid, nullif(l->>'variant_id', '')::uuid,
         l->'name', case when jsonb_typeof(l->'variant') = 'object' then l->'variant' end,
         nullif(l->>'weight', '')::integer, (l->>'unit')::bigint, (l->>'qty')::integer,
         (l->>'unit')::bigint * (l->>'qty')::integer, l->>'note'
    from jsonb_array_elements(v_lines) l;

  update public.products p2 set sold_count = sold_count + x.q
    from (select (l->>'product_id')::uuid pid, sum((l->>'qty')::int) q
            from jsonb_array_elements(v_lines) l group by 1) x
   where p2.id = x.pid;

  update public.customers set
    orders_count = orders_count + 1, total_spent = total_spent + v_total, last_order_at = now()
  where id = v_customer;

  insert into public.order_status_history (order_id, from_status, to_status, changed_by, channel)
  values (v_order_id, null, 'received', v_user, 'web');

  perform private.enqueue_telegram(v_business, 'order.received', 'order', v_order_id);

  return jsonb_build_object('order_id', v_order_id, 'order_number', v_number,
                            'tracking_token', v_token, 'total', v_total);
end;
$$;
revoke execute on function public.place_order(jsonb) from public, anon, authenticated;
grant execute on function public.place_order(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Status-change side effects: notifications + custom cake sync
-- ---------------------------------------------------------------------------
create or replace function private.on_order_status_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
  v_text jsonb;
begin
  select * into o from public.orders where id = new.order_id;
  v_text := private.order_status_text(new.to_status, o.order_number);

  if new.to_status in ('received', 'confirmed', 'preparing', 'ready', 'on_the_way', 'delivered', 'picked_up', 'cancelled') then
    perform private.notify_user(o.business_id, o.user_id, 'order.' || new.to_status, v_text,
                                '/order/' || o.tracking_token, jsonb_build_object('order_id', o.id));
  end if;

  if new.to_status in ('confirmed', 'ready', 'on_the_way', 'cancelled') then
    perform private.enqueue_sms(o.business_id, 'order.' || new.to_status, o.customer_phone,
      jsonb_build_object('uz', v_text->'title'->>'uz' || ' (' || o.order_number || ')',
                         'ru', v_text->'title'->>'ru' || ' (' || o.order_number || ')'),
      o.locale, o.id || ':' || new.to_status);
  end if;

  if new.to_status = 'cancelled' and new.from_status is not null then
    perform private.enqueue_telegram(o.business_id, 'order.cancelled', 'order', o.id);
  end if;

  -- Keep the linked custom cake request in step with production
  if o.custom_cake_request_id is not null then
    update public.custom_cake_requests set status = case new.to_status
        when 'preparing' then 'in_production'::public.custom_cake_status
        when 'ready' then 'ready'::public.custom_cake_status
        when 'delivered' then 'delivered'::public.custom_cake_status
        when 'picked_up' then 'delivered'::public.custom_cake_status
        when 'cancelled' then 'cancelled'::public.custom_cake_status
        else status end
     where id = o.custom_cake_request_id;
  end if;
  return null;
end;
$$;
create trigger order_status_history_effects after insert on public.order_status_history
  for each row execute function private.on_order_status_history();

-- ---------------------------------------------------------------------------
-- Custom cakes
-- ---------------------------------------------------------------------------
create or replace function public.create_custom_cake_request(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid := (p->>'business_id')::uuid;
  v_user     uuid := nullif(p->>'user_id', '')::uuid;
  v_s        public.business_settings%rowtype;
  v_req      uuid := gen_random_uuid();
  v_number   text;
  v_token    uuid;
  v_customer uuid;
  v_at       timestamptz := (p->>'required_at')::timestamptz;
  v_fulfil   public.fulfillment_type := coalesce(nullif(p->>'fulfillment', ''), 'pickup')::public.fulfillment_type;
  v_img      jsonb;
begin
  select * into v_s from public.business_settings where business_id = v_business;
  if not found or not v_s.custom_cakes_enabled then perform private.err('CUSTOM_CAKES_DISABLED'); end if;
  if v_at < now() + make_interval(hours => v_s.custom_cake_min_lead_hours) then
    perform private.err('LEAD_TIME_TOO_SHORT');
  end if;
  if v_at > now() + interval '180 days' then perform private.err('INVALID_SCHEDULE'); end if;
  if v_fulfil = 'delivery' and (not v_s.delivery_enabled or nullif(trim(p->>'address_line'), '') is null) then
    perform private.err('ADDRESS_REQUIRED');
  end if;
  if jsonb_typeof(p->'images') = 'array' and jsonb_array_length(p->'images') > 6 then
    perform private.err('TOO_MANY_IMAGES');
  end if;

  v_customer := private.upsert_customer(v_business, v_user, trim(p->>'customer_name'), trim(p->>'customer_phone'), null);
  v_number := private.next_number(v_business, 'custom_cake', 'K-');

  insert into public.custom_cake_requests (
    id, business_id, request_number, user_id, customer_id, customer_name, customer_phone, locale,
    cake_type, shape, size, weight_grams, portions, flavor, filling, cream_type, decoration_style,
    main_colors, inscription, event_type, required_at, fulfillment, delivery_zone_id,
    address_line, address_directions, instructions, is_demo)
  values (
    v_req, v_business, v_number, v_user, v_customer, trim(p->>'customer_name'), trim(p->>'customer_phone'),
    coalesce(nullif(p->>'locale', ''), 'uz')::public.locale_code,
    nullif(left(trim(p->>'cake_type'), 120), ''), nullif(left(trim(p->>'shape'), 120), ''),
    nullif(left(trim(p->>'size'), 120), ''), nullif(p->>'weight_grams', '')::integer,
    nullif(p->>'portions', '')::integer, nullif(left(trim(p->>'flavor'), 120), ''),
    nullif(left(trim(p->>'filling'), 120), ''), nullif(left(trim(p->>'cream_type'), 120), ''),
    nullif(left(trim(p->>'decoration_style'), 200), ''), nullif(left(trim(p->>'main_colors'), 120), ''),
    nullif(left(trim(p->>'inscription'), 200), ''), nullif(left(trim(p->>'event_type'), 120), ''),
    v_at, v_fulfil, nullif(p->>'delivery_zone_id', '')::uuid,
    case when v_fulfil = 'delivery' then trim(p->>'address_line') end,
    nullif(left(trim(p->>'address_directions'), 500), ''),
    nullif(left(trim(p->>'instructions'), 3000), ''),
    coalesce((p->>'is_demo')::boolean, false))
  returning tracking_token into v_token;

  if jsonb_typeof(p->'images') = 'array' then
    for v_img in select * from jsonb_array_elements(p->'images') loop
      insert into public.custom_cake_images (request_id, storage_path, mime_type, size_bytes)
      values (v_req, v_img->>'path', v_img->>'mime', (v_img->>'size')::integer);
    end loop;
  end if;

  perform private.enqueue_telegram(v_business, 'custom_cake.received', 'custom_cake', v_req);
  return jsonb_build_object('request_id', v_req, 'request_number', v_number, 'tracking_token', v_token);
end;
$$;
revoke execute on function public.create_custom_cake_request(jsonb) from public, anon, authenticated;
grant execute on function public.create_custom_cake_request(jsonb) to service_role;

create or replace function private.on_custom_cake_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text jsonb;
  n text := new.request_number;
begin
  v_text := case new.status
    when 'new' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'So''rovingiz qabul qilindi', 'ru', 'Ваша заявка принята'),
      'body', jsonb_build_object('uz', 'Maxsus tort so''rovi ' || n || ' qabul qilindi. Administrator tez orada ko''rib chiqadi.',
                                 'ru', 'Заявка на торт ' || n || ' принята. Администратор скоро её рассмотрит.'))
    when 'under_review' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'So''rovingiz ko''rib chiqilmoqda', 'ru', 'Заявка на рассмотрении'),
      'body', jsonb_build_object('uz', n || ' so''rovi ko''rib chiqilmoqda.', 'ru', 'Заявка ' || n || ' рассматривается.'))
    when 'quoted' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Narx taklifi tayyor', 'ru', 'Предложение цены готово'),
      'body', jsonb_build_object('uz', n || ' uchun narx taklif qilindi. Iltimos, tasdiqlang yoki rad eting.',
                                 'ru', 'Для заявки ' || n || ' предложена цена. Пожалуйста, подтвердите или отклоните.'))
    when 'accepted' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Buyurtma tasdiqlandi', 'ru', 'Заказ подтверждён'),
      'body', jsonb_build_object('uz', n || ' tort buyurtmangiz tasdiqlandi.', 'ru', 'Ваш заказ торта ' || n || ' подтверждён.'))
    when 'in_production' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Tortingiz tayyorlanmoqda', 'ru', 'Ваш торт готовится'),
      'body', jsonb_build_object('uz', n || ' tayyorlanmoqda.', 'ru', 'Торт ' || n || ' готовится.'))
    when 'ready' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Tortingiz tayyor!', 'ru', 'Ваш торт готов!'),
      'body', jsonb_build_object('uz', n || ' tayyor bo''ldi.', 'ru', 'Торт ' || n || ' готов.'))
    when 'delivered' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'Tortingiz topshirildi', 'ru', 'Торт передан'),
      'body', jsonb_build_object('uz', 'Bayramingiz muborak bo''lsin!', 'ru', 'Пусть праздник будет замечательным!'))
    when 'rejected' then jsonb_build_object(
      'title', jsonb_build_object('uz', 'So''rov rad etildi', 'ru', 'Заявка отклонена'),
      'body', jsonb_build_object('uz', 'Afsuski, ' || n || ' so''rovini bajara olmaymiz. Batafsil ma''lumot uchun bog''laning.',
                                 'ru', 'К сожалению, мы не можем выполнить заявку ' || n || '. Свяжитесь с нами для деталей.'))
    else null end;

  perform private.notify_user(new.business_id, new.user_id, 'custom_cake.' || new.status, v_text,
                              '/custom-cake/' || new.tracking_token, jsonb_build_object('request_id', new.id));
  if new.status = 'quoted' then
    perform private.enqueue_sms(new.business_id, 'custom_cake.quoted', new.customer_phone,
      jsonb_build_object('uz', 'SOLIHA COOKING: ' || n || ' uchun narx taklifi tayyor.',
                         'ru', 'SOLIHA COOKING: предложение цены по заявке ' || n || ' готово.'),
      new.locale, new.id || ':quoted:' || coalesce(new.quoted_at::text, ''));
  end if;
  if tg_op = 'UPDATE' and new.status in ('accepted', 'cancelled') and old.status = 'quoted' then
    perform private.enqueue_telegram(new.business_id, 'custom_cake.' || new.status, 'custom_cake', new.id);
  end if;
  return null;
end;
$$;
create trigger custom_cakes_notify after insert or update of status on public.custom_cake_requests
  for each row execute function private.on_custom_cake_status();

-- Accepted quote → a confirmed order in the normal workflow (kitchen board etc.)
create or replace function public.convert_custom_cake_to_order(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.custom_cake_requests%rowtype;
  v_order uuid := gen_random_uuid();
  v_number text;
  v_token uuid;
  v_spec text;
  v_uid uuid := (select auth.uid());
begin
  select * into r from public.custom_cake_requests where id = p_request_id for update;
  if not found then perform private.err('NOT_FOUND'); end if;
  if not (private.can_manage_orders(r.business_id) or (v_uid is null and current_user in ('service_role', 'postgres'))) then
    perform private.err('FORBIDDEN');
  end if;
  if r.order_id is not null then perform private.err('ALREADY_CONVERTED'); end if;
  if r.status <> 'accepted' or r.quoted_price is null then perform private.err('QUOTE_NOT_ACCEPTED'); end if;
  if r.customer_id is null then
    r.customer_id := private.upsert_customer(r.business_id, r.user_id, r.customer_name, r.customer_phone, null);
  end if;

  v_spec := concat_ws(' · ', r.cake_type, r.shape, r.size,
                      case when r.weight_grams is not null then (r.weight_grams / 1000.0)::numeric(6,1) || ' kg' end,
                      case when r.portions is not null then r.portions || ' portions' end,
                      r.flavor, r.filling, r.cream_type, r.decoration_style, r.main_colors,
                      case when r.inscription is not null then '«' || r.inscription || '»' end);
  v_number := private.next_number(r.business_id, 'order');

  insert into public.orders (id, business_id, order_number, customer_id, user_id, source, locale,
    customer_name, customer_phone, fulfillment, delivery_zone_id, address_line, address_directions,
    scheduled_for, estimated_ready_at, subtotal, total, payment_method, status, confirmed_at,
    customer_note, custom_cake_request_id, is_demo)
  values (v_order, r.business_id, v_number, r.customer_id, r.user_id, 'custom_cake', r.locale,
    r.customer_name, r.customer_phone, r.fulfillment,
    case when r.fulfillment = 'delivery' then r.delivery_zone_id end,
    case when r.fulfillment = 'delivery' then r.address_line end, r.address_directions,
    r.required_at, r.required_at, r.quoted_price, r.quoted_price, 'cash', 'confirmed', now(),
    r.instructions, r.id, r.is_demo)
  returning tracking_token into v_token;

  insert into public.order_items (order_id, product_name, weight_grams, unit_price, quantity, line_total, note)
  values (v_order,
          jsonb_build_object('uz', 'Maxsus tort ' || r.request_number, 'ru', 'Торт на заказ ' || r.request_number),
          r.weight_grams, r.quoted_price, 1, r.quoted_price, left(nullif(v_spec, ''), 500));

  insert into public.order_status_history (order_id, from_status, to_status, changed_by, channel, note)
  values (v_order, null, 'confirmed', v_uid, 'admin', 'Custom cake ' || r.request_number);

  update public.custom_cake_requests set order_id = v_order where id = r.id;
  update public.customers set orders_count = orders_count + 1, total_spent = total_spent + r.quoted_price,
         last_order_at = now() where id = r.customer_id;

  return jsonb_build_object('order_id', v_order, 'order_number', v_number, 'tracking_token', v_token);
end;
$$;
revoke execute on function public.convert_custom_cake_to_order(uuid) from public, anon;
grant execute on function public.convert_custom_cake_to_order(uuid) to authenticated, service_role;

-- Guest-facing custom cake status by token
create or replace function public.track_custom_cake(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'request_number', r.request_number, 'status', r.status, 'required_at', r.required_at,
    'fulfillment', r.fulfillment, 'cake_type', r.cake_type, 'shape', r.shape, 'size', r.size,
    'weight_grams', r.weight_grams, 'portions', r.portions, 'flavor', r.flavor, 'filling', r.filling,
    'cream_type', r.cream_type, 'decoration_style', r.decoration_style, 'main_colors', r.main_colors,
    'inscription', r.inscription, 'event_type', r.event_type, 'instructions', r.instructions,
    'quoted_price', case when r.status in ('quoted','accepted','in_production','ready','delivered') then r.quoted_price end,
    'quoted_prep_minutes', r.quoted_prep_minutes, 'quote_note', r.quote_note,
    'order_token', (select o.tracking_token from public.orders o where o.id = r.order_id),
    'created_at', r.created_at,
    'history', coalesce((select jsonb_agg(jsonb_build_object('status', h.to_status, 'at', h.created_at) order by h.created_at)
                from public.custom_cake_status_history h where h.request_id = r.id), '[]'::jsonb))
  from public.custom_cake_requests r where r.tracking_token = p_token;
$$;
grant execute on function public.track_custom_cake(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reservations
-- ---------------------------------------------------------------------------
create or replace function private.within_hours(p_business uuid, p_start timestamptz, p_end timestamptz)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_hours jsonb;
  v_day text;
  v_h jsonb;
  v_ls timestamp;
  v_le timestamp;
begin
  select b.timezone, s.working_hours into v_tz, v_hours
    from public.businesses b join public.business_settings s on s.business_id = b.id
   where b.id = p_business;
  if v_hours is null or v_hours = '{}'::jsonb then return true; end if;   -- hours not configured
  v_ls := p_start at time zone v_tz;
  v_le := p_end at time zone v_tz;
  v_day := (array['mon','tue','wed','thu','fri','sat','sun'])[extract(isodow from v_ls)::int];
  v_h := v_hours->v_day;
  if v_h is null or coalesce((v_h->>'closed')::boolean, false) then return false; end if;
  if v_ls::date <> v_le::date and (v_h->>'close') <> '00:00' then return false; end if;
  return v_ls::time >= (v_h->>'open')::time
     and ((v_h->>'close') = '00:00' or v_le::time <= (v_h->>'close')::time or v_le::date > v_ls::date);
end;
$$;

create or replace function public.create_reservation(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid := (p->>'business_id')::uuid;
  v_user     uuid := nullif(p->>'user_id', '')::uuid;
  v_s        public.business_settings%rowtype;
  v_start    timestamptz := (p->>'starts_at')::timestamptz;
  v_end      timestamptz;
  v_guests   integer := (p->>'guests')::integer;
  v_table    uuid := nullif(p->>'table_id', '')::uuid;
  v_customer uuid;
  v_id       uuid := gen_random_uuid();
  v_number   text;
  v_token    uuid;
begin
  select * into v_s from public.business_settings where business_id = v_business;
  if not found or not v_s.reservations_enabled then perform private.err('RESERVATIONS_DISABLED'); end if;
  if v_guests is null or v_guests < 1 or v_guests > v_s.reservation_max_guests then perform private.err('INVALID_GUESTS'); end if;
  if v_start < now() + interval '30 minutes' or v_start > now() + interval '90 days' then
    perform private.err('INVALID_SCHEDULE');
  end if;
  v_end := v_start + make_interval(mins => v_s.reservation_default_duration_minutes);
  if not private.within_hours(v_business, v_start, v_end) then perform private.err('OUTSIDE_WORKING_HOURS'); end if;

  if v_table is not null and not v_s.table_selection_enabled then v_table := null; end if;
  if v_table is null and exists (select 1 from public.cafe_tables where business_id = v_business and is_active) then
    -- auto-assign the smallest free table that fits
    select t.id into v_table
      from public.cafe_tables t
     where t.business_id = v_business and t.is_active and t.capacity >= v_guests
       and not exists (select 1 from public.reservations r
                        where r.table_id = t.id and r.status in ('pending','confirmed','arrived')
                          and r.period && tstzrange(v_start, v_end, '[)'))
     order by t.capacity, t.sort_order
     limit 1;
    if v_table is null then perform private.err('NO_TABLE_AVAILABLE'); end if;
  end if;

  v_customer := private.upsert_customer(v_business, v_user, trim(p->>'customer_name'), trim(p->>'customer_phone'), null);
  v_number := private.next_number(v_business, 'reservation', 'R-');

  begin
    insert into public.reservations (id, business_id, reservation_number, user_id, customer_id, table_id,
      customer_name, customer_phone, guests, starts_at, ends_at, special_requests, locale, is_demo)
    values (v_id, v_business, v_number, v_user, v_customer, v_table,
      trim(p->>'customer_name'), trim(p->>'customer_phone'), v_guests, v_start, v_end,
      nullif(left(trim(p->>'special_requests'), 1000), ''),
      coalesce(nullif(p->>'locale', ''), 'uz')::public.locale_code,
      coalesce((p->>'is_demo')::boolean, false))
    returning tracking_token into v_token;
  exception when exclusion_violation then
    perform private.err('TABLE_ALREADY_BOOKED');
  end;

  perform private.enqueue_telegram(v_business, 'reservation.received', 'reservation', v_id);
  return jsonb_build_object('reservation_id', v_id, 'reservation_number', v_number, 'tracking_token', v_token);
end;
$$;
revoke execute on function public.create_reservation(jsonb) from public, anon, authenticated;
grant execute on function public.create_reservation(jsonb) to service_role;

create or replace function public.track_reservation(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('reservation_number', r.reservation_number, 'status', r.status,
    'starts_at', r.starts_at, 'ends_at', r.ends_at, 'guests', r.guests,
    'table', (select t.label from public.cafe_tables t where t.id = r.table_id),
    'special_requests', r.special_requests, 'created_at', r.created_at)
  from public.reservations r where r.tracking_token = p_token;
$$;
grant execute on function public.track_reservation(uuid) to anon, authenticated;

create or replace function private.on_reservation_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text jsonb;
  v_when text := to_char(new.starts_at at time zone 'Asia/Tashkent', 'DD.MM.YYYY HH24:MI');
begin
  if tg_op = 'INSERT' then
    v_text := jsonb_build_object(
      'title', jsonb_build_object('uz', 'Bandlov so''rovi qabul qilindi', 'ru', 'Заявка на бронь принята'),
      'body', jsonb_build_object('uz', v_when || ' uchun ' || new.guests || ' kishilik joy so''rovi qabul qilindi.',
                                 'ru', 'Заявка на ' || new.guests || ' гостей на ' || v_when || ' принята.'));
    perform private.notify_user(new.business_id, new.user_id, 'reservation.received', v_text,
                                '/reservation/' || new.tracking_token, '{}'::jsonb);
    return null;
  end if;

  if new.status is distinct from old.status and new.status in ('confirmed', 'rejected', 'cancelled') then
    v_text := case new.status
      when 'confirmed' then jsonb_build_object(
        'title', jsonb_build_object('uz', 'Bandlov tasdiqlandi', 'ru', 'Бронь подтверждена'),
        'body', jsonb_build_object('uz', v_when || ' — sizni kutamiz!', 'ru', v_when || ' — ждём вас!'))
      when 'rejected' then jsonb_build_object(
        'title', jsonb_build_object('uz', 'Bandlov rad etildi', 'ru', 'Бронь отклонена'),
        'body', jsonb_build_object('uz', 'Afsuski, ' || v_when || ' uchun joy yo''q. Boshqa vaqtni tanlang.',
                                   'ru', 'К сожалению, на ' || v_when || ' мест нет. Выберите другое время.'))
      else jsonb_build_object(
        'title', jsonb_build_object('uz', 'Bandlov bekor qilindi', 'ru', 'Бронь отменена'),
        'body', jsonb_build_object('uz', new.reservation_number || ' bekor qilindi.', 'ru', 'Бронь ' || new.reservation_number || ' отменена.'))
      end;
    perform private.notify_user(new.business_id, new.user_id, 'reservation.' || new.status, v_text,
                                '/reservation/' || new.tracking_token, '{}'::jsonb);
    perform private.enqueue_sms(new.business_id, 'reservation.' || new.status, new.customer_phone,
      jsonb_build_object('uz', 'SOLIHA COOKING: ' || (v_text->'title'->>'uz') || ' (' || v_when || ')',
                         'ru', 'SOLIHA COOKING: ' || (v_text->'title'->>'ru') || ' (' || v_when || ')'),
      new.locale, new.id || ':' || new.status);
  elsif new.starts_at is distinct from old.starts_at then
    v_text := jsonb_build_object(
      'title', jsonb_build_object('uz', 'Bandlov vaqti o''zgartirildi', 'ru', 'Время брони изменено'),
      'body', jsonb_build_object('uz', 'Yangi vaqt: ' || v_when, 'ru', 'Новое время: ' || v_when));
    perform private.notify_user(new.business_id, new.user_id, 'reservation.changed', v_text,
                                '/reservation/' || new.tracking_token, '{}'::jsonb);
    perform private.enqueue_sms(new.business_id, 'reservation.changed', new.customer_phone,
      jsonb_build_object('uz', 'SOLIHA COOKING: bandlov vaqti o''zgardi — ' || v_when,
                         'ru', 'SOLIHA COOKING: время брони изменено — ' || v_when),
      new.locale, new.id || ':changed:' || new.starts_at);
  end if;
  return null;
end;
$$;
create trigger reservations_notify after insert or update of status, starts_at on public.reservations
  for each row execute function private.on_reservation_change();

-- ---------------------------------------------------------------------------
-- Delivery assignment: courier must be active delivery staff of the business
-- ---------------------------------------------------------------------------
create or replace function private.check_courier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.staff_members s join public.orders o on o.business_id = s.business_id
     where o.id = new.order_id and s.user_id = new.courier_id and s.role = 'delivery' and s.is_active
  ) then
    perform private.err('INVALID_COURIER');
  end if;
  if (select fulfillment from public.orders where id = new.order_id) <> 'delivery' then
    perform private.err('NOT_A_DELIVERY_ORDER');
  end if;
  return new;
end;
$$;
create trigger delivery_assignments_check before insert or update of courier_id
  on public.delivery_assignments for each row execute function private.check_courier();

-- ---------------------------------------------------------------------------
-- Kitchen RPCs
-- ---------------------------------------------------------------------------
create or replace function public.kitchen_accept(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid := private.order_business(p_order_id);
begin
  if not private.has_role(v_business, array['super_admin','admin','order_manager','kitchen']::public.app_role[]) then
    perform private.err('FORBIDDEN');
  end if;
  update public.kitchen_tickets set accepted_by = (select auth.uid()), accepted_at = now()
   where order_id = p_order_id and accepted_at is null;
end;
$$;
revoke execute on function public.kitchen_accept(uuid) from public, anon;
grant execute on function public.kitchen_accept(uuid) to authenticated;

create or replace function public.kitchen_set_note(p_order_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid := private.order_business(p_order_id);
begin
  if not private.has_role(v_business, array['super_admin','admin','order_manager','kitchen']::public.app_role[]) then
    perform private.err('FORBIDDEN');
  end if;
  update public.kitchen_tickets set kitchen_note = nullif(left(trim(p_note), 1000), '') where order_id = p_order_id;
end;
$$;
revoke execute on function public.kitchen_set_note(uuid, text) from public, anon;
grant execute on function public.kitchen_set_note(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Dashboard statistics (real data only)
-- ---------------------------------------------------------------------------
create or replace function public.admin_dashboard_stats(p_business uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_today date;
  v_res jsonb;
begin
  if not private.can_manage_orders(p_business) then perform private.err('FORBIDDEN'); end if;
  select timezone into v_tz from public.businesses where id = p_business;
  v_today := (now() at time zone v_tz)::date;

  with o as (
    select *, (created_at at time zone v_tz)::date as d from public.orders where business_id = p_business
  )
  select jsonb_build_object(
    'total_orders', (select count(*) from o),
    'today_orders', (select count(*) from o where d = v_today),
    'pending_orders', (select count(*) from o where status in ('received','pending_confirmation')),
    'active_orders', (select count(*) from o where status in ('confirmed','preparing','ready','handed_to_courier','on_the_way')),
    'completed_orders', (select count(*) from o where status in ('delivered','picked_up')),
    'cancelled_orders', (select count(*) from o where status = 'cancelled'),
    'total_revenue', (select coalesce(sum(total), 0) from o where status <> 'cancelled'),
    'today_revenue', (select coalesce(sum(total), 0) from o where status <> 'cancelled' and d = v_today),
    'total_customers', (select count(*) from public.customers where business_id = p_business),
    'pending_custom_cakes', (select count(*) from public.custom_cake_requests
                              where business_id = p_business and status in ('new','under_review','waiting_customer')),
    'upcoming_reservations', (select count(*) from public.reservations
                               where business_id = p_business and starts_at >= now() and status in ('pending','confirmed')),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('date', g.d, 'orders', coalesce(x.n, 0), 'revenue', coalesce(x.r, 0)) order by g.d), '[]'::jsonb)
                from generate_series(v_today - 29, v_today, interval '1 day') g(d)
                left join (select d, count(*) n, sum(total) filter (where status <> 'cancelled') r from o group by d) x on x.d = g.d::date),
    'monthly', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(g.m, 'YYYY-MM'), 'orders', coalesce(x.n, 0), 'revenue', coalesce(x.r, 0)) order by g.m), '[]'::jsonb)
                from generate_series(date_trunc('month', v_today) - interval '11 months', date_trunc('month', v_today), interval '1 month') g(m)
                left join (select date_trunc('month', d) m, count(*) n, sum(total) filter (where status <> 'cancelled') r from o group by 1) x on x.m = g.m),
    'best_sellers', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (
                       select i.product_name as name, sum(i.quantity)::int as quantity, sum(i.line_total)::bigint as revenue
                         from public.order_items i join o on o.id = i.order_id
                        where o.status <> 'cancelled'
                        group by i.product_name order by 2 desc limit 5) t),
    'revenue_by_category', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (
                       select coalesce(c.name, '{"uz":"Boshqa","ru":"Другое"}'::jsonb) as name, sum(i.line_total)::bigint as revenue
                         from public.order_items i join o on o.id = i.order_id
                         left join public.products p on p.id = i.product_id
                         left join public.categories c on c.id = p.category_id
                        where o.status <> 'cancelled'
                        group by 1 order by 2 desc limit 8) t)
  ) into v_res;
  return v_res;
end;
$$;
revoke execute on function public.admin_dashboard_stats(uuid) from public, anon;
grant execute on function public.admin_dashboard_stats(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Remove every demonstration row (managers only)
-- ---------------------------------------------------------------------------
create or replace function public.purge_demo_data(p_business uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := '{}'::jsonb;
  n integer;
begin
  if not private.is_manager(p_business) then perform private.err('FORBIDDEN'); end if;
  delete from public.orders where business_id = p_business and is_demo; get diagnostics n = row_count; v := v || jsonb_build_object('orders', n);
  delete from public.custom_cake_requests where business_id = p_business and is_demo; get diagnostics n = row_count; v := v || jsonb_build_object('custom_cakes', n);
  delete from public.reservations where business_id = p_business and is_demo; get diagnostics n = row_count; v := v || jsonb_build_object('reservations', n);
  delete from public.reviews where business_id = p_business and is_demo; get diagnostics n = row_count; v := v || jsonb_build_object('reviews', n);
  delete from public.gallery_images where business_id = p_business and is_demo; get diagnostics n = row_count; v := v || jsonb_build_object('gallery', n);
  delete from public.promotions where business_id = p_business and is_demo;
  delete from public.products where business_id = p_business and is_demo; get diagnostics n = row_count; v := v || jsonb_build_object('products', n);
  delete from public.customers c where c.business_id = p_business and c.is_demo
     and not exists (select 1 from public.orders o where o.customer_id = c.id);
  return v;
end;
$$;
revoke execute on function public.purge_demo_data(uuid) from public, anon;
grant execute on function public.purge_demo_data(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime (Supabase): kitchen board, admin orders, notification center
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.kitchen_tickets, public.orders, public.notifications;
  end if;
end $$;
