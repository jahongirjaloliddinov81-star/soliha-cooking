-- Covering indexes for foreign keys flagged by the Supabase performance advisor
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id);
create index if not exists carts_user_idx on public.carts (user_id);
create index if not exists custom_cakes_quoted_by_idx on public.custom_cake_requests (quoted_by);
create index if not exists custom_cake_history_changed_by_idx on public.custom_cake_status_history (changed_by);
create index if not exists delivery_assignments_assigned_by_idx on public.delivery_assignments (assigned_by);
create index if not exists internal_notes_author_idx on public.internal_notes (author_id);
create index if not exists order_status_history_changed_by_idx on public.order_status_history (changed_by);
create index if not exists payments_recorded_by_idx on public.payments (recorded_by);
create index if not exists reviews_moderated_by_idx on public.reviews (moderated_by);
create index if not exists telegram_admin_chats_staff_idx on public.telegram_admin_chats (staff_user_id);
