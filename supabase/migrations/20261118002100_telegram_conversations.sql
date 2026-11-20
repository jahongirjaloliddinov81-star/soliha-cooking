-- =============================================================================
-- 2100 TELEGRAM CONVERSATIONS — state of multi-step chats in the bot
-- (custom-cake ordering). One row per Telegram user; expires after 2 hours.
-- Server-only: RLS on, no policies, no grants to anon/authenticated.
-- =============================================================================
create table public.telegram_conversations (
  business_id uuid not null references public.businesses (id) on delete cascade,
  tg_user_id  bigint not null,
  flow        text not null check (flow in ('cake')),
  state       jsonb not null,
  expires_at  timestamptz not null default now() + interval '2 hours',
  updated_at  timestamptz not null default now(),
  primary key (business_id, tg_user_id)
);
alter table public.telegram_conversations enable row level security;
revoke all on public.telegram_conversations from anon, authenticated;
