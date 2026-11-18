-- =============================================================================
-- SEED — real SOLIHA COOKING business information (provided by the owner)
-- plus clearly-flagged demonstration categories (is_demo = true).
-- Demo products, orders, reviews etc. are added in Phase 2 (seed-demo.sql)
-- and can be removed at any time from the admin dashboard.
-- Working hours are intentionally NOT seeded: set them in Admin → Settings.
-- =============================================================================

insert into public.businesses (id, slug, name, number_prefix, timezone, currency, default_locale)
values ('5c000000-0000-4000-8000-000000000001', 'soliha-cooking', 'SOLIHA COOKING', 'SC',
        'Asia/Tashkent', 'UZS', 'uz')
on conflict (id) do nothing;

insert into public.business_settings (
  business_id, logo_url, tagline, established_year, address, phones,
  instagram_url, telegram_channel_url, telegram_admin_username, map_url, latitude, longitude,
  delivery_enabled, pickup_enabled, payment_cash_enabled
) values (
  '5c000000-0000-4000-8000-000000000001',
  null,  -- set to '/brand/logo.png' once the real logo file is added
  '{"uz": "TORTlar olami!", "ru": "Мир тортов!"}',
  2020,
  '{"uz": "Namangan viloyati, Uchqo''rg''on shahri, Vokzal Mehmonxona binosi",
    "ru": "Наманганская область, г. Учкурган, здание гостиницы «Вокзал»"}',
  array['+998957777033', '+998941500333'],
  'https://instagram.com/Solihacooking',
  'https://t.me/Soliha_Cooking1',
  'SolihaCooking1',
  'https://www.google.com/maps/place/41%C2%B006''57.1%22N+72%C2%B005''01.2%22E/@41.115851,72.083659,16z',
  41.115851, 72.083659,
  false,   -- delivery stays OFF until delivery zones are configured in Admin
  true,
  true
) on conflict (business_id) do nothing;

insert into public.content_blocks (business_id, key, value) values
  ('5c000000-0000-4000-8000-000000000001', 'home.hero.title',
   '{"uz": "TORTlar olami!", "ru": "Мир тортов!"}'),
  ('5c000000-0000-4000-8000-000000000001', 'home.hero.subtitle',
   '{"uz": "Halol va pokiza! Sifat, birinchi o''rinda!", "ru": "Халяльно и чисто! Качество — прежде всего!"}'),
  ('5c000000-0000-4000-8000-000000000001', 'brand.slogan.choice',
   '{"uz": "Tanlovda adashmang.", "ru": "Не ошибитесь с выбором."}'),
  ('5c000000-0000-4000-8000-000000000001', 'home.custom_cake.title',
   '{"uz": "Orzuingizdagi tortni biz bilan yarating!", "ru": "Создайте торт своей мечты вместе с нами!"}'),
  ('5c000000-0000-4000-8000-000000000001', 'custom_cake.page.title',
   '{"uz": "Orzuingizdagi tortni yarating!", "ru": "Создайте торт своей мечты!"}'),
  ('5c000000-0000-4000-8000-000000000001', 'custom_cake.page.subtitle',
   '{"uz": "Maxsus kunlaringiz uchun o''zgacha va betakror tortlar tayyorlaymiz.",
     "ru": "Готовим особенные и неповторимые торты для ваших важных дней."}'),
  ('5c000000-0000-4000-8000-000000000001', 'custom_cake.notice',
   '{"uz": "Har bir maxsus tort buyurtmasi administrator tomonidan tasdiqlanadi. Yakuniy narx kelishuv asosida belgilanadi.",
     "ru": "Каждый заказ на индивидуальный торт подтверждается администратором. Окончательная цена определяется по договорённости."}')
on conflict (business_id, key) do nothing;

-- Demonstration categories (admin can rename, reorder, hide or delete them)
insert into public.categories (business_id, slug, name, sort_order, show_in_cafe_menu, is_demo) values
  ('5c000000-0000-4000-8000-000000000001', 'maxsus-tortlar',        '{"uz": "Maxsus tortlar", "ru": "Торты на заказ"}', 10, false, true),
  ('5c000000-0000-4000-8000-000000000001', 'bayram-tortlari',       '{"uz": "Bayram tortlari", "ru": "Праздничные торты"}', 20, false, true),
  ('5c000000-0000-4000-8000-000000000001', 'tugilgan-kun-tortlari', '{"uz": "Tug''ilgan kun tortlari", "ru": "Торты на день рождения"}', 30, false, true),
  ('5c000000-0000-4000-8000-000000000001', 'mini-tortlar',          '{"uz": "Mini tortlar", "ru": "Мини-торты"}', 40, true, true),
  ('5c000000-0000-4000-8000-000000000001', 'chizkeyklar',           '{"uz": "Chizkeyklar", "ru": "Чизкейки"}', 50, true, true),
  ('5c000000-0000-4000-8000-000000000001', 'pishiriqlar',           '{"uz": "Pishiriqlar", "ru": "Выпечка"}', 60, true, true),
  ('5c000000-0000-4000-8000-000000000001', 'desertlar',             '{"uz": "Desertlar", "ru": "Десерты"}', 70, true, true),
  ('5c000000-0000-4000-8000-000000000001', 'kapkeyklar',            '{"uz": "Kapkeyklar", "ru": "Капкейки"}', 80, true, true),
  ('5c000000-0000-4000-8000-000000000001', 'pechenyelar',           '{"uz": "Pechenyelar", "ru": "Печенье"}', 90, true, true),
  ('5c000000-0000-4000-8000-000000000001', 'shirinliklar',          '{"uz": "Shirinliklar", "ru": "Сладости"}', 100, true, true),
  ('5c000000-0000-4000-8000-000000000001', 'ichimliklar',           '{"uz": "Ichimliklar", "ru": "Напитки"}', 110, true, true),
  ('5c000000-0000-4000-8000-000000000001', 'boshqa-mahsulotlar',    '{"uz": "Boshqa mahsulotlar", "ru": "Другие товары"}', 120, false, true)
on conflict (business_id, slug) do nothing;
