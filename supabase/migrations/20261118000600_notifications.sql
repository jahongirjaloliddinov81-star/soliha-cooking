-- =============================================================================
-- 0600 NOTIFICATIONS — in-app notification center, configurable templates,
-- Telegram admin chats, delivery outbox (retry + dedupe + delivery status),
-- processed Telegram updates (idempotent webhook), rate limiting.
--
-- Pattern: business events write rows to notification_outbox inside the same
-- transaction as the order. A server worker sends them and records the result.
-- If Telegram is down, the order is still saved and the message is retried.
-- A message is only marked 'sent' after the provider confirms it.
-- =============================================================================

create type public.notification_channel as enum ('in_app', 'telegram', 'sms', 'email');
create type public.outbox_status as enum ('pending', 'sending', 'sent', 'failed', 'skipped');

-- Event keys used across the system
--   order.received, order.confirmed, order.preparing, order.ready,
--   order.out_for_delivery, order.delivered, order.picked_up, order.cancelled,
--   reservation.received, reservation.confirmed, reservation.changed, reservation.rejected,
--   custom_cake.received, custom_cake.under_review, custom_cake.quoted,
--   custom_cake.accepted, custom_cake.in_production, custom_cake.ready,
--   custom_cake.delivered, contact.message

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  event       text not null,
  title       jsonb not null check (private.is_i18n_text(title, true)),
  body        jsonb check (private.is_i18n_text(body, false)),
  link        text,
  data        jsonb not null default '{}'::jsonb,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_business_idx on public.notifications (business_id);

create table public.notification_templates (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  event       text not null,
  channel     public.notification_channel not null,
  locale      public.locale_code not null,
  -- Mustache-style placeholders: {{order_number}}, {{customer_name}}, {{total}} ...
  title       text,
  body        text not null check (length(body) between 1 and 4000),
  is_active   boolean not null default true,
  updated_at  timestamptz not null default now(),
  unique (business_id, event, channel, locale)
);
create trigger notification_templates_updated_at before update on public.notification_templates
  for each row execute function private.set_updated_at();

-- Telegram chats authorised to receive admin notifications and press buttons
create table public.telegram_admin_chats (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  chat_id     bigint not null,
  label       text,
  -- Optional link to a staff member: their role limits which buttons work
  staff_user_id uuid references public.profiles (id) on delete set null,
  events      text[] not null default '{order.received,order.cancelled,custom_cake.received,reservation.received,contact.message}',
  can_change_status boolean not null default true,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (business_id, chat_id)
);
create trigger telegram_admin_chats_audit after insert or update or delete on public.telegram_admin_chats
  for each row execute function private.audit_row_change();

create table public.notification_outbox (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references public.businesses (id) on delete cascade,
  event               text not null,
  channel             public.notification_channel not null,
  recipient           text not null,      -- telegram chat_id, phone, email, user_id
  payload             jsonb not null,     -- rendered text + buttons, or data to render
  -- Same event for same recipient is never sent twice
  dedupe_key          text not null unique,
  status              public.outbox_status not null default 'pending',
  attempts            integer not null default 0,
  next_attempt_at     timestamptz not null default now(),
  last_error          text,
  provider_message_id text,
  sent_at             timestamptz,
  created_at          timestamptz not null default now()
);
create index outbox_due_idx on public.notification_outbox (next_attempt_at) where status in ('pending', 'failed');
create index outbox_business_idx on public.notification_outbox (business_id, created_at desc);

-- Worker claims a batch safely (multiple workers never send the same row)
create or replace function public.claim_outbox_batch(p_limit integer default 20)
returns setof public.notification_outbox
language sql
security definer
set search_path = ''
as $$
  update public.notification_outbox o
     set status = 'sending', attempts = o.attempts + 1
   where o.id in (
     select id from public.notification_outbox
      where status in ('pending', 'failed') and next_attempt_at <= now() and attempts < 8
      order by next_attempt_at
      limit p_limit
      for update skip locked)
  returning o.*;
$$;
revoke execute on function public.claim_outbox_batch(integer) from public, anon, authenticated;
grant execute on function public.claim_outbox_batch(integer) to service_role;

-- Idempotency for Telegram webhook updates (Telegram may redeliver)
create table private.telegram_processed_updates (
  update_id    bigint primary key,
  processed_at timestamptz not null default now()
);

-- Fixed-window rate limiter for sensitive endpoints (checkout, forms, login)
create table private.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  hits         integer not null default 0,
  primary key (key, window_start)
);

create or replace function public.hit_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns boolean     -- true = allowed, false = limited
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  insert into private.rate_limits (key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = private.rate_limits.hits + 1
  returning hits into v_hits;
  -- opportunistic cleanup
  if random() < 0.01 then
    delete from private.rate_limits where window_start < now() - interval '1 day';
  end if;
  return v_hits <= p_max;
end;
$$;
revoke execute on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;

-- RLS -------------------------------------------------------------------------
alter table public.notifications          enable row level security;
alter table public.notification_templates enable row level security;
alter table public.telegram_admin_chats   enable row level security;
alter table public.notification_outbox    enable row level security;
alter table private.telegram_processed_updates enable row level security;
alter table private.rate_limits           enable row level security;

create policy notifications_own_read on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
-- Users may only mark their own notifications as read
create policy notifications_own_update on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy templates_manager_all on public.notification_templates
  for all to authenticated
  using ((select private.is_manager(business_id)))
  with check ((select private.is_manager(business_id)));

create policy telegram_chats_manager_all on public.telegram_admin_chats
  for all to authenticated
  using ((select private.is_manager(business_id)))
  with check ((select private.is_manager(business_id)));

create policy outbox_manager_read on public.notification_outbox
  for select to authenticated using ((select private.is_manager(business_id)));

-- Column-level restriction: customers can only flip read_at
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
