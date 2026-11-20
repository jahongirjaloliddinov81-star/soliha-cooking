# SOLIHA COOKING — Implementation plan & tracker

Legend: ✅ done · 🔜 next · ⬜ not started. Each phase ends with: typecheck, lint, tests, production build, manual check on mobile + desktop, fixes.

## Phase 1 — Inspection & foundation ✅
- ✅ Inspect project folder (was empty → clean start)
- ✅ Next.js 16 + TypeScript + Tailwind v4 scaffold, folder structure
- ✅ Database schema: 7 migrations, 40+ tables, enums, constraints, indexes, triggers
- ✅ Multi-tenant `business_id` design (ROHAT-ready)
- ✅ RLS on every table + role helpers + permission matrix
- ✅ `set_order_status` workflow with role rules + history; kitchen privacy projection
- ✅ No-double-booking constraint for tables; custom-cake quote response flow
- ✅ Notification outbox (dedupe, retry), Telegram update de-dupe, rate limiter
- ✅ Storage buckets (public images, private cake references)
- ✅ Seed: real business info + 12 demo categories (flagged)
- ✅ Supabase server/browser/service clients, session refresh in proxy
- ✅ Server guards (`requirePageCapability`, `assertCapability`)
- ✅ Uzbek/Russian routing, messages, language switcher (remembered)
- ✅ Design tokens, fonts, base components, logo slot, `/design-system` preview
- ✅ Layout shells: public site, admin, kitchen; login, forbidden, 404
- ✅ Tests: 26 database tests + 6 unit tests, all passing; production build clean
- ✅ Supabase project connected · ⬜ Waiting on owner: official logo file, real working hours

## Phase 2 — Public website ✅
- ✅ Header + mobile menu, homepage (hero, categories, popular, why-us, custom-cake promo, gallery, testimonials, location, promo banners)
- ✅ Catalog `/menu` with URL-synced filters; product detail with variants, allergens, related
- ✅ Café menu, gallery, about, contact (messages stored + sent to Telegram), privacy & terms
- ✅ Demo data (all flagged `is_demo`, removable in Admin → Settings)
- ✅ SEO: per-page metadata, OG image, JSON-LD, `sitemap.xml`, `robots.txt`; optional GA4

## Phase 3 — E-commerce ✅
- ✅ Cart (browser + DB sync after login), discount codes, 5-step checkout, server-side `place_order`
- ✅ Order tracking page with timeline; customer accounts (profile, addresses, orders, reorder, favorites, reviews, notifications, password)

## Phase 4 — Café operations ✅
- ✅ Custom cakes: form + private multi-image upload, tracking, accept/reject quote
- ✅ Table reservations with double-booking protection; reviews → moderation

## Phase 5 — Dashboards ✅
- ✅ Admin overview: KPIs, daily/monthly revenue charts, best sellers, revenue by category, recent orders
- ✅ Orders: filters, new-order highlight, auto refresh, detail, status buttons, cancel with reason, courier, delivery info, payment, internal notes, printable 80 mm receipt
- ✅ Products (variants, allergens, photos with progress, cover), categories (image, reorder)
- ✅ Custom cakes (private photos via signed URLs, quote, accepted-by-phone, convert to order), reservations (day/week, reschedule, tables), customers (block, notes), delivery (zones, settings, hours, courier assignment), discounts & banners, gallery & albums, reviews, site texts, settings, staff (admin creates logins + passwords + roles), messages, audit log
- ✅ Kitchen `/kitchen`: realtime board, sound alerts, urgent/overdue indicators, accept/preparing/ready, notes, search, filters, 24 h history
- ✅ Courier `/courier`: assigned deliveries, call / map buttons, status buttons

## Phase 6 — Notifications ✅ (needs credentials)
- ✅ In-app notification centre (Realtime)
- ✅ Telegram: outbox worker + daily cron + instant send, webhook (secret header, chat authorisation, inline status buttons), templates editor, outbox log + retry, connect-webhook button
- ✅ SMS adapter (Eskiz) — activates when SMS_PROVIDER / SMS_API_KEY are set

## Phase 7 — Polish & QA 🔜
- ✅ Security advisors reviewed (migration 1200), security headers, upload validation
- ✅ Tests: 49 database + 9 unit/i18n tests; production build clean
- ⬜ Owner walkthrough on phone + desktop with real products and photos
- ⬜ End-to-end browser tests

## Phase 8 — Telegram business platform (spec: MASTER UPGRADE PROMPT) 🔜

### Audit (2026-11-19) — what already existed
| Area | Status before Phase 8 | Gap against the spec |
| --- | --- | --- |
| Shared business logic | ✅ `place_order`, `create_custom_cake_request`, `create_reservation`, `set_order_status`, quote/convert RPCs; prices always from DB | Telegram must call these, never its own copies |
| Outbox / dedupe / retries | ✅ `notification_outbox` (dedupe key, backoff, status, errors), Telegram update de-dup, rate limiter | Customer channel missing |
| Customer notifications | ✅ in-app (Realtime) for orders, reservations, custom cakes; SMS adapter (needs provider) | ⬜ no Telegram copy to customers |
| Telegram admin | ✅ new order / cake / reservation / contact messages, accept / reject / preparing / ready buttons, templates, outbox log | Chat IDs typed by hand and shown; buttons authorised per chat, not per sender |
| Telegram customer | Only login codes + a greeting | ⬜ menu, orders, linking, languages, Mini App |
| Kitchen / courier | ✅ web boards (`/kitchen` realtime, `/courier`), DB privacy projection for kitchen | ⬜ Telegram notifications for kitchen and couriers |
| Payments | Cash on; card/online hidden until a provider contract | Click/Payme need a contract + keys |

### Phase 8A — foundation ✅
- ✅ `telegram_accounts` + `telegram_link_tokens` (service-only, RLS on), `link_telegram_account()` (one Telegram ↔ one profile)
- ✅ Customer Telegram notifications for every in-app notification (order statuses, reservations, custom cakes), language-aware, opt-out, blocked-bot handling
- ✅ Bot: welcome, uz/ru choice remembered, persistent main menu, `/start /menu /orders /customcake /reservation /profile /language /contact /help`
- ✅ Native screens: categories, my orders (real statuses), promotions, address + map pin, contacts, profile with notification switches, unlink
- ✅ Linking: shared own contact (verified phone), login code chat, website "Connect Telegram" token; staff and group connection by one-time links — chat IDs no longer typed or shown
- ✅ Staff buttons check the sender's linked staff role (`orders.manage`, `kitchen.updateStatus`, `reservations.manage`)
- ✅ `/admin`, `/dashboard`, `/neworders` for linked staff; admin commands only set in staff chats
- ✅ Mini App: `/tg` entry, server-verified init data, opens the real website pages signed in; Telegram back button; Telegram-only framing
- ✅ Tests: Mini App signature/replay tests, Telegram account permission + notification tests

### Phase 8B — kitchen & couriers ✅
- ✅ `kitchen.order`: confirmed orders go to kitchen chats as tickets built from `kitchen_tickets` (no phone, address or money); buttons Accept / Start preparing / Ready re-render the same safe ticket
- ✅ `delivery.assigned`: the assigned courier's own Telegram gets the delivery card (customer, phone, address, map, amount to collect); re-assignment notifies the new courier
- ✅ Courier buttons Picked up / On the way / Delivered work only for the assigned courier from their own chat, and only in the right order; "Problem" alerts the admin chats
- ✅ Staff link: kitchen staff subscribe to kitchen tickets automatically; couriers need no work chat
- ✅ Customers get the status messages automatically (preparing, ready, on the way, delivered)
- ✅ Tests: kitchen/courier routing, re-assignment, kitchen projection has no personal data

### Next
- ✅ 8C Mini App: Telegram MainButton "Checkout" on the cart, back button, no footer inside Telegram
- ⬜ 8D Native custom-cake chat flow with photo upload; reservation slots inside the chat
- ✅ 8E (part) Admin menu in Telegram opens custom-cake requests and reservations in the Mini App; pickup orders can be closed from Telegram ("customer picked up")
- ⬜ 8E (rest) quotes typed directly in the chat
- ✅ 8F Marketing broadcast (Admin → Notifications) only to customers with `notify_marketing = true`, through the outbox
- ✅ Admin live notification centre: bell with counts (orders, cakes, reservations, messages), instant toast + chime (Realtime), tab title count
- ✅ Fixes: mobile menu rendered in body (was trapped by header blur), logos link to the main page, kitchen sound preference no longer touches storage on the server
- ✅ 8G Website ⇄ Telegram integration tests: `tests/db/telegram-cake.test.ts` (chat order → same DB function as the website → tracking page, account, staff alert, quote notification; DB stays the final guard) and `src/server/telegram/cake-bot.test.ts` (bot with Telegram + DB faked: state between messages, photo upload, cancel, disabled, errors). Browser (Playwright) smoke tests still open
- ⬜ Online payments (Click / Payme) — needs merchant contract and keys

## Phase 9 — Redesign & content pages (spec: MASTER PROMPT — COMPLETE REDESIGN) 🔜
Visual language inspired by a modern patisserie site (layout ideas only — no copied photos, logo or copy).
- ✅ 9A Design system v2: gold `#DCC38B`, ink primary, light page with white rounded sheets, beige pills, two-tone Merriweather headlines; old token names kept so every screen (incl. admin) re-themed
- ✅ 9B Header (location + phone pills, search overlay, gold cart pill, full-menu drawer) and footer (two-tone phones, Telegram bot QR generated on the server)
- ✅ 9C Homepage: hero with brand slogans, admin-managed promo carousel (Admin → Discounts → promotions), brand marquee, category tiles, new & popular shelves, custom-cake band, Telegram promo + QR, latest news, catering/careers cards, reviews (hidden when none), location
- ✅ 9D Catalog: category sidebar with images, restyled filters, new product card (badges, details + add-to-cart)
- ✅ 9E New pages: About, News & Deals (tabs + detail), Locations (list + map; seeded from the real address — only one branch), Catering (request form), Careers (vacancies + application form), FAQ (6 answers about how the site works)
- ✅ 9F Migration `…1900_site_content` (additive): news_posts, branches, vacancies, job_applications, catering_requests, faq_items; RLS + server-only request RPCs + Telegram alerts (`catering.request`, `job.application`); tests in `tests/db/site-content.test.ts`
- ✅ 9G Admin: News, Branches, Vacancies & applications, Catering requests, FAQ (+ nav badges for new requests)
- ✅ 9H SEO: BreadcrumbList on every new page, FAQPage and Article data, sitemap includes the new pages and news
- ⬜ English locale — needs the `locale_code` enum + every message translated; deferred (UZ/RU only for now)
- ✅ 9I Loyalty programme (migration `…2000_loyalty`), **OFF until the owner switches it on** in Admin → Loyalty. Append-only `loyalty_ledger`; earn % on delivered/picked-up orders, refund/reverse on cancel, redeem at checkout (`place_order_with_points`, min balance + max % of order), optional birthday bonus and inactivity expiry (daily cron), manual staff adjustments; customer page `/account/loyalty`; tests `tests/db/loyalty.test.ts`
- ✅ 9J Custom-cake order inside the Telegram chat (migration `…2100_telegram_conversations`): step-by-step questions (type, flavour, date, time, size, inscription, up to 6 photos, phone, pickup/delivery) → same `create_custom_cake_request` as the website; Mini App form still available
- ⬜ Owner content: logo file, real product photos, vacancies, first news/deals, working hours

## Decisions to confirm with the owner
1. **Customer login method.** Decided: phone number + one-time code in Telegram (own bot, or Telegram Gateway), and Google. No customer passwords. After the first login a short sign-up step (`/welcome`): name, unique @username, optional birthday. Staff use login + password.
2. **Online payments** (Payme / Click / Uzum) are hidden until a provider contract exists.
3. **Delivery** is OFF until delivery zones and fees are entered.
4. Russian translation of the slogan "TORTlar olami!" is seeded as "Мир тортов!" — editable in Admin → Content.
