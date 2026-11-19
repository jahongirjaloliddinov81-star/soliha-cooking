-- =============================================================================
-- 1700 KITCHEN & COURIER TELEGRAM
--  * kitchen.order  — when an order is confirmed, chats subscribed to this event
--                     (kitchen staff, kitchen group) get a privacy-safe ticket:
--                     items, due time, notes. No phone, address or money.
--  * delivery.assigned — when a courier is assigned (or re-assigned), that
--                     courier's own linked Telegram gets the delivery card.
-- Both go through the existing outbox (dedupe, retry, delivery log).
-- =============================================================================

create or replace function private.on_order_confirmed_kitchen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid;
begin
  if new.to_status <> 'confirmed' then return null; end if;
  select business_id into v_business from public.orders where id = new.order_id;
  perform private.enqueue_telegram(v_business, 'kitchen.order', 'kitchen', new.order_id);
  return null;
end;
$$;
create trigger order_status_kitchen_telegram after insert on public.order_status_history
  for each row execute function private.on_order_confirmed_kitchen();

create or replace function private.on_delivery_assigned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid;
begin
  if tg_op = 'UPDATE' and new.courier_id is not distinct from old.courier_id and new.assigned_at is not distinct from old.assigned_at then
    return null;
  end if;
  select business_id into v_business from public.orders where id = new.order_id;
  if not coalesce((select telegram_notifications_enabled from public.business_settings where business_id = v_business), false) then
    return null;
  end if;
  insert into public.notification_outbox (business_id, event, channel, recipient, payload, dedupe_key)
  select v_business, 'delivery.assigned', 'telegram', a.chat_id::text,
         jsonb_build_object('entity', 'delivery', 'id', new.order_id, 'account', a.id),
         'dlv:' || new.order_id || ':' || new.courier_id || ':' || extract(epoch from new.assigned_at)::bigint
    from public.telegram_accounts a
   where a.business_id = v_business and a.user_id = new.courier_id and a.blocked_at is null
  on conflict (dedupe_key) do nothing;
  return null;
end;
$$;
create trigger delivery_assignments_telegram after insert or update of courier_id, assigned_at on public.delivery_assignments
  for each row execute function private.on_delivery_assigned();
