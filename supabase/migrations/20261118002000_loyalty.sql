-- =============================================================================
-- 2000 LOYALTY PROGRAMME (bonus points)
-- Additive. OFF by default: nothing is earned or redeemed until a manager
-- sets the rules and turns it on (Admin → Loyalty).
--   * earn: when an order is completed (delivered / picked up), the signed-in
--     customer earns earn_percent % of the goods value as points
--   * redeem: at checkout, up to max_redeem_percent % of the goods value,
--     only when the balance is at least min_redeem_points
--   * birthday bonus (once a year), inactivity expiry (optional)
-- The balance is the sum of an append-only ledger; only SECURITY DEFINER
-- functions write to it.
-- =============================================================================

create table public.loyalty_settings (
  business_id        uuid primary key references public.businesses (id) on delete cascade,
  enabled            boolean not null default false,
  earn_percent       numeric(5, 2) not null default 3 check (earn_percent >= 0 and earn_percent <= 50),
  point_value_uzs    integer not null default 1 check (point_value_uzs between 1 and 1000),
  min_redeem_points  integer not null default 10000 check (min_redeem_points >= 0),
  max_redeem_percent integer not null default 30 check (max_redeem_percent between 0 and 100),
  birthday_bonus     integer not null default 0 check (birthday_bonus between 0 and 10000000),
  expire_after_days  integer check (expire_after_days is null or expire_after_days between 30 and 3650),
  rules_note         jsonb check (private.is_i18n_text(rules_note, false)),
  updated_at         timestamptz not null default now()
);
create trigger loyalty_settings_updated_at before update on public.loyalty_settings
  for each row execute function private.set_updated_at();
insert into public.loyalty_settings (business_id) select id from public.businesses on conflict do nothing;

create type public.loyalty_kind as enum ('earn', 'redeem', 'refund', 'reverse', 'birthday', 'adjust', 'expire');

create table public.loyalty_ledger (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  order_id    uuid references public.orders (id) on delete set null,
  kind        public.loyalty_kind not null,
  points      integer not null check (points <> 0),
  note        text check (note is null or length(note) <= 300),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index loyalty_ledger_user_idx on public.loyalty_ledger (business_id, user_id, created_at desc);
create index loyalty_ledger_order_idx on public.loyalty_ledger (order_id);
-- one earn / redeem / refund / reverse per order
create unique index loyalty_ledger_order_kind on public.loyalty_ledger (order_id, kind)
  where order_id is not null and kind in ('earn', 'redeem', 'refund', 'reverse');
-- one birthday bonus per user per year
create unique index loyalty_ledger_birthday on public.loyalty_ledger (business_id, user_id, (extract(year from created_at at time zone 'Asia/Tashkent')))
  where kind = 'birthday';

alter table public.orders
  add column loyalty_points_used integer not null default 0 check (loyalty_points_used >= 0),
  add column loyalty_discount    bigint  not null default 0 check (loyalty_discount >= 0);

alter table public.loyalty_settings enable row level security;
alter table public.loyalty_ledger enable row level security;
create policy loyalty_settings_read on public.loyalty_settings for select to anon, authenticated using (true);
create policy loyalty_settings_manage on public.loyalty_settings for update to authenticated
  using ((select private.is_manager(business_id))) with check ((select private.is_manager(business_id)));
create policy loyalty_ledger_own on public.loyalty_ledger for select to authenticated
  using (user_id = (select auth.uid()) or (select private.can_manage_orders(business_id)));

-- Balance -----------------------------------------------------------------------
create or replace function private.loyalty_balance(p_business uuid, p_user uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(points), 0)::integer from public.loyalty_ledger where business_id = p_business and user_id = p_user;
$$;

create or replace function public.my_loyalty(p_business uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('balance', private.loyalty_balance(p_business, (select auth.uid())));
$$;
revoke execute on function public.my_loyalty(uuid) from public, anon;
grant execute on function public.my_loyalty(uuid) to authenticated;

-- How many points this order may use (no side effects) ---------------------------
create or replace function public.loyalty_quote(p_business uuid, p_user uuid, p_goods bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s public.loyalty_settings%rowtype;
  v_bal integer;
  v_cap bigint;
  v_pts integer := 0;
begin
  select * into s from public.loyalty_settings where business_id = p_business;
  if not found or not s.enabled or p_user is null then
    return jsonb_build_object('enabled', coalesce(s.enabled, false), 'balance', 0, 'points', 0, 'amount', 0);
  end if;
  v_bal := private.loyalty_balance(p_business, p_user);
  if v_bal >= greatest(s.min_redeem_points, 1) and p_goods > 0 then
    v_cap := floor(p_goods * s.max_redeem_percent / 100.0)::bigint;
    v_pts := least(v_bal::bigint, floor(v_cap / s.point_value_uzs)::bigint)::integer;
  end if;
  return jsonb_build_object('enabled', true, 'balance', v_bal, 'points', v_pts, 'amount', v_pts::bigint * s.point_value_uzs,
                            'min_redeem', s.min_redeem_points, 'earn_percent', s.earn_percent, 'point_value', s.point_value_uzs);
end;
$$;
revoke execute on function public.loyalty_quote(uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function public.loyalty_quote(uuid, uuid, bigint) to service_role;

-- Place an order, optionally paying part of it with points (atomic) -------------
create or replace function public.place_order_with_points(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_res      jsonb;
  v_order    public.orders%rowtype;
  v_business uuid := (p->>'business_id')::uuid;
  v_user     uuid := nullif(p->>'user_id', '')::uuid;
  v_q        jsonb;
  v_pts      integer;
  v_amt      bigint;
begin
  v_res := public.place_order(p - 'use_points');
  if not coalesce((p->>'use_points')::boolean, false) or v_user is null then
    return v_res;
  end if;

  -- serialise concurrent redemptions of the same customer
  perform pg_advisory_xact_lock(hashtextextended('loyalty:' || v_user::text, 0));
  select * into v_order from public.orders where id = (v_res->>'order_id')::uuid for update;
  v_q := public.loyalty_quote(v_business, v_user, v_order.subtotal - v_order.discount_amount);
  v_pts := (v_q->>'points')::integer;
  v_amt := (v_q->>'amount')::bigint;
  if v_pts <= 0 then return v_res; end if;

  update public.orders
     set discount_amount = discount_amount + v_amt, loyalty_discount = v_amt, loyalty_points_used = v_pts,
         total = total - v_amt
   where id = v_order.id;
  update public.customers set total_spent = greatest(total_spent - v_amt, 0) where id = v_order.customer_id;
  insert into public.loyalty_ledger (business_id, user_id, order_id, kind, points, note)
  values (v_business, v_user, v_order.id, 'redeem', -v_pts, v_order.order_number);

  return v_res || jsonb_build_object('total', v_order.total - v_amt, 'loyalty_points_used', v_pts, 'loyalty_discount', v_amt);
end;
$$;
revoke execute on function public.place_order_with_points(jsonb) from public, anon, authenticated;
grant execute on function public.place_order_with_points(jsonb) to service_role;

-- Earn on completion, give back on cancellation ---------------------------------
create or replace function private.on_order_loyalty()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  o public.orders%rowtype;
  s public.loyalty_settings%rowtype;
  v_pts integer;
begin
  select * into o from public.orders where id = new.order_id;
  if o.user_id is null or o.is_demo then return new; end if;
  select * into s from public.loyalty_settings where business_id = o.business_id;

  if new.to_status in ('delivered', 'picked_up') and found and s.enabled and s.earn_percent > 0 then
    v_pts := floor((o.subtotal - o.discount_amount) * s.earn_percent / 100.0 / s.point_value_uzs)::integer;
    if v_pts > 0 then
      insert into public.loyalty_ledger (business_id, user_id, order_id, kind, points, note)
      values (o.business_id, o.user_id, o.id, 'earn', v_pts, o.order_number)
      on conflict do nothing;
      if found then
        perform private.notify_user(o.business_id, o.user_id, 'loyalty.earned',
          jsonb_build_object(
            'title', jsonb_build_object('uz', '🎁 +' || v_pts || ' bonus ball', 'ru', '🎁 +' || v_pts || ' бонусных баллов'),
            'body',  jsonb_build_object('uz', 'Buyurtma ' || o.order_number || ' uchun ballar hisobingizga qo''shildi.',
                                        'ru', 'Баллы за заказ ' || o.order_number || ' начислены на ваш счёт.')),
          '/account/loyalty', jsonb_build_object('order_id', o.id));
      end if;
    end if;
  elsif new.to_status = 'cancelled' then
    -- points spent on a cancelled order go back
    insert into public.loyalty_ledger (business_id, user_id, order_id, kind, points, note)
    select o.business_id, o.user_id, o.id, 'refund', -l.points, o.order_number
      from public.loyalty_ledger l where l.order_id = o.id and l.kind = 'redeem'
    on conflict do nothing;
    -- points earned on an order cancelled afterwards are taken back
    insert into public.loyalty_ledger (business_id, user_id, order_id, kind, points, note)
    select o.business_id, o.user_id, o.id, 'reverse', -l.points, o.order_number
      from public.loyalty_ledger l where l.order_id = o.id and l.kind = 'earn'
    on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger order_status_loyalty after insert on public.order_status_history
  for each row execute function private.on_order_loyalty();

-- Manual adjustment by staff (reason required) ------------------------------------
create or replace function public.adjust_loyalty(p_business uuid, p_user uuid, p_points integer, p_note text)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_manager(p_business) then perform private.err('FORBIDDEN'); end if;
  if p_points = 0 or abs(p_points) > 10000000 or length(trim(coalesce(p_note, ''))) < 3 then perform private.err('VALIDATION'); end if;
  if private.loyalty_balance(p_business, p_user) + p_points < 0 then perform private.err('VALIDATION'); end if;
  insert into public.loyalty_ledger (business_id, user_id, kind, points, note, created_by)
  values (p_business, p_user, 'adjust', p_points, trim(p_note), (select auth.uid()));
  return private.loyalty_balance(p_business, p_user);
end;
$$;
revoke execute on function public.adjust_loyalty(uuid, uuid, integer, text) from public, anon;
grant execute on function public.adjust_loyalty(uuid, uuid, integer, text) to authenticated;

-- Daily job: birthday bonus + inactivity expiry ---------------------------------
create or replace function public.loyalty_daily(p_business uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.loyalty_settings%rowtype;
  v_today date := (now() at time zone 'Asia/Tashkent')::date;
  v_bday integer := 0;
  v_exp integer := 0;
  r record;
begin
  select * into s from public.loyalty_settings where business_id = p_business;
  if not found or not s.enabled then return jsonb_build_object('skipped', true); end if;

  if s.birthday_bonus > 0 then
    for r in
      select p.id from public.profiles p
       where p.birth_date is not null and p.onboarded_at is not null
         and extract(month from p.birth_date) = extract(month from v_today)
         and extract(day from p.birth_date) = extract(day from v_today)
    loop
      insert into public.loyalty_ledger (business_id, user_id, kind, points, note)
      values (p_business, r.id, 'birthday', s.birthday_bonus, extract(year from v_today)::text)
      on conflict do nothing;
      if found then
        v_bday := v_bday + 1;
        perform private.notify_user(p_business, r.id, 'loyalty.birthday',
          jsonb_build_object(
            'title', jsonb_build_object('uz', '🎂 Tug''ilgan kuningiz bilan!', 'ru', '🎂 С днём рождения!'),
            'body',  jsonb_build_object('uz', 'Sizga sovg''a: ' || s.birthday_bonus || ' bonus ball.',
                                        'ru', 'Вам подарок: ' || s.birthday_bonus || ' бонусных баллов.')),
          '/account/loyalty', '{}'::jsonb);
      end if;
    end loop;
  end if;

  if s.expire_after_days is not null then
    for r in
      select l.user_id, sum(l.points)::integer bal from public.loyalty_ledger l
       where l.business_id = p_business
       group by l.user_id
      having sum(l.points) > 0 and max(l.created_at) < now() - make_interval(days => s.expire_after_days)
    loop
      insert into public.loyalty_ledger (business_id, user_id, kind, points, note)
      values (p_business, r.user_id, 'expire', -r.bal, 'inactive ' || s.expire_after_days || 'd');
      v_exp := v_exp + 1;
    end loop;
  end if;
  return jsonb_build_object('birthday', v_bday, 'expired', v_exp);
end;
$$;
revoke execute on function public.loyalty_daily(uuid) from public, anon, authenticated;
grant execute on function public.loyalty_daily(uuid) to service_role;
