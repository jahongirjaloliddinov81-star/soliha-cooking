-- =============================================================================
-- DEMONSTRATION DATA — every row here has is_demo = true and is shown on the
-- site with a "Namuna / Образец" label. Prices are SAMPLE prices, not official.
-- Photos: Unsplash (free license), used only as placeholders.
-- Remove everything with: Admin → Settings → "Remove demo data"
--   (or: select public.purge_demo_data('5c000000-0000-4000-8000-000000000001');)
-- Safe to run more than once.
-- =============================================================================
do $$
declare
  b uuid := '5c000000-0000-4000-8000-000000000001';
  u text := 'https://images.unsplash.com/';
  q text := '?auto=format&fit=crop&w=1400&q=80';
  pid uuid;
  cat uuid;
  rec record;
  i integer;
  r jsonb;
  statuses text[];
  s text;
  v1 uuid;
  prods uuid[];
  vars uuid[];
begin
  if exists (select 1 from public.products where business_id = b and is_demo) then
    raise notice 'Demo data already present — skipping';
    return;
  end if;

  -- ---------------------------------------------------------------- products
  for rec in
    select * from (values
      -- slug, category, name uz, name ru, short uz, short ru, base price, discount, prep, featured, new, cafe, photos, variants(json)
      ('shokoladli-gilos-torti', 'tugilgan-kun-tortlari', 'Shokoladli gilos torti', 'Шоколадный торт с вишней',
       'Uch qavatli shokolad biskvit, gilos va yengil krem', 'Трёхслойный шоколадный бисквит, вишня и лёгкий крем',
       220000, null, 180, true, false, false,
       array['photo-1606890737304-57a1ca8a5b62','photo-1602351447937-745cb720612f'],
       '[{"uz":"1 kg","ru":"1 кг","g":1000,"p":220000},{"uz":"2 kg","ru":"2 кг","g":2000,"p":420000,"d":390000},{"uz":"3 kg","ru":"3 кг","g":3000,"p":610000}]'),
      ('happy-birthday-shokolad', 'tugilgan-kun-tortlari', 'Tug''ilgan kun shokolad torti', 'Шоколадный торт «С днём рождения»',
       'Krem gullari va tabrik yozuvi bilan', 'С кремовыми розами и поздравительной надписью',
       240000, null, 240, true, true, false,
       array['photo-1606983340126-99ab4feaa64a','photo-1610670444950-0b29430891b4'],
       '[{"uz":"1.5 kg","ru":"1,5 кг","g":1500,"p":240000},{"uz":"2.5 kg","ru":"2,5 кг","g":2500,"p":390000}]'),
      ('qulupnayli-tort', 'bayram-tortlari', 'Qulupnayli bayram torti', 'Праздничный клубничный торт',
       'Vanil biskvit, yangi qulupnay va qaymoqli krem', 'Ванильный бисквит, свежая клубника и сливочный крем',
       260000, 235000, 180, true, false, false,
       array['photo-1622621746668-59fb299bc4d7','photo-1567171466295-4afa63d45416'], null),
      ('toy-torti-uch-qavat', 'maxsus-tortlar', 'Uch qavatli to''y torti', 'Трёхъярусный свадебный торт',
       'Fondant bezakli nafis to''y torti', 'Изысканный свадебный торт с мастикой',
       1200000, null, 2880, true, false, false,
       array['photo-1535254973040-607b474cb50d','photo-1525257831700-183b9b8bf5c4'],
       '[{"uz":"30 kishilik","ru":"На 30 гостей","g":5000,"p":1200000},{"uz":"60 kishilik","ru":"На 60 гостей","g":9000,"p":2100000}]'),
      ('gulli-oq-tort', 'bayram-tortlari', 'Gulli oq tort', 'Белый торт с цветами',
       'Uch qavat, mevalar va jonli gullar bilan bezatilgan', 'Три яруса, украшен ягодами и живыми цветами',
       480000, null, 1440, false, true, false,
       array['photo-1519654793190-2e8a4806f1f2','photo-1535141192574-5d4897c12636'], null),
      ('mini-pushti-tort', 'mini-tortlar', 'Mini pushti tort', 'Мини-торт розовый',
       '2–3 kishilik nozik mini tort', 'Нежный мини-торт на 2–3 персоны',
       95000, null, 60, false, true, true,
       array['photo-1621303837174-89787a7d4729'], null),
      ('klassik-chizkeyk', 'chizkeyklar', 'Klassik chizkeyk', 'Классический чизкейк',
       'Kremli Nyu-York chizkeyki', 'Сливочный нью-йоркский чизкейк',
       38000, null, 0, true, false, true,
       array['photo-1524351199678-941a58a3df50','photo-1676300185983-d5f242babe34'],
       '[{"uz":"1 bo''lak","ru":"1 кусок","p":38000},{"uz":"Butun (1.2 kg)","ru":"Целый (1,2 кг)","g":1200,"p":280000}]'),
      ('kok-mevali-chizkeyk', 'chizkeyklar', 'Ko''k mevali chizkeyk', 'Чизкейк с черникой',
       'Chernika sousi bilan', 'С черничным соусом',
       42000, null, 0, false, false, true,
       array['photo-1695088957420-c3b97d1f1138'], null),
      ('bask-chizkeyk', 'chizkeyklar', 'Bask chizkeyki', 'Баскский чизкейк',
       'Kuydirilgan ustki qatlam, kremli ichki qism', 'Карамелизированная корочка, кремовая середина',
       45000, null, 0, false, true, true,
       array['photo-1759303380841-55c09244fd2b'], null),
      ('sariyog-li-kruassan', 'pishiriqlar', 'Sariyog''li kruassan', 'Круассан на сливочном масле',
       'Har kuni ertalab yangi pishiriladi', 'Свежая выпечка каждое утро',
       18000, null, 0, true, false, true,
       array['photo-1623334044303-241021148842','photo-1530610476181-d83430b64dcd'], null),
      ('shokoladli-kapkeyk', 'kapkeyklar', 'Shokolad-findiqli kapkeyk', 'Шоколадно-ореховый капкейк',
       'Findiq kremi va shokolad bilan', 'С ореховым кремом и шоколадом',
       25000, null, 0, false, false, true,
       array['photo-1603532648955-039310d9ed75'], null),
      ('kapkeyk-toplami', 'kapkeyklar', 'Kapkeyklar to''plami (6 dona)', 'Набор капкейков (6 шт.)',
       'Bayram uchun rang-barang kapkeyklar', 'Яркие капкейки для праздника',
       130000, 115000, 120, true, false, false,
       array['photo-1486427944299-d1955d23e34d','photo-1599785209707-a456fc1337bb'], null),
      ('shokoladli-pechenye', 'pechenyelar', 'Shokoladli pechenye', 'Печенье с шоколадом',
       'Yumshoq, shokolad bo''lakchalari bilan (4 dona)', 'Мягкое, с кусочками шоколада (4 шт.)',
       28000, null, 0, false, false, true,
       array['photo-1499636136210-6f4ee915583e','photo-1558961363-fa8fdf82db35'], null),
      ('makaronlar', 'shirinliklar', 'Makaronlar to''plami (12 dona)', 'Набор макарон (12 шт.)',
       'Fransuz makaronlari, turli ta''mlar', 'Французские макарон, разные вкусы',
       110000, null, 0, true, true, true,
       array['photo-1558326567-98ae2405596b','photo-1569864358642-9d1684040f43'], null),
      ('braunilar', 'desertlar', 'Shokoladli brauni', 'Шоколадный брауни',
       'Ichi nam, shokolad sousi bilan', 'Влажный внутри, с шоколадным соусом',
       30000, null, 0, false, false, true,
       array['photo-1606313564200-e75d5e30476c'], null),
      ('kapuchino', 'ichimliklar', 'Kapuchino', 'Капучино',
       'Yangi tortilgan qahva va sut ko''pigi', 'Свежемолотый кофе и молочная пенка',
       22000, null, 0, false, false, true,
       array['photo-1512568400610-62da28bc8a13'],
       '[{"uz":"250 ml","ru":"250 мл","p":22000},{"uz":"350 ml","ru":"350 мл","p":28000}]'),
      ('muzli-latte', 'ichimliklar', 'Muzli latte', 'Айс-латте',
       'Issiq kunlar uchun salqin qahva', 'Освежающий кофе для жарких дней',
       26000, null, 0, false, true, true,
       array['photo-1461023058943-07fcbe16d735'], null)
    ) as t(slug, cat_slug, nuz, nru, suz, sru, price, disc, prep, featured, is_new, cafe, photos, variants)
  loop
    select id into cat from public.categories where business_id = b and slug = rec.cat_slug;
    insert into public.products (business_id, category_id, slug, name, short_description, description,
      price, discount_price, prep_time_minutes, is_featured, is_new, show_in_cafe_menu, ingredients, allergens,
      storage_info, tags, is_demo, sort_order)
    values (b, cat, rec.slug, jsonb_build_object('uz', rec.nuz, 'ru', rec.nru),
      jsonb_build_object('uz', rec.suz, 'ru', rec.sru),
      jsonb_build_object('uz', rec.suz || '. Namunaviy mahsulot — haqiqiy assortiment tez orada qo''shiladi.',
                         'ru', rec.sru || '. Демонстрационный товар — настоящий ассортимент скоро появится.'),
      rec.price, rec.disc, nullif(rec.prep, 0), rec.featured, rec.is_new, rec.cafe,
      '{"uz":"Un, tuxum, shakar, sariyog'', qaymoq","ru":"Мука, яйца, сахар, сливочное масло, сливки"}',
      array['gluten','milk','eggs'],
      '{"uz":"+2…+6 °C haroratda 48 soatgacha saqlang","ru":"Хранить при +2…+6 °C до 48 часов"}',
      array['namuna'], true, (select count(*) from public.products where business_id = b))
    returning id into pid;

    for i in 1 .. array_length(rec.photos, 1) loop
      insert into public.product_images (product_id, storage_path, alt, sort_order)
      values (pid, u || rec.photos[i] || q, jsonb_build_object('uz', rec.nuz, 'ru', rec.nru), i);
    end loop;

    if rec.variants is not null then
      insert into public.product_variants (product_id, name, weight_grams, price, discount_price, sort_order)
      select pid, jsonb_build_object('uz', v->>'uz', 'ru', v->>'ru'), nullif(v->>'g', '')::int,
             (v->>'p')::bigint, nullif(v->>'d', '')::bigint, row_number() over ()
        from jsonb_array_elements(rec.variants::jsonb) v;
    end if;
  end loop;

  -- Category cover images (demo)
  update public.categories c set image_path = x.img
    from (select p.category_id, min(pi.storage_path) img
            from public.products p join public.product_images pi on pi.product_id = p.id and pi.sort_order = 1
           where p.business_id = b and p.is_demo group by 1) x
   where c.id = x.category_id and c.image_path is null;

  -- ---------------------------------------------------------------- hero & gallery
  insert into public.content_blocks (business_id, key, value) values
    (b, 'home.hero.image', jsonb_build_object('uz', u || 'photo-1535254973040-607b474cb50d' || q))
  on conflict (business_id, key) do nothing;

  insert into public.gallery_albums (business_id, title, slug, sort_order) values
    (b, '{"uz":"Tortlar","ru":"Торты"}', 'tortlar', 1),
    (b, '{"uz":"Kafe","ru":"Кафе"}', 'kafe', 2)
  on conflict do nothing;

  insert into public.gallery_images (business_id, album_id, storage_path, caption, show_on_home, sort_order, is_demo)
  select b, (select id from public.gallery_albums where business_id = b and slug = g.album),
         u || g.photo || q, jsonb_build_object('uz', g.cuz, 'ru', g.cru), g.home, g.ord, true
    from (values
      ('photo-1761671613315-53157f91d0f8', 'tortlar', 'Atirgulli to''y torti', 'Свадебный торт с розами', true, 1),
      ('photo-1657498023828-1e0181449d9f', 'kafe', 'Pishiriqlar vitrinasi', 'Витрина с выпечкой', true, 2),
      ('photo-1558024920-b41e1887dc32', 'tortlar', 'Makaronlar', 'Макарон', true, 3),
      ('photo-1542372147193-a7aca54189cd', 'kafe', 'Qahva va kruassan', 'Кофе и круассан', true, 4),
      ('photo-1565661834013-d196ca46e14e', 'tortlar', 'Anjirli tort', 'Торт с инжиром', true, 5),
      ('photo-1726981897420-0778c14deedf', 'kafe', 'Desertlar vitrinasi', 'Витрина десертов', true, 6),
      ('photo-1604702433171-33756f3f3825', 'tortlar', 'Gulli bayram torti', 'Праздничный торт с цветами', false, 7),
      ('photo-1763647872237-c76e660cf38b', 'kafe', 'Ertalabki qahva', 'Утренний кофе', false, 8)
    ) as g(photo, album, cuz, cru, home, ord);

  -- ---------------------------------------------------------------- sample reviews (labelled)
  insert into public.reviews (business_id, product_id, author_name, rating, body, locale, status, is_demo, created_at)
  values
    (b, (select id from public.products where business_id = b and slug = 'shokoladli-gilos-torti'),
     'Namuna: Dilnoza', 5, 'Namunaviy sharh. Tort juda mazali va chiroyli bezatilgan edi!', 'uz', 'approved', true, now() - interval '12 days'),
    (b, (select id from public.products where business_id = b and slug = 'klassik-chizkeyk'),
     'Образец: Анна', 5, 'Демонстрационный отзыв. Нежный чизкейк, отличный кофе.', 'ru', 'approved', true, now() - interval '8 days'),
    (b, null, 'Namuna: Jasur', 4, 'Namunaviy sharh. Xizmat tez, buyurtma vaqtida tayyor bo''ldi.', 'uz', 'approved', true, now() - interval '5 days'),
    (b, (select id from public.products where business_id = b and slug = 'makaronlar'),
     'Namuna: Madina', 5, 'Namunaviy sharh. Makaronlar bayram stolining bezagi bo''ldi.', 'uz', 'approved', true, now() - interval '2 days');

  -- ---------------------------------------------------------------- café tables (editable in Admin)
  insert into public.cafe_tables (business_id, label, capacity, area, sort_order) values
    (b, 'Stol 1', 2, 'Zal', 1), (b, 'Stol 2', 2, 'Zal', 2), (b, 'Stol 3', 4, 'Zal', 3),
    (b, 'Stol 4', 4, 'Zal', 4), (b, 'Stol 5', 6, 'Zal', 5), (b, 'Stol 6', 8, 'VIP', 6)
  on conflict (business_id, label) do nothing;

  -- ---------------------------------------------------------------- demo orders (pickup)
  select array_agg(p.id order by p.sort_order), array_agg(
           (select v.id from public.product_variants v where v.product_id = p.id order by v.sort_order limit 1)
           order by p.sort_order)
    into prods, vars
    from public.products p where p.business_id = b and p.is_demo;

  statuses := array['picked_up','picked_up','picked_up','cancelled','picked_up','ready','preparing','confirmed','received'];
  for i in 1 .. 24 loop
    r := public.place_order(jsonb_build_object(
      'business_id', b, 'locale', case when i % 3 = 0 then 'ru' else 'uz' end, 'is_demo', true,
      'fulfillment', 'pickup', 'payment_method', 'cash',
      'customer', jsonb_build_object('name', 'Namuna mijoz ' || ((i % 8) + 1), 'phone', '+99890000000' || ((i % 8) + 1)),
      'note', case when i % 4 = 0 then 'Namunaviy buyurtma izohi' end,
      'items', jsonb_build_array(
        jsonb_build_object('product_id', prods[(i % array_length(prods, 1)) + 1], 'variant_id', vars[(i % array_length(prods, 1)) + 1], 'quantity', 1 + (i % 2)),
        jsonb_build_object('product_id', prods[((i * 7) % array_length(prods, 1)) + 1], 'variant_id', vars[((i * 7) % array_length(prods, 1)) + 1], 'quantity', 1))));
    s := case when i > 20 then statuses[i - 15] else statuses[(i % 5) + 1] end;
    if s <> 'received' then
      perform public.set_order_status((r->>'order_id')::uuid, 'confirmed', null, 'system');
      if s in ('preparing', 'ready', 'picked_up') then perform public.set_order_status((r->>'order_id')::uuid, 'preparing', null, 'system'); end if;
      if s in ('ready', 'picked_up') then perform public.set_order_status((r->>'order_id')::uuid, 'ready', null, 'system'); end if;
      if s = 'picked_up' then perform public.set_order_status((r->>'order_id')::uuid, 'picked_up', null, 'system'); end if;
      if s = 'cancelled' then perform public.set_order_status((r->>'order_id')::uuid, 'cancelled', 'Namuna', 'system'); end if;
    end if;
    -- spread older orders across the last three weeks for the charts
    if i <= 20 then
      update public.orders set created_at = now() - make_interval(days => 21 - i, hours => (i * 5) % 9)
       where id = (r->>'order_id')::uuid;
      update public.order_status_history set created_at = now() - make_interval(days => 21 - i, hours => (i * 5) % 9) + make_interval(mins => id::int % 60)
       where order_id = (r->>'order_id')::uuid;
    end if;
  end loop;
  update public.customers set is_demo = true where business_id = b and phone like '+99890000000_';

  -- ---------------------------------------------------------------- demo reservations & custom cakes
  insert into public.reservations (business_id, reservation_number, table_id, customer_name, customer_phone, guests,
                                   starts_at, ends_at, status, special_requests, is_demo)
  select b, private.next_number(b, 'reservation', 'R-'), (select id from public.cafe_tables where business_id = b and label = x.tbl),
         'Namuna mijoz ' || x.n, '+99890000000' || x.n, x.g,
         date_trunc('day', now()) + make_interval(days => x.d, hours => x.h),
         date_trunc('day', now()) + make_interval(days => x.d, hours => x.h + 2), x.st::public.reservation_status, x.req, true
    from (values (1, 'Stol 3', 4, 1, 14, 'pending', 'Tug''ilgan kun — sham olib kelamiz'),
                 (2, 'Stol 5', 6, 2, 14, 'confirmed', null),
                 (3, 'Stol 1', 2, 3, 13, 'pending', 'Deraza yonida')) as x(n, tbl, g, d, h, st, req);

  insert into public.custom_cake_requests (business_id, request_number, customer_name, customer_phone, cake_type, shape,
    weight_grams, portions, flavor, filling, cream_type, decoration_style, main_colors, inscription, event_type,
    required_at, fulfillment, instructions, status, quoted_price, quoted_at, is_demo)
  values
    (b, private.next_number(b, 'custom_cake', 'K-'), 'Namuna mijoz 4', '+998900000004', 'Ikki qavatli tort', 'Dumaloq',
     3000, 25, 'Vanil', 'Qulupnay', 'Qaymoqli krem', 'Jonli gullar', 'Oq va oltin', 'Baxtli yubiley!', 'Yubiley',
     now() + interval '6 days', 'pickup', 'Namunaviy so''rov', 'new', null, null, true),
    (b, private.next_number(b, 'custom_cake', 'K-'), 'Namuna mijoz 5', '+998900000005', 'Bolalar torti', 'Yurak',
     2000, 15, 'Shokolad', 'Banan', 'Ganash', 'Multfilm uslubida emas, oddiy pastel', 'Pushti', 'Malika 5 yosh', 'Tug''ilgan kun',
     now() + interval '4 days', 'pickup', 'Namunaviy so''rov', 'quoted', 450000, now() - interval '1 hour', true);
end $$;
