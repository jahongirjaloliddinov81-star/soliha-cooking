-- =============================================================================
-- 0300 CATALOG — categories, products, images, variants (sizes/weights),
-- favorites, reviews. Also powers the café menu (show_in_cafe_menu).
-- =============================================================================

create table public.categories (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  slug         text not null check (slug ~ '^[a-z0-9-]{2,80}$'),
  name         jsonb not null check (private.is_i18n_text(name, true)),
  description  jsonb check (private.is_i18n_text(description, false)),
  image_path   text,
  sort_order   integer not null default 0,
  is_active    boolean not null default true,
  show_in_shop boolean not null default true,
  show_in_cafe_menu boolean not null default false,
  is_demo      boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (business_id, slug)
);
create index categories_listing_idx on public.categories (business_id, sort_order) where is_active;
create trigger categories_updated_at before update on public.categories
  for each row execute function private.set_updated_at();
create trigger categories_audit after insert or update or delete on public.categories
  for each row execute function private.audit_row_change();

create table public.products (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  category_id      uuid references public.categories (id) on delete set null,
  slug             text not null check (slug ~ '^[a-z0-9-]{2,120}$'),
  name             jsonb not null check (private.is_i18n_text(name, true)),
  short_description jsonb check (private.is_i18n_text(short_description, false)),
  description      jsonb check (private.is_i18n_text(description, false)),
  -- Base price (used when the product has no variants). Whole UZS.
  price            bigint not null check (price >= 0),
  discount_price   bigint check (discount_price is null or (discount_price >= 0 and discount_price < price)),
  -- Optional attributes (all nullable — not every product needs them)
  weight_grams     integer check (weight_grams is null or weight_grams > 0),
  portions         integer check (portions is null or portions > 0),
  ingredients      jsonb check (private.is_i18n_text(ingredients, false)),
  allergens        text[] not null default '{}',   -- codes: gluten, milk, eggs, nuts, peanuts, soy, sesame ...
  storage_info     jsonb check (private.is_i18n_text(storage_info, false)),
  prep_time_minutes integer check (prep_time_minutes is null or prep_time_minutes >= 0),
  tags             text[] not null default '{}',
  -- Availability & stock
  is_available     boolean not null default true,
  track_stock      boolean not null default false,
  stock_quantity   integer check (stock_quantity is null or stock_quantity >= 0),
  -- Merchandising
  is_featured      boolean not null default false,
  is_new           boolean not null default false,
  is_active        boolean not null default true,     -- hidden entirely when false
  is_orderable_online boolean not null default true,
  show_in_cafe_menu boolean not null default false,
  sort_order       integer not null default 0,
  -- Denormalised review stats (maintained by trigger from approved reviews)
  rating_avg       numeric(3, 2),
  rating_count     integer not null default 0,
  -- Denormalised sales counter for "popular" sorting (maintained in phase 3)
  sold_count       integer not null default 0,
  is_demo          boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (business_id, slug),
  check (not track_stock or stock_quantity is not null)
);
create index products_category_idx on public.products (category_id);
create index products_listing_idx on public.products (business_id, sort_order) where is_active;
create index products_featured_idx on public.products (business_id) where is_active and is_featured;
create index products_price_idx on public.products (business_id, price) where is_active;
create index products_name_uz_trgm on public.products using gin ((name->>'uz') extensions.gin_trgm_ops);
create index products_name_ru_trgm on public.products using gin ((name->>'ru') extensions.gin_trgm_ops);
create index products_tags_idx on public.products using gin (tags);
create trigger products_updated_at before update on public.products
  for each row execute function private.set_updated_at();
create trigger products_audit after insert or update or delete on public.products
  for each row execute function private.audit_row_change();

-- Category must belong to the same business as the product.
create or replace function private.check_product_category_business()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = new.category_id and c.business_id = new.business_id
  ) then
    raise exception 'Category belongs to a different business' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger products_category_business before insert or update of category_id, business_id
  on public.products for each row execute function private.check_product_category_business();

create table public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  storage_path text not null,
  alt          jsonb check (private.is_i18n_text(alt, false)),
  width        integer,
  height       integer,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);

-- Sizes / weights with their own price, e.g. "1 kg", "2 kg", "8 portions".
create table public.product_variants (
  id            uuid primary key default gen_random_uuid(),
  product_id    uuid not null references public.products (id) on delete cascade,
  name          jsonb not null check (private.is_i18n_text(name, true)),
  weight_grams  integer check (weight_grams is null or weight_grams > 0),
  portions      integer check (portions is null or portions > 0),
  price         bigint not null check (price >= 0),
  discount_price bigint check (discount_price is null or (discount_price >= 0 and discount_price < price)),
  is_available  boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index product_variants_product_idx on public.product_variants (product_id, sort_order);
create trigger product_variants_updated_at before update on public.product_variants
  for each row execute function private.set_updated_at();
create trigger product_variants_audit after insert or update or delete on public.product_variants
  for each row execute function private.audit_row_change();

-- Helper: business of a product (for child-table policies)
create or replace function private.product_business(p_product uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select business_id from public.products where id = p_product;
$$;
grant execute on function private.product_business(uuid) to anon, authenticated, service_role;

create table public.favorites (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
create index favorites_product_idx on public.favorites (product_id);

create type public.review_status as enum ('pending', 'approved', 'rejected');

create table public.reviews (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id  uuid references public.products (id) on delete set null,
  user_id     uuid references public.profiles (id) on delete set null,
  author_name text not null check (length(author_name) between 1 and 80),
  rating      smallint not null check (rating between 1 and 5),
  body        text check (body is null or length(body) <= 2000),
  locale      public.locale_code not null default 'uz',
  status      public.review_status not null default 'pending',
  moderated_by uuid references public.profiles (id) on delete set null,
  moderated_at timestamptz,
  is_demo     boolean not null default false,  -- sample reviews are labelled on the site
  created_at  timestamptz not null default now()
);
create index reviews_business_status_idx on public.reviews (business_id, status, created_at desc);
create index reviews_product_idx on public.reviews (product_id) where status = 'approved';
create index reviews_user_idx on public.reviews (user_id);

create or replace function private.refresh_product_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product uuid;
begin
  foreach v_product in array array[
    case when tg_op <> 'INSERT' then old.product_id end,
    case when tg_op <> 'DELETE' then new.product_id end
  ] loop
    continue when v_product is null;
    update public.products p
       set rating_avg = s.avg, rating_count = s.cnt
      from (
        select round(avg(rating)::numeric, 2) as avg, count(*)::int as cnt
        from public.reviews
        where product_id = v_product and status = 'approved'
      ) s
     where p.id = v_product;
  end loop;
  return null;
end;
$$;
create trigger reviews_rating after insert or update of status, rating, product_id or delete
  on public.reviews for each row execute function private.refresh_product_rating();

-- RLS -------------------------------------------------------------------------
alter table public.categories       enable row level security;
alter table public.products         enable row level security;
alter table public.product_images   enable row level security;
alter table public.product_variants enable row level security;
alter table public.favorites        enable row level security;
alter table public.reviews          enable row level security;

create policy categories_public_read on public.categories
  for select to anon, authenticated using (is_active);
create policy categories_staff_read on public.categories
  for select to authenticated using ((select private.is_staff(business_id)));
create policy categories_manager_write on public.categories
  for all to authenticated
  using ((select private.is_manager(business_id)))
  with check ((select private.is_manager(business_id)));

create policy products_public_read on public.products
  for select to anon, authenticated using (is_active);
create policy products_staff_read on public.products
  for select to authenticated using ((select private.is_staff(business_id)));
create policy products_manager_write on public.products
  for all to authenticated
  using ((select private.is_manager(business_id)))
  with check ((select private.is_manager(business_id)));

create policy product_images_public_read on public.product_images
  for select to anon, authenticated using (true);
create policy product_images_manager_write on public.product_images
  for all to authenticated
  using ((select private.is_manager(private.product_business(product_id))))
  with check ((select private.is_manager(private.product_business(product_id))));

create policy product_variants_public_read on public.product_variants
  for select to anon, authenticated using (true);
create policy product_variants_manager_write on public.product_variants
  for all to authenticated
  using ((select private.is_manager(private.product_business(product_id))))
  with check ((select private.is_manager(private.product_business(product_id))));

create policy favorites_own on public.favorites
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy reviews_public_read on public.reviews
  for select to anon, authenticated using (status = 'approved');
create policy reviews_own_read on public.reviews
  for select to authenticated using (user_id = (select auth.uid()));
-- Customers may only create PENDING reviews as themselves.
create policy reviews_own_insert on public.reviews
  for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and not is_demo
              and moderated_by is null and moderated_at is null);
create policy reviews_manager_all on public.reviews
  for all to authenticated
  using ((select private.can_manage_orders(business_id)))
  with check ((select private.can_manage_orders(business_id)));
