-- =============================================================================
-- 0200 BUSINESS SETTINGS, EDITABLE SITE CONTENT, BANNERS, GALLERY
-- =============================================================================

create table public.business_settings (
  business_id      uuid primary key references public.businesses (id) on delete cascade,
  -- Brand
  logo_url         text,
  tagline          jsonb check (private.is_i18n_text(tagline, false)),
  established_year smallint check (established_year between 1900 and 2100),
  -- Contact
  address          jsonb check (private.is_i18n_text(address, false)),
  phones           text[] not null default '{}',
  email            text,
  instagram_url    text,
  telegram_channel_url text,
  telegram_admin_username text,
  map_url          text,
  latitude         numeric(9, 6) check (latitude between -90 and 90),
  longitude        numeric(9, 6) check (longitude between -180 and 180),
  -- Opening hours: {"mon":{"open":"08:00","close":"22:00","closed":false}, ...}
  working_hours    jsonb not null default '{}'::jsonb,
  -- Languages
  enabled_locales  public.locale_code[] not null default '{uz,ru}',
  -- Ordering & delivery
  ordering_enabled        boolean not null default true,
  delivery_enabled        boolean not null default false,
  pickup_enabled          boolean not null default true,
  min_order_amount        bigint not null default 0 check (min_order_amount >= 0),
  free_delivery_threshold bigint check (free_delivery_threshold is null or free_delivery_threshold >= 0),
  default_prep_minutes    integer not null default 60 check (default_prep_minutes between 0 and 10080),
  delivery_hours          jsonb not null default '{}'::jsonb,
  -- Payments: only methods actually supported are listed. Online payment stays
  -- off until a real provider (Payme/Click/Uzum) is integrated.
  payment_cash_enabled    boolean not null default true,
  payment_card_on_delivery_enabled boolean not null default false,
  payment_online_enabled  boolean not null default false,
  tax_rate_percent        numeric(5, 2) not null default 0 check (tax_rate_percent between 0 and 100),
  prices_include_tax      boolean not null default true,
  -- Reservations
  reservations_enabled    boolean not null default true,
  table_selection_enabled boolean not null default false,
  reservation_slot_minutes integer not null default 30 check (reservation_slot_minutes in (15, 30, 60)),
  reservation_default_duration_minutes integer not null default 120 check (reservation_default_duration_minutes between 30 and 480),
  reservation_max_guests  integer not null default 20 check (reservation_max_guests between 1 and 200),
  -- Custom cakes
  custom_cakes_enabled    boolean not null default true,
  custom_cake_min_lead_hours integer not null default 24 check (custom_cake_min_lead_hours >= 0),
  -- Kitchen
  kitchen_urgent_minutes  integer not null default 60 check (kitchen_urgent_minutes > 0),
  -- Notifications (provider credentials live in server env vars, never here)
  telegram_notifications_enabled boolean not null default false,
  sms_notifications_enabled      boolean not null default false,
  -- Analytics (IDs only; scripts load only when set)
  google_analytics_id     text,
  updated_at       timestamptz not null default now()
);
create trigger business_settings_updated_at before update on public.business_settings
  for each row execute function private.set_updated_at();
create trigger business_settings_audit after update on public.business_settings
  for each row execute function private.audit_row_change();

-- Editable text blocks (homepage headings, slogans, about, footer, policies ...)
-- key examples: 'home.hero.title', 'home.hero.subtitle', 'about.body',
--               'footer.description', 'legal.privacy', 'legal.terms'
create table public.content_blocks (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  key         text not null check (key ~ '^[a-z0-9_.-]{2,80}$'),
  value       jsonb not null check (private.is_i18n_text(value, true)),
  updated_at  timestamptz not null default now(),
  unique (business_id, key)
);
create trigger content_blocks_updated_at before update on public.content_blocks
  for each row execute function private.set_updated_at();
create trigger content_blocks_audit after insert or update or delete on public.content_blocks
  for each row execute function private.audit_row_change();

-- Promotional banners / campaigns shown on the site
create table public.promotions (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title       jsonb not null check (private.is_i18n_text(title, true)),
  subtitle    jsonb check (private.is_i18n_text(subtitle, false)),
  image_path  text,
  link_url    text,
  placement   text not null default 'home_banner'
              check (placement in ('home_banner', 'home_hero', 'menu_top', 'announcement_bar')),
  sort_order  integer not null default 0,
  starts_at   timestamptz,
  ends_at     timestamptz,
  is_active   boolean not null default true,
  is_demo     boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index promotions_live_idx on public.promotions (business_id, placement, sort_order) where is_active;
create trigger promotions_updated_at before update on public.promotions
  for each row execute function private.set_updated_at();

-- Gallery
create table public.gallery_albums (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title       jsonb not null check (private.is_i18n_text(title, true)),
  slug        text not null check (slug ~ '^[a-z0-9-]{2,60}$'),
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (business_id, slug)
);

create table public.gallery_images (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  album_id     uuid references public.gallery_albums (id) on delete set null,
  storage_path text not null,
  caption      jsonb check (private.is_i18n_text(caption, false)),
  width        integer,
  height       integer,
  show_on_home boolean not null default false,
  sort_order   integer not null default 0,
  is_demo      boolean not null default false,
  created_at   timestamptz not null default now()
);
create index gallery_images_business_idx on public.gallery_images (business_id, sort_order);
create index gallery_images_album_idx on public.gallery_images (album_id);
create index gallery_images_home_idx on public.gallery_images (business_id, sort_order) where show_on_home;

-- RLS -------------------------------------------------------------------------
alter table public.business_settings enable row level security;
alter table public.content_blocks    enable row level security;
alter table public.promotions        enable row level security;
alter table public.gallery_albums    enable row level security;
alter table public.gallery_images    enable row level security;

create policy settings_public_read on public.business_settings
  for select to anon, authenticated using (true);
create policy settings_manager_update on public.business_settings
  for update to authenticated
  using ((select private.is_manager(business_id)))
  with check ((select private.is_manager(business_id)));

create policy content_public_read on public.content_blocks
  for select to anon, authenticated using (true);
create policy content_manager_write on public.content_blocks
  for all to authenticated
  using ((select private.is_manager(business_id)))
  with check ((select private.is_manager(business_id)));

create policy promotions_public_read on public.promotions
  for select to anon, authenticated
  using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
create policy promotions_manager_all on public.promotions
  for all to authenticated
  using ((select private.is_manager(business_id)))
  with check ((select private.is_manager(business_id)));

create policy albums_public_read on public.gallery_albums
  for select to anon, authenticated using (is_active);
create policy albums_manager_all on public.gallery_albums
  for all to authenticated
  using ((select private.is_manager(business_id)))
  with check ((select private.is_manager(business_id)));

create policy gallery_public_read on public.gallery_images
  for select to anon, authenticated using (true);
create policy gallery_manager_all on public.gallery_images
  for all to authenticated
  using ((select private.is_manager(business_id)))
  with check ((select private.is_manager(business_id)));
