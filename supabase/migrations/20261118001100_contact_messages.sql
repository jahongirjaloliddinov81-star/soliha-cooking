-- =============================================================================
-- 1100 CONTACT MESSAGES — "important customer messages" from the contact form.
-- Stored for staff, forwarded to Telegram admins (event 'contact.message').
-- =============================================================================
create table public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid references public.profiles (id) on delete set null,
  name        text not null check (length(name) between 1 and 120),
  phone       text not null check (phone ~ '^\+[0-9]{9,15}$'),
  message     text not null check (length(message) between 2 and 2000),
  locale      public.locale_code not null default 'uz',
  handled_at  timestamptz,
  handled_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index contact_messages_business_idx on public.contact_messages (business_id, created_at desc);
create index contact_messages_user_idx on public.contact_messages (user_id);
create index contact_messages_handled_by_idx on public.contact_messages (handled_by);

alter table public.contact_messages enable row level security;
create policy contact_staff_read on public.contact_messages
  for select to authenticated using ((select private.can_manage_orders(business_id)));
create policy contact_staff_update on public.contact_messages
  for update to authenticated
  using ((select private.can_manage_orders(business_id)))
  with check ((select private.can_manage_orders(business_id)));

create or replace function public.create_contact_message(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.contact_messages (business_id, user_id, name, phone, message, locale)
  values ((p->>'business_id')::uuid, nullif(p->>'user_id', '')::uuid, trim(p->>'name'), trim(p->>'phone'),
          trim(p->>'message'), coalesce(nullif(p->>'locale', ''), 'uz')::public.locale_code)
  returning id into v_id;
  perform private.enqueue_telegram((p->>'business_id')::uuid, 'contact.message', 'contact', v_id);
  return v_id;
end;
$$;
revoke execute on function public.create_contact_message(jsonb) from public, anon, authenticated;
grant execute on function public.create_contact_message(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Telegram webhook idempotency (server-only): returns false if the update
-- was already processed (Telegram may deliver the same update twice).
-- ---------------------------------------------------------------------------
create or replace function public.telegram_mark_update(p_update_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.telegram_processed_updates (update_id) values (p_update_id);
  delete from private.telegram_processed_updates where processed_at < now() - interval '7 days';
  return true;
exception when unique_violation then
  return false;
end;
$$;
revoke execute on function public.telegram_mark_update(bigint) from public, anon, authenticated;
grant execute on function public.telegram_mark_update(bigint) to service_role;

-- Outbox result reporting (server-only)
create or replace function public.outbox_report(p_id uuid, p_status public.outbox_status, p_error text, p_provider_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notification_outbox set
    status = p_status,
    last_error = left(p_error, 1000),
    provider_message_id = coalesce(p_provider_id, provider_message_id),
    sent_at = case when p_status = 'sent' then now() else sent_at end,
    next_attempt_at = case when p_status = 'failed'
                           then now() + make_interval(mins => least(power(2, attempts)::int, 240))
                           else next_attempt_at end
  where id = p_id;
$$;
revoke execute on function public.outbox_report(uuid, public.outbox_status, text, text) from public, anon, authenticated;
grant execute on function public.outbox_report(uuid, public.outbox_status, text, text) to service_role;
