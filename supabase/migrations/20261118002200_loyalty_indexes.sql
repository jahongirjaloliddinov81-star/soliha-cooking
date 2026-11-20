-- 2200 Indexes for loyalty_ledger foreign keys (Supabase performance advisor). Additive only.
create index if not exists loyalty_ledger_user_idx on public.loyalty_ledger (user_id);
create index if not exists loyalty_ledger_created_by_idx on public.loyalty_ledger (created_by);
