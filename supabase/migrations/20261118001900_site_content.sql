-- =============================================================================
-- 1900 SITE CONTENT — News & Deals, branches, careers, catering, FAQ.
-- Public pages read published rows; managers edit everything; customer
-- requests (catering, job applications) are inserted only by the server
-- (rate-limited server actions) and never readable by visitors.
-- =============================================================================

create table public.news_posts (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  kind         text not null default 'news' check (kind in ('deal', 'news', 'blog')),
  slug         text not null check (slug ~ '^[a-z0-9-]{2,80}$'),
  title        jsonb not null check (private.is_i18n_text(title, true)),
  excerpt      jsonb check (private.is_i18n_text(excerpt, false)),
  body         jsonb check (private.is_i18n_text(body, false)),
  image_path   text,
  published_at timestamptz not null default now(),
  is_published boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (business_id, slug)
);
create index news_posts_list_idx on public.news_posts (business_id, is_published, published_at desc);
create trigger news_posts_updated_at before update on public.news_posts for each row execute function private.set_updated_at();

create table public.branches (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name        jsonb not null check (private.is_i18n_text(name, true)),
  address     jsonb not null check (private.is_i18n_text(address, true)),
  phone       text check (phone is null or phone ~ '^\+[0-9]{9,15}$'),
  opens_at    text check (opens_at is null or opens_at ~ '^[0-2][0-9]:[0-5][0-9]$'),
  closes_at   text check (closes_at is null or closes_at ~ '^[0-3][0-9]:[0-5][0-9]$'),
  latitude    numeric(9, 6),
  longitude   numeric(9, 6),
  map_url     text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index branches_business_idx on public.branches (business_id, sort_order);
create trigger branches_updated_at before update on public.branches for each row execute function private.set_updated_at();

create table public.vacancies (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  title        jsonb not null check (private.is_i18n_text(title, true)),
  description  jsonb check (private.is_i18n_text(description, false)),
  requirements jsonb check (private.is_i18n_text(requirements, false)),
  schedule     jsonb check (private.is_i18n_text(schedule, false)),
  sort_order   integer not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index vacancies_business_idx on public.vacancies (business_id, is_active, sort_order);
create trigger vacancies_updated_at before update on public.vacancies for each row execute function private.set_updated_at();

create table public.job_applications (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  vacancy_id  uuid references public.vacancies (id) on delete set null,
  full_name   text not null check (length(full_name) between 2 and 120),
  phone       text not null check (phone ~ '^\+[0-9]{9,15}$'),
  experience  text check (experience is null or length(experience) <= 2000),
  status      text not null default 'new' check (status in ('new', 'reviewed', 'invited', 'rejected')),
  created_at  timestamptz not null default now()
);
create index job_applications_business_idx on public.job_applications (business_id, created_at desc);
create index job_applications_vacancy_idx on public.job_applications (vacancy_id);

create table public.catering_requests (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  full_name    text not null check (length(full_name) between 2 and 120),
  phone        text not null check (phone ~ '^\+[0-9]{9,15}$'),
  event_type   text not null check (length(event_type) between 2 and 80),
  event_date   date not null,
  guests       integer not null check (guests between 1 and 5000),
  requirements text check (requirements is null or length(requirements) <= 2000),
  status       text not null default 'new' check (status in ('new', 'contacted', 'confirmed', 'closed')),
  created_at   timestamptz not null default now()
);
create index catering_requests_business_idx on public.catering_requests (business_id, created_at desc);

create table public.faq_items (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  question    jsonb not null check (private.is_i18n_text(question, true)),
  answer      jsonb not null check (private.is_i18n_text(answer, true)),
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create index faq_items_business_idx on public.faq_items (business_id, sort_order);

-- RLS -------------------------------------------------------------------------
alter table public.news_posts        enable row level security;
alter table public.branches          enable row level security;
alter table public.vacancies         enable row level security;
alter table public.job_applications  enable row level security;
alter table public.catering_requests enable row level security;
alter table public.faq_items         enable row level security;

create policy news_public_read on public.news_posts for select to anon, authenticated using (is_published and published_at <= now());
create policy news_manager_all on public.news_posts for all to authenticated
  using ((select private.is_manager(business_id))) with check ((select private.is_manager(business_id)));
create policy branches_public_read on public.branches for select to anon, authenticated using (is_active);
create policy branches_manager_all on public.branches for all to authenticated
  using ((select private.is_manager(business_id))) with check ((select private.is_manager(business_id)));
create policy vacancies_public_read on public.vacancies for select to anon, authenticated using (is_active);
create policy vacancies_manager_all on public.vacancies for all to authenticated
  using ((select private.is_manager(business_id))) with check ((select private.is_manager(business_id)));
create policy faq_public_read on public.faq_items for select to anon, authenticated using (is_active);
create policy faq_manager_all on public.faq_items for all to authenticated
  using ((select private.is_manager(business_id))) with check ((select private.is_manager(business_id)));
-- Requests: managers read and update status; nobody else
create policy job_apps_manager_read on public.job_applications for select to authenticated using ((select private.is_manager(business_id)));
create policy job_apps_manager_update on public.job_applications for update to authenticated
  using ((select private.is_manager(business_id))) with check ((select private.is_manager(business_id)));
create policy catering_staff_read on public.catering_requests for select to authenticated using ((select private.can_manage_orders(business_id)));
create policy catering_staff_update on public.catering_requests for update to authenticated
  using ((select private.can_manage_orders(business_id))) with check ((select private.can_manage_orders(business_id)));

-- Server-only creators (called from rate-limited server actions) ------------------
create or replace function public.create_catering_request(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_date date := (p->>'event_date')::date;
begin
  if v_date < (now() at time zone 'Asia/Tashkent')::date then perform private.err('INVALID_SCHEDULE'); end if;
  insert into public.catering_requests (business_id, full_name, phone, event_type, event_date, guests, requirements)
  values ((p->>'business_id')::uuid, trim(p->>'full_name'), trim(p->>'phone'), trim(p->>'event_type'), v_date,
          (p->>'guests')::integer, nullif(trim(p->>'requirements'), ''))
  returning id into v_id;
  perform private.enqueue_telegram((p->>'business_id')::uuid, 'catering.request', 'catering', v_id);
  return v_id;
end;
$$;
revoke execute on function public.create_catering_request(jsonb) from public, anon, authenticated;
grant execute on function public.create_catering_request(jsonb) to service_role;

create or replace function public.create_job_application(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_vacancy uuid := nullif(p->>'vacancy_id', '')::uuid;
begin
  if v_vacancy is not null and not exists (
    select 1 from public.vacancies where id = v_vacancy and business_id = (p->>'business_id')::uuid and is_active) then
    perform private.err('NOT_FOUND');
  end if;
  insert into public.job_applications (business_id, vacancy_id, full_name, phone, experience)
  values ((p->>'business_id')::uuid, v_vacancy, trim(p->>'full_name'), trim(p->>'phone'), nullif(trim(p->>'experience'), ''))
  returning id into v_id;
  perform private.enqueue_telegram((p->>'business_id')::uuid, 'job.application', 'job', v_id);
  return v_id;
end;
$$;
revoke execute on function public.create_job_application(jsonb) from public, anon, authenticated;
grant execute on function public.create_job_application(jsonb) to service_role;

-- New Telegram events are offered to existing admin chats that already get contact messages
update public.telegram_admin_chats
   set events = array(select distinct unnest(events || array['catering.request', 'job.application']))
 where 'contact.message' = any (events);

-- The real (only) location, copied from the business settings so it can be edited per branch.
insert into public.branches (business_id, name, address, phone, latitude, longitude, map_url, sort_order)
select s.business_id, jsonb_build_object('uz', 'SOLIHA COOKING — Uchqo''rg''on', 'ru', 'SOLIHA COOKING — Учкурган'),
       s.address, s.phones[1], s.latitude, s.longitude, s.map_url, 0
  from public.business_settings s
 where s.address is not null;

-- FAQ: only facts about how this website works (editable in Admin → FAQ).
insert into public.faq_items (business_id, question, answer, sort_order)
select b.id, q.question, q.answer, q.ord
  from public.businesses b
 cross join (values
   (1, '{"uz":"Qanday buyurtma beraman?","ru":"Как оформить заказ?"}'::jsonb,
       '{"uz":"Katalogdan mahsulotni tanlab savatga qo''shing, so''ng «Rasmiylashtirish» tugmasini bosing: ism, telefon, olib ketish yoki yetkazib berish, vaqt va to''lov usulini tanlaysiz. Buyurtma holatini kuzatish sahifasida va Telegramda ko''rasiz.","ru":"Выберите товар в каталоге, добавьте в корзину и нажмите «Оформить»: укажите имя, телефон, самовывоз или доставку, время и способ оплаты. Статус заказа виден на странице отслеживания и в Telegram."}'::jsonb),
   (2, '{"uz":"Maxsus tortni qanday buyurtma qilaman?","ru":"Как заказать торт на заказ?"}'::jsonb,
       '{"uz":"«Maxsus tort» sahifasida tort turi, ta''mi, yozuv va sanani tanlang, namunaviy rasmlar yuklang. Administrator narx taklif qiladi — siz uni qabul qilasiz yoki rad etasiz.","ru":"На странице «Торт на заказ» выберите тип, вкус, надпись и дату, загрузите фото-примеры. Администратор предложит цену — вы примете её или откажетесь."}'::jsonb),
   (3, '{"uz":"Qanday to''lash mumkin?","ru":"Как оплатить?"}'::jsonb,
       '{"uz":"Rasmiylashtirishda ko''rsatilgan usullardan birini tanlaysiz (masalan, buyurtmani olganda naqd pul). Onlayn to''lov hozircha ulanmagan.","ru":"Выберите один из способов, показанных при оформлении (например, наличными при получении). Онлайн-оплата пока не подключена."}'::jsonb),
   (4, '{"uz":"Joy band qilish qanday ishlaydi?","ru":"Как забронировать стол?"}'::jsonb,
       '{"uz":"«Joy band qilish» sahifasida sana, vaqt va mehmonlar sonini tanlang. Faqat bo''sh vaqtlar ko''rsatiladi; administrator tasdiqlagach xabar olasiz.","ru":"На странице «Бронь стола» выберите дату, время и число гостей. Показываются только свободные слоты; после подтверждения вы получите уведомление."}'::jsonb),
   (5, '{"uz":"Buyurtmani bekor qilish yoki o''zgartirish mumkinmi?","ru":"Можно ли отменить или изменить заказ?"}'::jsonb,
       '{"uz":"Imkon qadar tezroq telefon yoki Telegram orqali biz bilan bog''laning.","ru":"Свяжитесь с нами по телефону или в Telegram как можно скорее."}'::jsonb),
   (6, '{"uz":"Siz bilan qanday bog''lanaman?","ru":"Как с вами связаться?"}'::jsonb,
       '{"uz":"Sahifa pastidagi telefon raqamlari, Telegram yoki «Aloqa» sahifasidagi forma orqali.","ru":"По телефонам внизу страницы, в Telegram или через форму на странице «Контакты»."}'::jsonb)
 ) as q(ord, question, answer);
