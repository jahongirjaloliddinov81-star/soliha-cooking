-- =============================================================================
-- 1400 PHONE LOGIN WITH TELEGRAM CODES
-- Customers sign in with their phone number; a one-time code is delivered in
-- Telegram (our bot after the person shares their own contact, or the official
-- Telegram Gateway when configured). No customer passwords exist.
-- Both tables are server-only: RLS on, no policies, no grants to API roles.
-- =============================================================================

-- Phone number ↔ Telegram account, proven by a shared contact (contact.user_id = sender).
create table public.telegram_phone_links (
  phone        text primary key check (phone ~ '^\+[0-9]{9,15}$'),
  chat_id      bigint not null,
  tg_user_id   bigint not null,
  linked_at    timestamptz not null default now()
);
create index telegram_phone_links_chat_idx on public.telegram_phone_links (chat_id);

create table public.phone_login_requests (
  id          uuid primary key default gen_random_uuid(),
  phone       text not null check (phone ~ '^\+[0-9]{9,15}$'),
  token       text not null unique,          -- used in the bot deep link (t.me/bot?start=L<token>)
  chat_id     bigint,                        -- set when the person opens the bot
  code_hash   text,                          -- HMAC of the 6-digit code, set when the code is sent
  code_sent_at timestamptz,
  attempts    int not null default 0,
  used_at     timestamptz,
  expires_at  timestamptz not null default now() + interval '15 minutes',
  created_at  timestamptz not null default now()
);
create index phone_login_requests_phone_idx on public.phone_login_requests (phone, created_at desc);
create index phone_login_requests_chat_idx on public.phone_login_requests (chat_id, created_at desc);

alter table public.telegram_phone_links enable row level security;
alter table public.phone_login_requests enable row level security;
revoke all on public.telegram_phone_links from anon, authenticated;
revoke all on public.phone_login_requests from anon, authenticated;
