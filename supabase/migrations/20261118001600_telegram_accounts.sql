-- =============================================================================
-- 1600 TELEGRAM ACCOUNTS — one identity for the website and the Telegram bot.
--
--  telegram_accounts      every person who opened the bot (language, notification
--                         preferences) and, once verified, the website profile it
--                         belongs to. Linking is only done through a verified
--                         phone (shared Telegram contact / login code) or a
--                         one-time token created by the signed-in website user.
--  telegram_link_tokens   one-time deep-link tokens: customer link, staff link,
--                         admin group link. Staff and groups are connected with
--                         these tokens, so nobody types chat IDs any more.
--
-- Chat IDs stay server-side: both tables are service-role only.
-- Customers receive Telegram copies of their in-app notifications (order,
-- reservation, custom cake updates) through the existing outbox.
-- =============================================================================

create table public.telegram_accounts (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  tg_user_id       bigint not null,
  chat_id          bigint not null,
  user_id          uuid references public.profiles (id) on delete cascade,
  username         text check (username is null or length(username) <= 64),
  first_name       text check (first_name is null or length(first_name) <= 128),
  language         public.locale_code not null default 'uz',
  notify_orders    boolean not null default true,
  notify_marketing boolean not null default false,
  blocked_at       timestamptz,
  linked_at        timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (business_id, tg_user_id)
);
create unique index telegram_accounts_user_key on public.telegram_accounts (business_id, user_id) where user_id is not null;
create index telegram_accounts_user_idx on public.telegram_accounts (user_id);
create trigger telegram_accounts_updated_at before update on public.telegram_accounts
  for each row execute function private.set_updated_at();

create table public.telegram_link_tokens (
  token       text primary key check (length(token) between 16 and 64),
  business_id uuid not null references public.businesses (id) on delete cascade,
  purpose     text not null check (purpose in ('customer', 'staff', 'group')),
  user_id     uuid references public.profiles (id) on delete cascade,
  created_by  uuid references public.profiles (id) on delete set null,
  expires_at  timestamptz not null default now() + interval '30 minutes',
  used_at     timestamptz,
  created_at  timestamptz not null default now(),
  check (purpose = 'group' or user_id is not null)
);
create index telegram_link_tokens_business_idx on public.telegram_link_tokens (business_id);
create index telegram_link_tokens_user_idx on public.telegram_link_tokens (user_id);
create index telegram_link_tokens_created_by_idx on public.telegram_link_tokens (created_by);

alter table public.telegram_accounts    enable row level security;
alter table public.telegram_link_tokens enable row level security;
revoke all on public.telegram_accounts    from anon, authenticated;
revoke all on public.telegram_link_tokens from anon, authenticated;

-- Link a Telegram user to a website profile (atomic; a profile has one Telegram, a Telegram one profile).
create or replace function public.link_telegram_account(
  p_business uuid, p_tg_user bigint, p_chat bigint, p_user uuid,
  p_username text default null, p_first_name text default null, p_language public.locale_code default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  -- The profile was linked to another Telegram before: move it.
  update public.telegram_accounts set user_id = null, linked_at = null
   where business_id = p_business and user_id = p_user and tg_user_id <> p_tg_user;
  insert into public.telegram_accounts (business_id, tg_user_id, chat_id, user_id, username, first_name, language, linked_at)
  values (p_business, p_tg_user, p_chat, p_user, left(p_username, 64), left(p_first_name, 128), coalesce(p_language, 'uz'), now())
  on conflict (business_id, tg_user_id) do update set
    chat_id = excluded.chat_id,
    user_id = excluded.user_id,
    username = coalesce(excluded.username, public.telegram_accounts.username),
    first_name = coalesce(excluded.first_name, public.telegram_accounts.first_name),
    language = coalesce(p_language, public.telegram_accounts.language),
    blocked_at = null,
    linked_at = case when public.telegram_accounts.user_id is distinct from excluded.user_id then now() else public.telegram_accounts.linked_at end
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.link_telegram_account(uuid, bigint, bigint, uuid, text, text, public.locale_code) from public, anon, authenticated;
grant execute on function public.link_telegram_account(uuid, bigint, bigint, uuid, text, text, public.locale_code) to service_role;

-- In-app notifications now also go to the customer's Telegram when linked and opted in.
create or replace function private.notify_user(p_business uuid, p_user uuid, p_event text, p_text jsonb, p_link text, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_user is null or p_text is null then return; end if;
  insert into public.notifications (business_id, user_id, event, title, body, link, data)
  values (p_business, p_user, p_event, p_text->'title', p_text->'body', p_link, coalesce(p_data, '{}'::jsonb))
  returning id into v_id;

  if coalesce((select telegram_notifications_enabled from public.business_settings where business_id = p_business), false) then
    insert into public.notification_outbox (business_id, event, channel, recipient, payload, dedupe_key)
    select p_business, p_event, 'telegram', a.chat_id::text,
           jsonb_build_object('entity', 'customer', 'title', p_text->'title', 'body', p_text->'body',
                              'link', p_link, 'locale', a.language, 'account', a.id),
           'tgu:' || v_id
      from public.telegram_accounts a
     where a.business_id = p_business and a.user_id = p_user and a.notify_orders and a.blocked_at is null
    on conflict (dedupe_key) do nothing;
  end if;
end;
$$;
