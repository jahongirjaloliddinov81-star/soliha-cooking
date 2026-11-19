-- Customer profiles: username, birthday and "finished sign-up" marker.
-- New customers (phone + Telegram code, or Google) fill these in on /welcome.
alter table public.profiles
  add column username text,
  add column birth_date date,
  add column onboarded_at timestamptz;

alter table public.profiles
  add constraint profiles_username_format check (username is null or username ~ '^[a-z0-9][a-z0-9._]{2,29}$'),
  add constraint profiles_birth_date_range check (birth_date is null or birth_date >= date '1900-01-01');

create unique index profiles_username_key on public.profiles (username) where username is not null;

-- Existing people (staff, accounts made before this change) are not sent through sign-up again.
update public.profiles set onboarded_at = coalesce(onboarded_at, now()) where full_name is not null;
